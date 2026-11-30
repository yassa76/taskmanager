import { NextRequest, NextResponse } from 'next/server'
import { isItemOfList } from '@/lib/valueLists'
import { planContactDelete } from '@/lib/deleteRules'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getVisibility, canSeeContact, canSeeClient, taskWhere, subtaskWhere } from '@/lib/visibility'
import { pickLocation } from '@/lib/geo'
import { logActivity } from '@/lib/activityLog'
import { contactLabel, contactInclude, parseContactBody, toContactDTO, canEditContact, canCreateContactOn } from '@/lib/contacts'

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
  // task e sub-task collegati, solo quelli che la persona puo' vedere
  const [tasks, subtasks] = await Promise.all([
    prisma.task.findMany({ where: { AND: [{ contactId: row.id }, taskWhere(vis)] }, select: { id: true, title: true, endDate: true, client: { select: { name: true } } }, orderBy: { updatedAt: 'desc' }, take: 50 }),
    prisma.subtask.findMany({ where: { AND: [{ contactId: row.id }, subtaskWhere(vis)] }, select: { id: true, title: true, endDate: true, task: { select: { title: true } } }, orderBy: { updatedAt: 'desc' }, take: 50 })
  ])
  return NextResponse.json({
    ...toContactDTO(row, session, vis),
    tasks: tasks.map((t) => ({ id: t.id, title: t.title, endDate: t.endDate ? t.endDate.toISOString() : null, subtitle: t.client?.name ?? null })),
    subtasks: subtasks.map((s) => ({ id: s.id, title: s.title, endDate: s.endDate ? s.endDate.toISOString() : null, subtitle: s.task.title }))
  })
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
  if (parsed.data.roleId && parsed.data.roleId !== row.roleId && !(await isItemOfList('contact_role', parsed.data.roleId, { activeOnly: true }))) {
    return NextResponse.json({ error: 'Ruolo del contatto non valido' }, { status: 400 })
  }
  const location = pickLocation(body)

  // cambio di cliente (o toglierlo): il nuovo cliente deve essere visibile e modificabile
  const clientChanging = body.clientId !== undefined && (body.clientId || null) !== row.clientId
  const newClientId: string | null = clientChanging ? body.clientId || null : row.clientId
  if (clientChanging && newClientId) {
    const nc = await prisma.client.findUnique({ where: { id: newClientId } })
    if (!nc || !(await canSeeClient(vis, nc.id))) return NextResponse.json({ error: 'Cliente non trovato' }, { status: 404 })
    if (!canCreateContactOn(session, vis, nc)) return NextResponse.json({ error: 'Non hai i permessi per spostare il contatto su questo cliente' }, { status: 403 })
  }
  // il principale ha senso solo dentro un cliente; cambiando cliente va riconfermato
  const nextPrimary = !newClientId ? false : clientChanging ? parsed.data.isPrimary === true : parsed.data.isPrimary ?? row.isPrimary

  const updated = await prisma.$transaction(async (tx) => {
    if (nextPrimary && newClientId) await tx.contact.updateMany({ where: { clientId: newClientId, isPrimary: true, id: { not: row.id } }, data: { isPrimary: false } })
    if (clientChanging && newClientId) {
      // task e sub-task collegati restano, ma perdono il contatto se appartengono a un altro cliente
      // (senza cliente il contatto vale per qualunque task: non si tocca nulla)
      const other = { OR: [{ clientId: { not: newClientId } }, { clientId: null }] }
      await tx.task.updateMany({ where: { contactId: row.id, ...other }, data: { contactId: null } })
      await tx.subtask.updateMany({ where: { contactId: row.id, task: other }, data: { contactId: null } })
    }
    return tx.contact.update({
      where: { id: row.id },
      data: {
        ...parsed.data,
        ...(clientChanging ? { clientId: newClientId } : {}),
        isPrimary: nextPrimary,
        ...(location.address !== undefined ? { address: location.address } : {}),
        ...(location.country !== undefined ? { country: location.country } : {}),
        ...(location.province !== undefined ? { province: location.province } : {}),
        ...(location.city !== undefined ? { city: location.city } : {})
      },
      include: contactInclude
    })
  })
  const actor = (session.user as any).id
  const label = contactLabel(updated)
  if (parsed.data.status !== undefined && parsed.data.status !== row.status) {
    await logActivity({ entityType: 'contact', entityId: row.id, action: 'stato', entityLabel: label, detail: `${row.status} → ${parsed.data.status}`, userId: actor })
  }
  if (clientChanging) {
    await logActivity({ entityType: 'contact', entityId: row.id, action: 'modificato', entityLabel: label, detail: `Cliente: ${row.client?.name ?? '—'} → ${updated.client?.name ?? '—'}`, userId: actor })
  }
  return NextResponse.json(toContactDTO(updated, session, vis))
}

// I task e sub-task collegati restano: perdono solo il contatto.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  const { vis, row } = await load(params.id, session)
  if (!row) return NextResponse.json({ error: 'Contatto non trovato' }, { status: 404 })
  if (!canEditContact(session, vis, row, 'delete')) return NextResponse.json({ error: 'Non hai i permessi per eliminare questo contatto' }, { status: 403 })
  const plan = await planContactDelete(row.id)
  if (plan.error) return NextResponse.json({ error: plan.error }, { status: plan.status ?? 409 })
  await logActivity({ entityType: 'contact', entityId: row.id, action: 'eliminato', entityLabel: contactLabel(row), userId: (session.user as any).id })
  await prisma.contact.delete({ where: { id: row.id } })
  return NextResponse.json({ ok: true })
}
