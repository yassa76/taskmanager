import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { can } from '@/lib/permissions'

// Ruoli che un contatto puo' avere nell'azienda cliente. L'elenco lo leggono tutti (serve ai menu dei contatti);
// aggiungere, rinominare ed eliminare richiede il permesso "Ruoli dei contatti".
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  const rows = await prisma.contactRole
    .findMany({ orderBy: [{ position: 'asc' }, { name: 'asc' }], include: { _count: { select: { contacts: true } } } })
    .catch(() => [])
  return NextResponse.json({ roles: rows.map((r) => ({ id: r.id, name: r.name, contacts: r._count.contacts })) })
}

// { name }
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'contactroles', 'create')) return NextResponse.json({ error: 'Il tuo profilo non può gestire i ruoli dei contatti' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 40) : ''
  if (!name) return NextResponse.json({ error: 'Dai un nome al ruolo' }, { status: 400 })
  if (await prisma.contactRole.findFirst({ where: { name: { equals: name, mode: 'insensitive' } } })) {
    return NextResponse.json({ error: 'Esiste già un ruolo con questo nome' }, { status: 409 })
  }
  const last = await prisma.contactRole.findFirst({ orderBy: { position: 'desc' } })
  const created = await prisma.contactRole.create({ data: { name, position: (last?.position ?? 0) + 1 } })
  return NextResponse.json({ ok: true, id: created.id })
}

// { id, name }
export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'contactroles', 'update')) return NextResponse.json({ error: 'Il tuo profilo non può gestire i ruoli dei contatti' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const id = typeof body.id === 'string' ? body.id : ''
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 40) : ''
  if (!id || !name) return NextResponse.json({ error: 'Dati mancanti' }, { status: 400 })
  const dup = await prisma.contactRole.findFirst({ where: { name: { equals: name, mode: 'insensitive' }, id: { not: id } } })
  if (dup) return NextResponse.json({ error: 'Esiste già un ruolo con questo nome' }, { status: 409 })
  await prisma.contactRole.update({ where: { id }, data: { name } }).catch(() => null)
  return NextResponse.json({ ok: true })
}

// ?id=  I contatti che lo usavano restano senza ruolo.
export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!can(session, 'contactroles', 'delete')) return NextResponse.json({ error: 'Il tuo profilo non può gestire i ruoli dei contatti' }, { status: 403 })
  const id = new URL(req.url).searchParams.get('id') || ''
  await prisma.contactRole.delete({ where: { id } }).catch(() => null)
  return NextResponse.json({ ok: true })
}
