import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { can } from '@/lib/permissions'
import { getValueListSettings, itemUsage } from '@/lib/valueLists'

// Modifica { labels?: { it, en... }, active?, position? }. Il codice non cambia.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'valuelists', 'update')) return NextResponse.json({ error: 'Il tuo profilo non può modificare le voci' }, { status: 403 })
  const item = await prisma.valueListItem.findUnique({ where: { id: params.id } })
  if (!item) return NextResponse.json({ error: 'Voce non trovata' }, { status: 404 })
  const body = await req.json().catch(() => ({}))
  const settings = await getValueListSettings()
  const data: { active?: boolean; position?: number } = {}
  if (typeof body.active === 'boolean') data.active = body.active
  if (Number.isFinite(body.position)) data.position = Math.trunc(body.position)

  const ops: any[] = []
  if (body.labels && typeof body.labels === 'object') {
    // il testo vuoto toglie la traduzione, ma quella predefinita e' obbligatoria
    const existing = await prisma.valueListItemLabel.findMany({ where: { itemId: item.id } })
    const next = new Map(existing.map((l) => [l.lang, l.label]))
    for (const lang of settings.languages) {
      if (typeof body.labels[lang] !== 'string') continue
      const v = body.labels[lang].trim().slice(0, 80)
      if (v) next.set(lang, v)
      else next.delete(lang)
    }
    if (!next.get(settings.defaultLang)) return NextResponse.json({ error: 'L’etichetta nella lingua predefinita è obbligatoria' }, { status: 400 })
    for (const lang of settings.languages) {
      if (typeof body.labels[lang] !== 'string') continue
      const v = next.get(lang)
      if (v) ops.push(prisma.valueListItemLabel.upsert({ where: { itemId_lang: { itemId: item.id, lang } }, update: { label: v }, create: { itemId: item.id, lang, label: v } }))
      else ops.push(prisma.valueListItemLabel.deleteMany({ where: { itemId: item.id, lang } }))
    }
  }
  if (Object.keys(data).length) ops.push(prisma.valueListItem.update({ where: { id: item.id }, data }))
  await prisma.$transaction(ops)
  return NextResponse.json({ ok: true })
}

// Elimina la voce: se e' in uso si disattiva invece (cosi' i record che la usano restano leggibili).
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'valuelists', 'delete')) return NextResponse.json({ error: 'Il tuo profilo non può eliminare voci' }, { status: 403 })
  const item = await prisma.valueListItem.findUnique({ where: { id: params.id }, include: { list: true } })
  if (!item) return NextResponse.json({ error: 'Voce non trovata' }, { status: 404 })
  const usage = await itemUsage(item.list.key, item)
  if (usage > 0) {
    return NextResponse.json({ error: `La voce è usata da ${usage} record: disattivala invece di eliminarla` }, { status: 409 })
  }
  await prisma.valueListItem.delete({ where: { id: item.id } })
  return NextResponse.json({ ok: true })
}
