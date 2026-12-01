import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { can } from '@/lib/permissions'
import { getValueListSettings } from '@/lib/valueLists'

function cleanLabels(input: unknown, allowed: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  if (input && typeof input === 'object') {
    for (const [lang, v] of Object.entries(input as Record<string, unknown>)) {
      if (allowed.includes(lang) && typeof v === 'string' && v.trim()) out[lang] = v.trim().slice(0, 80)
    }
  }
  return out
}

// Nuova voce { code?, labels: { it: '...' }, position? }. Il codice e' stabile: se manca si usa l'etichetta predefinita.
export async function POST(req: NextRequest, { params }: { params: { key: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'valuelists', 'create')) return NextResponse.json({ error: 'Il tuo profilo non può aggiungere voci' }, { status: 403 })
  const list = await prisma.valueList.findUnique({ where: { key: params.key } })
  if (!list) return NextResponse.json({ error: 'Lista non trovata' }, { status: 404 })
  const body = await req.json().catch(() => ({}))
  const settings = await getValueListSettings()
  const labels = cleanLabels(body.labels, settings.languages)
  if (!labels[settings.defaultLang]) return NextResponse.json({ error: 'Scrivi almeno l’etichetta nella lingua predefinita' }, { status: 400 })
  const code = (typeof body.code === 'string' && body.code.trim() ? body.code.trim() : labels[settings.defaultLang]).slice(0, 60)
  if (await prisma.valueListItem.findUnique({ where: { listId_code: { listId: list.id, code } } })) {
    return NextResponse.json({ error: 'Esiste già una voce con questo codice' }, { status: 409 })
  }
  const last = await prisma.valueListItem.findFirst({ where: { listId: list.id }, orderBy: { position: 'desc' } })
  const position = Number.isFinite(body.position) ? Math.trunc(body.position) : (last?.position ?? 0) + 10
  const created = await prisma.valueListItem.create({
    data: { listId: list.id, code, position, labels: { create: Object.entries(labels).map(([lang, label]) => ({ lang, label })) } }
  })
  return NextResponse.json({ id: created.id }, { status: 201 })
}

// Nuovo ordine { ids: [...] }: le voci prendono posizioni 10, 20, 30...
export async function PUT(req: NextRequest, { params }: { params: { key: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'valuelists', 'update')) return NextResponse.json({ error: 'Il tuo profilo non può modificare le liste valori' }, { status: 403 })
  const list = await prisma.valueList.findUnique({ where: { key: params.key } })
  if (!list) return NextResponse.json({ error: 'Lista non trovata' }, { status: 404 })
  const body = await req.json().catch(() => ({}))
  const ids: string[] = Array.isArray(body.ids) ? body.ids.filter((x: unknown) => typeof x === 'string') : []
  const valid = new Set((await prisma.valueListItem.findMany({ where: { listId: list.id }, select: { id: true } })).map((i) => i.id))
  await prisma.$transaction(ids.filter((id) => valid.has(id)).map((id, i) => prisma.valueListItem.update({ where: { id }, data: { position: (i + 1) * 10 } })))
  return NextResponse.json({ ok: true })
}
