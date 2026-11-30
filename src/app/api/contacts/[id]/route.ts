import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getVisibility, canSeeContact } from '@/lib/visibility'
import { pickLocation } from '@/lib/geo'
import { contactInclude, parseContactBody, toContactDTO, canEditContact } from '@/lib/contacts'

async function load(id: string, session: any) {
  const vis = await getVisibility(session)
  const row = await prisma.contact.findUnique({ where: { id }, include: contactInclude })
  if (!row || !(await canSeeContact(vis, id))) return { vis, row: null }
  return { vis, row }
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  const { vis, row } = await load(params.id, session)
  if (!row) return NextResponse.json({ error: 'Contatto non trovato' }, { status: 404 })
  return NextResponse.json(toContactDTO(row, session, vis))
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  const { vis, row } = await load(params.id, session)
  if (!row) return NextResponse.json({ error: 'Contatto non trovato' }, { status: 404 })
  if (!canEditContact(session, vis, row, 'update')) return NextResponse.json({ error: 'Non hai i permessi per modificare questo contatto' }, { status: 403 })

  const body = await req.json().catch(() => ({}))
  const parsed = parseContactBody(body, true)
  if (parsed.error) return NextResponse.json({ error: parsed.error }, { status: 400 })
  if (parsed.data.roleId && !(await prisma.contactRole.findUnique({ where: { id: parsed.data.roleId } }))) {
    return NextResponse.json({ error: 'Ruolo del contatto non valido' }, { status: 400 })
  }
  const location = pickLocation(body)

  const updated = await prisma.$transaction(async (tx) => {
    if (parsed.data.isPrimary) await tx.contact.updateMany({ where: { clientId: row.clientId, isPrimary: true, id: { not: row.id } }, data: { isPrimary: false } })
    return tx.contact.update({
      where: { id: row.id },
      data: {
        ...parsed.data,
        ...(location.address !== undefined ? { address: location.address } : {}),
        ...(location.country !== undefined ? { country: location.country } : {}),
        ...(location.province !== undefined ? { province: location.province } : {}),
        ...(location.city !== undefined ? { city: location.city } : {})
      },
      include: contactInclude
    })
  })
  return NextResponse.json(toContactDTO(updated, session, vis))
}

// I task e sub-task collegati restano: perdono solo il contatto.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  const { vis, row } = await load(params.id, session)
  if (!row) return NextResponse.json({ error: 'Contatto non trovato' }, { status: 404 })
  if (!canEditContact(session, vis, row, 'delete')) return NextResponse.json({ error: 'Non hai i permessi per eliminare questo contatto' }, { status: 403 })
  await prisma.contact.delete({ where: { id: row.id } })
  return NextResponse.json({ ok: true })
}
