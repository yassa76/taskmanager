import { NextRequest, NextResponse } from 'next/server'
import { isItemOfList } from '@/lib/valueLists'
import { planContactDelete } from '@/lib/deleteRules'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getVisibility, contactWhere } from '@/lib/visibility'
import { contactInclude, canEditContact, contactLabel } from '@/lib/contacts'
import { logActivity } from '@/lib/activityLog'

// Azione di gruppo sui contatti: { ids, status? | roleId? (null = nessun ruolo) | delete? }.
// Ogni contatto segue le sue regole di permesso: quelli non modificabili si saltano e vengono contati in "failed".
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Non autenticato' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const ids: string[] = Array.isArray(body.ids) ? body.ids.filter((x: unknown) => typeof x === 'string').slice(0, 500) : []
  if (ids.length === 0) return NextResponse.json({ error: 'Nessun contatto selezionato' }, { status: 400 })

  const wantsDelete = body.delete === true
  const status = body.status === 'attivo' || body.status === 'inattivo' ? body.status : undefined
  const hasRole = body.roleId !== undefined
  const roleId: string | null = typeof body.roleId === 'string' && body.roleId ? body.roleId : null
  if (!wantsDelete && status === undefined && !hasRole) return NextResponse.json({ error: 'Nessuna azione richiesta' }, { status: 400 })
  if (roleId && !(await isItemOfList('contact_role', roleId, { activeOnly: true }))) {
    return NextResponse.json({ error: 'Ruolo del contatto non valido' }, { status: 400 })
  }

  const vis = await getVisibility(session)
  const rows = await prisma.contact.findMany({ where: { AND: [{ id: { in: ids } }, contactWhere(vis)] }, include: contactInclude })
  const actor = (session.user as any).id
  let done = 0
  for (const row of rows) {
    if (!canEditContact(session, vis, row, wantsDelete ? 'delete' : 'update')) continue
    if (wantsDelete) {
      if ((await planContactDelete(row.id)).error) continue // bloccato dalla regola di cancellazione
      await logActivity({ entityType: 'contact', entityId: row.id, action: 'eliminato', entityLabel: contactLabel(row), userId: actor })
      await prisma.contact.delete({ where: { id: row.id } })
    } else {
      await prisma.contact.update({ where: { id: row.id }, data: { ...(status !== undefined ? { status } : {}), ...(hasRole ? { roleId } : {}) } })
      if (status !== undefined && status !== row.status) {
        await logActivity({ entityType: 'contact', entityId: row.id, action: 'stato', entityLabel: contactLabel(row), detail: `${row.status} → ${status}`, userId: actor })
      }
    }
    done++
  }
  return NextResponse.json({ ok: true, done, failed: ids.length - done })
}
