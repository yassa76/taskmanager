'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import ContactFormModal from './ContactFormModal'
import { EditIcon, DeleteIcon } from './icons'
import { useCan } from '@/lib/useCan'
import { BTN_PRIMARY } from './PageBar'
import type { ContactDTO } from '@/types'

// Contatti di un cliente, nella scheda del cliente. Chi vede il cliente vede i contatti secondo la visibilita' del suo ruolo.
export default function ClientContacts({ clientId }: { clientId: string }) {
  const canCreate = useCan('contact', 'create')
  const [rows, setRows] = useState<ContactDTO[] | null>(null)
  const [editing, setEditing] = useState<ContactDTO | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await fetch(`/api/contacts?clientId=${clientId}`)
    setRows(res.ok ? await res.json() : [])
  }, [clientId])
  useEffect(() => {
    load()
  }, [load])

  async function remove(c: ContactDTO) {
    if (!confirm(`Eliminare il contatto ${c.firstName} ${c.lastName}? I task e sub-task collegati restano, senza contatto.`)) return
    const res = await fetch(`/api/contacts/${c.id}`, { method: 'DELETE' })
    if (!res.ok) return setError((await res.json().catch(() => ({}))).error || 'Errore')
    load()
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl mb-4 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-100">
        <h2 className="font-semibold text-slate-800">
          Contatti {rows ? <span className="text-slate-400 font-normal">({rows.length})</span> : null}
        </h2>
        {canCreate && (
          <button onClick={() => setCreating(true)} className={BTN_PRIMARY} title="Nuovo contatto">
            + Nuovo
          </button>
        )}
      </div>
      {error && <p className="text-sm text-red-600 px-4 py-2">{error}</p>}
      {!rows && <p className="text-sm text-slate-400 px-4 py-3">Caricamento...</p>}
      {rows && rows.length === 0 && <p className="text-sm text-slate-400 px-4 py-3">Nessun contatto per questo cliente.</p>}
      {rows && rows.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {rows.map((c) => (
            <li key={c.id} className="px-4 py-2.5 flex items-start justify-between gap-3 text-sm">
              <div className="min-w-0">
                <Link href={`/contacts/${c.id}`} className="font-medium text-slate-800 hover:text-brand-600 hover:underline text-left">
                  {c.firstName} {c.lastName}
                </Link>
                {c.status === 'inattivo' && <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">Inattivo</span>}
                {c.isPrimary && <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-brand-50 text-brand-700">Principale</span>}
                {c.role && <span className="ml-2 text-xs text-slate-500">{c.role.name}</span>}
                <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-x-3">
                  {c.email && (
                    <a href={`mailto:${c.email}`} className="hover:text-brand-600 hover:underline">
                      {c.email}
                    </a>
                  )}
                  {c.phone && (
                    <a href={`tel:${c.phone}`} className="hover:text-brand-600 hover:underline">
                      {c.phone}
                    </a>
                  )}
                  {c.city && <span>{c.city}</span>}
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                {c.canEdit && (
                  <button onClick={() => setEditing(c)} title="Modifica" className="text-brand-600 hover:bg-brand-50 p-1 rounded">
                    <EditIcon />
                  </button>
                )}
                {c.canDelete && (
                  <button onClick={() => remove(c)} title="Elimina" className="text-red-600 hover:bg-red-50 p-1 rounded">
                    <DeleteIcon />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {(creating || editing) && (
        <ContactFormModal
          contact={editing}
          clientId={clientId}
          readOnly={!!editing && !editing.canEdit}
          onClose={() => {
            setCreating(false)
            setEditing(null)
          }}
          onSaved={() => {
            setCreating(false)
            setEditing(null)
            load()
          }}
        />
      )}
    </div>
  )
}
