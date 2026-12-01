import { prisma } from './prisma'
import { labelOfItem } from './valueLists'
import { canCreate, canEditRecord, getUserId, scopeOf } from './permissions'
import { validateTaxCode, normalizeTaxCode } from './taxCode'
import { contactWhere, type Visibility } from './visibility'
import type { ContactDTO } from '@/types'

export const contactInclude = {
  role: { select: { id: true, code: true, labels: true } },
  client: { select: { id: true, name: true, ownerId: true } }
} as const

// 'client' e' facoltativo (contatti senza cliente)
type WithClient = { client: { ownerId: string | null } | null }

function clean(v: unknown, max = 200): string | null {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface ContactInput {
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  taxCode: string | null
  notes: string | null
  status: 'attivo' | 'inattivo'
  roleId: string | null
  isPrimary: boolean
}

// Legge e controlla i campi del contatto (senza l'indirizzo, che passa da pickLocation come per i clienti).
// In modifica ('partial') si valida solo cio' che e' stato inviato.
export function parseContactBody(body: any, partial = false): { data: Partial<ContactInput>; error?: string } {
  const data: Partial<ContactInput> = {}
  if (!partial || body.firstName !== undefined) {
    const v = clean(body.firstName, 60)
    if (!v) return { data, error: 'Nome obbligatorio' }
    data.firstName = v
  }
  if (!partial || body.lastName !== undefined) {
    const v = clean(body.lastName, 60)
    if (!v) return { data, error: 'Cognome obbligatorio' }
    data.lastName = v
  }
  if (body.email !== undefined) {
    const v = clean(body.email, 120)
    if (v && !EMAIL.test(v)) return { data, error: 'Email non valida' }
    data.email = v
  }
  if (body.phone !== undefined) data.phone = clean(body.phone, 40)
  if (body.notes !== undefined) data.notes = clean(body.notes, 5000)
  if (body.status !== undefined) data.status = body.status === 'inattivo' ? 'inattivo' : 'attivo'
  if (body.taxCode !== undefined) {
    const err = validateTaxCode(body.taxCode)
    if (err) return { data, error: err }
    data.taxCode = clean(normalizeTaxCode(String(body.taxCode ?? '')), 16)
  }
  if (body.roleId !== undefined) data.roleId = clean(body.roleId, 60)
  if (body.isPrimary !== undefined) data.isPrimary = !!body.isPrimary
  return { data }
}

// Regole di modifica: il permesso "Contatti" (tutti / solo i creati da me) e, se il ruolo vede i contatti "come il cliente",
// anche il poter modificare il cliente.
export function canEditContact(
  session: any,
  vis: Visibility,
  contact: { createdById: string | null } & WithClient,
  action: 'update' | 'delete' = 'update'
): boolean {
  const scope = scopeOf(session, 'contact', action)
  const allowed = scope === 'all' || (scope === 'own' && !!contact.createdById && contact.createdById === getUserId(session))
  if (!allowed) return false
  // senza cliente non c'e' un genitore da cui ereditare: vale solo il permesso sui contatti
  if (vis.contactMode === 'parent' && contact.client) return canEditRecord(session, contact.client.ownerId, 'client')
  return true
}

export function canCreateContactOn(session: any, vis: Visibility, client: { ownerId: string | null } | null): boolean {
  if (!canCreate(session, 'contact')) return false
  if (vis.contactMode === 'parent' && client) return canEditRecord(session, client.ownerId, 'client')
  return true
}

export function toContactDTO(c: any, session: any, vis: Visibility): ContactDTO {
  return {
    id: c.id,
    firstName: c.firstName,
    lastName: c.lastName,
    email: c.email ?? null,
    phone: c.phone ?? null,
    taxCode: c.taxCode ?? null,
    notes: c.notes ?? null,
    status: c.status === 'inattivo' ? 'inattivo' : 'attivo',
    address: c.address ?? null,
    country: c.country ?? null,
    province: c.province ?? null,
    city: c.city ?? null,
    isPrimary: c.isPrimary,
    role: c.role ? { id: c.role.id, name: labelOfItem(c.role) ?? c.role.code } : null,
    client: c.client ? { id: c.client.id, name: c.client.name } : null,
    createdById: c.createdById ?? null,
    createdAt: c.createdAt.toISOString(),
    canEdit: canEditContact(session, vis, c, 'update'),
    canDelete: canEditContact(session, vis, c, 'delete')
  }
}

// Se il contatto e' "principale", toglie il segno agli altri contatti dello stesso cliente.
export async function clearOtherPrimaries(clientId: string, exceptId: string | null) {
  await prisma.contact.updateMany({
    where: { clientId, isPrimary: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
    data: { isPrimary: false }
  })
}

export function contactLabel(c: { firstName: string; lastName: string }) {
  return `${c.firstName} ${c.lastName}`.trim()
}

// Il contatto di un task/sub-task deve esistere, essere visibile e appartenere al cliente del task.
export async function resolveContactId(
  vis: Visibility,
  contactId: unknown,
  clientId: string | null | undefined
): Promise<{ id: string | null; error?: string }> {
  if (!contactId || typeof contactId !== 'string') return { id: null }
  // il contatto deve essere del cliente del task oppure non avere cliente (allora vale per qualunque task)
  const found = await prisma.contact.findFirst({
    where: { AND: [{ id: contactId }, { OR: clientId ? [{ clientId }, { clientId: null }] : [{ clientId: null }] }, contactWhere(vis)] },
    select: { id: true }
  })
  if (!found) return { id: null, error: clientId ? 'Il contatto non appartiene al cliente scelto' : 'Per scegliere un contatto con un cliente serve prima il cliente del task' }
  return { id: found.id }
}
