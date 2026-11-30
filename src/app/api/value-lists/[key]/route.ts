import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { can } from '@/lib/permissions'
import { getValueListSettings, loadItems } from '@/lib/valueLists'

// Le voci di una lista. Chi e' collegato legge le voci attive (servono alle tendine dei campi);
// `?admin=1` (permesso "Liste valori") restituisce anche le disattivate, le etichette di tutte le lingue e gli usi.
export async function GET(req: NextRequest, { params }: { params: { key: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  const sp = new URL(req.url).searchParams
  const admin = sp.get('admin') === '1'
  if (admin && !can(session, 'valuelists', 'read')) return NextResponse.json({ error: 'Il tuo profilo non può vedere le liste valori' }, { status: 403 })
  const list = await prisma.valueList.findUnique({ where: { key: params.key } })
  if (!list) return NextResponse.json({ error: 'Lista non trovata' }, { status: 404 })
  // `inactive=1`: anche le voci disattivate, solo id/codice/etichetta (serve a mostrare il valore di record che usano una voce ormai disattivata)
  const items = await loadItems(params.key, { lang: sp.get('lang') || undefined, all: admin, inactive: sp.get('inactive') === '1' })
  return NextResponse.json({
    list: { id: list.id, key: list.key, name: list.name, description: list.description, isSystem: list.isSystem },
    items: items ?? [],
    settings: await getValueListSettings()
  })
}

// Nome e descrizione { name?, description? }
export async function PATCH(req: NextRequest, { params }: { params: { key: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'valuelists', 'update')) return NextResponse.json({ error: 'Il tuo profilo non può modificare le liste valori' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const data: { name?: string; description?: string | null } = {}
  if (typeof body.name === 'string') {
    const n = body.name.trim().slice(0, 60)
    if (!n) return NextResponse.json({ error: 'Il nome non può essere vuoto' }, { status: 400 })
    data.name = n
  }
  if (body.description !== undefined) data.description = typeof body.description === 'string' && body.description.trim() ? body.description.trim().slice(0, 200) : null
  await prisma.valueList.update({ where: { key: params.key }, data }).catch(() => null)
  return NextResponse.json({ ok: true })
}

// Elimina la lista (solo se non e' collegata a un campo dell'app)
export async function DELETE(_req: NextRequest, { params }: { params: { key: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'valuelists', 'delete')) return NextResponse.json({ error: 'Il tuo profilo non può eliminare liste valori' }, { status: 403 })
  const list = await prisma.valueList.findUnique({ where: { key: params.key } })
  if (!list) return NextResponse.json({ error: 'Lista non trovata' }, { status: 404 })
  if (list.isSystem) return NextResponse.json({ error: 'Questa lista è usata da un campo dell’app: non si elimina' }, { status: 400 })
  await prisma.valueList.delete({ where: { id: list.id } })
  return NextResponse.json({ ok: true })
}
