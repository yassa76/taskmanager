import { NextRequest, NextResponse } from 'next/server'
import { isItemOfList } from '@/lib/valueLists'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getVisibility, clientWhere as visClientWhere, taskWhere as visTaskWhere, resolveScope, scopeOwnerWhere } from '@/lib/visibility'
import { canCreate } from '@/lib/permissions'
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

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })

  const vis = await getVisibility(session)
  // vista standard: "miei" e "del mio team" restringono ai clienti di quelle persone; senza vista o "tutti" valgono tutti i visibili
  const scopeParam = new URL(req.url).searchParams.get('scope')
  const scopeWhere = !scopeParam || scopeParam === 'all' ? {} : scopeOwnerWhere(vis, resolveScope(vis, scopeParam))
  const clients = await prisma.client.findMany({
    where: { AND: [visClientWhere(vis), scopeWhere] },
    include: {
      projects: { select: { id: true, name: true } },
      owner: true,
      createdBy: true,
      // i totali contano solo i task che la persona puo' vedere
      tasks: { where: visTaskWhere(vis), select: { closedManually: true, statusOverride: true, subtasks: { select: { status: true } } } }
    },
    orderBy: { name: 'asc' }
  })
  return NextResponse.json(clients.map(toClientDTO))
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  if (!canCreate(session, 'client')) return NextResponse.json({ error: 'Utente in sola lettura' }, { status: 403 })

  const body = await req.json()
  const { name, description, industry, ownerId, status } = body
  const location = pickLocation(body)
  if (!name) return NextResponse.json({ error: 'Nome obbligatorio' }, { status: 400 })
  if (industry && !(await isItemOfList('client_industry', String(industry), { activeOnly: true }))) return NextResponse.json({ error: 'Settore non valido' }, { status: 400 })

  const alreadyExisted = !!(await prisma.client.findUnique({ where: { name } }))

  const client = await prisma.client.upsert({
    where: { name },
    update: {},
    create: {
      name,
      description: description || null,
      industryId: industry || null,
      status: status === 'inattivo' ? 'inattivo' : 'attivo',
      address: location.address ?? null,
      country: location.country ?? null,
      province: location.province ?? null,
      city: location.city ?? null,
      ownerId: ownerId || null,
      createdById: (session.user as any).id
    },
    include: {
      projects: { select: { id: true, name: true } },
      owner: true,
      createdBy: true,
      tasks: { select: { closedManually: true, statusOverride: true, subtasks: { select: { status: true } } } }
    }
  })

  if (!alreadyExisted) {
    await logActivity({
      entityType: 'client',
      entityId: client.id,
      action: 'creato',
      entityLabel: client.name,
      userId: (session.user as any).id
    })
  }

  return NextResponse.json(toClientDTO(client), { status: 201 })
}
