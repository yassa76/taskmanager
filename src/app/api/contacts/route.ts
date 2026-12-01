import { NextRequest, NextResponse } from 'next/server'
import { isItemOfList } from '@/lib/valueLists'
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
  // ricerca di possibili duplicati (modulo nuovo contatto): stesso cognome (+ nome se indicato), stessa email o stesso codice fiscale
  // q: ricerca libera tra i contatti esistenti (nome, cognome, email, codice fiscale) per associarne uno
  const q = (sp.get('q') ?? '').trim()
  const qWhere = q.length >= 2 ? { OR: [{ firstName: { contains: q, mode: 'insensitive' as const } }, { lastName: { contains: q, mode: 'insensitive' as const } }, { email: { contains: q, mode: 'insensitive' as const } }, { taxCode: { contains: q.toUpperCase() } }] } : {}
  const dup = sp.get('duplicates') === '1'
  const dLast = (sp.get('lastName') ?? '').trim()
  const dFirst = (sp.get('firstName') ?? '').trim()
  const dEmail = (sp.get('email') ?? '').trim()
  const dTax = (sp.get('taxCode') ?? '').trim().toUpperCase()
  const dupOr: any[] = []
  if (dLast.length >= 2) dupOr.push({ lastName: { contains: dLast, mode: 'insensitive' }, ...(dFirst.length >= 2 ? { firstName: { contains: dFirst, mode: 'insensitive' } } : {}) })
  if (dEmail.includes('@')) dupOr.push({ email: { equals: dEmail, mode: 'insensitive' } })
  if (dTax.length === 16) dupOr.push({ taxCode: dTax })
  if (dup && dupOr.length === 0) return NextResponse.json([])
  if (sp.has('q') && q.length < 2) return NextResponse.json([])
  const rows = await prisma.contact.findMany({
    where: {
      AND: [
        contactWhere(vis),
        clientId ? { clientId } : {},
        forClient === null ? {} : forClient ? { OR: [{ clientId: forClient }, { clientId: null }] } : { clientId: null },
        !scopeParam || scopeParam === 'all' ? {} : contactScopeWhere(vis, resolveScope(vis, scopeParam)),
        dup ? { OR: dupOr } : {},
        qWhere
      ]
    },
    include: contactInclude,
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    ...(dup ? { take: 5 } : q ? { take: 8 } : {})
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
  if (parsed.data.roleId && !(await isItemOfList('contact_role', parsed.data.roleId, { activeOnly: true }))) {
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
