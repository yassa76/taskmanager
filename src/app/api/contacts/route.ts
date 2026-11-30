import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getVisibility, contactWhere, contactScopeWhere, resolveScope, canSeeClient } from '@/lib/visibility'
import { pickLocation } from '@/lib/geo'
import { logActivity } from '@/lib/activityLog'
import { contactLabel, contactInclude, parseContactBody, toContactDTO, canCreateContactOn } from '@/lib/contacts'

// Elenco dei contatti visibili (opzionale: ?clientId=). La visibilita' dipende dal ruolo (come il cliente / tutti / creati da me).
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  const vis = await getVisibility(session)
  const sp = new URL(req.url).searchParams
  const clientId = sp.get('clientId')
  // forClient: i contatti scegliibili per un task di quel cliente = i suoi + quelli senza cliente (forClient vuoto = solo senza cliente)
  const forClient = sp.get('forClient')
  const scopeParam = sp.get('scope')
  const rows = await prisma.contact.findMany({
    where: {
      AND: [
        contactWhere(vis),
        clientId ? { clientId } : {},
        forClient === null ? {} : forClient ? { OR: [{ clientId: forClient }, { clientId: null }] } : { clientId: null },
        !scopeParam || scopeParam === 'all' ? {} : contactScopeWhere(vis, resolveScope(vis, scopeParam))
      ]
    },
    include: contactInclude,
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }]
  })
  return NextResponse.json(rows.map((c) => toContactDTO(c, session, vis)))
}

// { clientId, firstName, lastName, email?, phone?, taxCode?, roleId?, isPrimary?, address?, country?, province?, city? }
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const vis = await getVisibility(session)

  // il cliente e' facoltativo
  const clientId = typeof body.clientId === 'string' && body.clientId ? body.clientId : null
  const client = clientId ? await prisma.client.findUnique({ where: { id: clientId } }) : null
  if (clientId && (!client || !(await canSeeClient(vis, client.id)))) return NextResponse.json({ error: 'Cliente non trovato' }, { status: 404 })
  if (!canCreateContactOn(session, vis, client)) return NextResponse.json({ error: 'Non hai i permessi per creare contatti per questo cliente' }, { status: 403 })

  const parsed = parseContactBody(body)
  if (parsed.error) return NextResponse.json({ error: parsed.error }, { status: 400 })
  if (parsed.data.roleId && !(await prisma.contactRole.findUnique({ where: { id: parsed.data.roleId } }))) {
    return NextResponse.json({ error: 'Ruolo del contatto non valido' }, { status: 400 })
  }
  const location = pickLocation(body)

  const created = await prisma.$transaction(async (tx) => {
    // il contatto principale ha senso solo dentro un cliente
    const primary = !!clientId && !!parsed.data.isPrimary
    if (primary) await tx.contact.updateMany({ where: { clientId, isPrimary: true }, data: { isPrimary: false } })
    return tx.contact.create({
      data: {
        firstName: parsed.data.firstName!,
        lastName: parsed.data.lastName!,
        email: parsed.data.email ?? null,
        phone: parsed.data.phone ?? null,
        taxCode: parsed.data.taxCode ?? null,
        roleId: parsed.data.roleId ?? null,
        isPrimary: primary,
        notes: parsed.data.notes ?? null,
        address: location.address ?? null,
        country: location.country ?? null,
        province: location.province ?? null,
        city: location.city ?? null,
        clientId,
        createdById: (session.user as any).id
      },
      include: contactInclude
    })
  })
  await logActivity({ entityType: 'contact', entityId: created.id, action: 'creato', entityLabel: contactLabel(created), userId: (session.user as any).id })
  return NextResponse.json(toContactDTO(created, session, vis), { status: 201 })
}
