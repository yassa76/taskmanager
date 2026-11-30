import { NextRequest, NextResponse } from 'next/server'
import { isItemOfList } from '@/lib/valueLists'
import { planClientDelete, logPlan } from '@/lib/deleteRules'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getVisibility, canSeeClient, taskWhere as visTaskWhere } from '@/lib/visibility'
import { canEditRecord, canDeleteRecord } from '@/lib/permissions'
import { deriveTaskStatus } from '@/lib/taskStatus'
import { logActivity } from '@/lib/activityLog'
import { pickLocation } from '@/lib/geo'
import type { ClientDTO } from '@/types'

function toClientDTO(client: any): ClientDTO {
  const activeTasksCount = (client.tasks || []).filter((t: any) => {
    const derived = deriveTaskStatus(
      t.subtasks.map((s: any) => s.status),
      t.closedManually,
      t.statusOverride
    )
    return derived.status !== 'completato' && derived.status !== 'annullato'
  }).length

  return {
    id: client.id,
    name: client.name,
    description: client.description,
    industry: client.industryId,
    status: client.status,
    address: client.address ?? null,
    country: client.country ?? null,
    province: client.province ?? null,
    city: client.city ?? null,
    owner: client.owner
      ? { id: client.owner.id, name: client.owner.name, email: client.owner.email }
      : null,
    createdBy: client.createdBy
      ? { id: client.createdBy.id, name: client.createdBy.name, email: client.createdBy.email }
      : null,
    createdAt: client.createdAt.toISOString(),
    projects: client.projects.map((p: any) => ({ id: p.id, name: p.name })),
    activeTasksCount
  }
}

const clientInclude = (vis: Awaited<ReturnType<typeof getVisibility>>) =>
  ({
    projects: { select: { id: true, name: true } },
    owner: true,
    createdBy: true,
    tasks: { where: visTaskWhere(vis), select: { closedManually: true, statusOverride: true, subtasks: { select: { status: true } } } }
  }) as const

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })

  const vis = await getVisibility(session)
  const client = await prisma.client.findUnique({
    where: { id: params.id },
    include: clientInclude(vis)
  })
  if (!client || !(await canSeeClient(vis, params.id))) return NextResponse.json({ error: 'Cliente non trovato' }, { status: 404 })

  return NextResponse.json(toClientDTO(client))
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })

  const vis = await getVisibility(session)
  const existing = await prisma.client.findUnique({ where: { id: params.id }, include: { owner: true } })
  if (!existing || !(await canSeeClient(vis, params.id))) return NextResponse.json({ error: 'Cliente non trovato' }, { status: 404 })
  if (!canEditRecord(session, existing.ownerId, 'client')) {
    return NextResponse.json({ error: 'Non hai i permessi per modificare questo cliente' }, { status: 403 })
  }

  const body = await req.json()
  const { name, description, industry, ownerId, status } = body
  const location = pickLocation(body)
  // il settore deve essere una voce attiva della lista (o restare quello che il cliente ha gia')
  if (industry && industry !== existing.industryId && !(await isItemOfList('client_industry', String(industry), { activeOnly: true }))) {
    return NextResponse.json({ error: 'Settore non valido' }, { status: 400 })
  }

  const client = await prisma.client.update({
    where: { id: params.id },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description: description || null } : {}),
      ...(industry !== undefined ? { industryId: industry || null } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(location.address !== undefined ? { address: location.address } : {}),
      ...(location.country !== undefined ? { country: location.country } : {}),
      ...(location.province !== undefined ? { province: location.province } : {}),
      ...(location.city !== undefined ? { city: location.city } : {}),
      ...(ownerId !== undefined ? { ownerId: ownerId || null } : {})
    },
    include: clientInclude(vis)
  })

  if (status !== undefined && status !== existing.status) {
    await logActivity({
      entityType: 'client',
      entityId: client.id,
      action: 'stato',
      entityLabel: client.name,
      detail: `${existing.status} → ${status}`,
      userId: (session.user as any).id
    })
  }

  if (ownerId !== undefined && (ownerId || null) !== existing.ownerId) {
    await logActivity({
      entityType: 'client',
      entityId: client.id,
      action: 'owner',
      entityLabel: client.name,
      detail: `${existing.owner?.name || existing.owner?.email || '—'} → ${client.owner?.name || client.owner?.email || '—'}`,
      userId: (session.user as any).id
    })
  }

  return NextResponse.json(toClientDTO(client))
}

// Elimina il cliente. I progetti collegati vengono eliminati a cascata; i task
// che facevano riferimento a quei progetti restano ma perdono il collegamento
// (projectId diventa null) invece di essere cancellati.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })

  const vis = await getVisibility(session)
  const existing = await prisma.client.findUnique({ where: { id: params.id } })
  if (!existing || !(await canSeeClient(vis, params.id))) return NextResponse.json({ error: 'Cliente non trovato' }, { status: 404 })
  if (!canDeleteRecord(session, existing.ownerId, 'client')) {
    return NextResponse.json({ error: 'Non hai i permessi per eliminare questo cliente' }, { status: 403 })
  }

  // cosa fare di task e contatti lo decide la regola di cancellazione (Admin)
  const plan = await planClientDelete(session, vis, params.id)
  if (plan.error) return NextResponse.json({ error: plan.error }, { status: plan.status ?? 409 })

  await logActivity({
    entityType: 'client',
    entityId: existing.id,
    action: 'eliminato',
    entityLabel: existing.name,
    userId: (session.user as any).id
  })

  await prisma.$transaction(
    async (tx) => {
      await plan.run(tx)
      await tx.client.delete({ where: { id: params.id } })
    },
    { timeout: 30000 }
  )
  await logPlan(plan, (session.user as any).id)
  return NextResponse.json({ ok: true })
}
