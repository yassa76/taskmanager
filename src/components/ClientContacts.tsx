'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import ContactFormModal from './ContactFormModal'
import DataTable, { type Column } from './DataTable'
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

  // il contatto principale per primo, poi per cognome
  const sorted = [...(rows ?? [])].sort((x, y) => Number(y.isPrimary) - Number(x.isPrimary) || x.lastName.localeCompare(y.lastName) || x.firstName.localeCompare(y.firstName))
  const dash = <span className="text-slate-300">—</span>
  const columns: Column<ContactDTO>[] = [
    {
      id: 'name',
      label: 'Nome',
      primary: true,
      render: (c) => (
        <Link href={`/contacts/${c.id}`} className="text-brand-600 font-semibold hover:underline">
          {c.firstName} {c.lastName}
        </Link>
      ),
      exportValue: (c) => `${c.firstName} ${c.lastName}`
    },
    {
      id: 'primary',
      label: 'Principale',
      render: (c) => (c.isPrimary ? <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-brand-50 text-brand-700">Principale</span> : dash),
      exportValue: (c) => (c.isPrimary ? 'Sì' : 'No')
    },
    { id: 'role', label: 'Ruolo', render: (c) => c.role?.name ?? dash, exportValue: (c) => c.role?.name },
    {
      id: 'email',
      label: 'Email',
      render: (c) =>
        c.email ? (
          <a href={`mailto:${c.email}`} className="hover:text-brand-600 hover:underline">
            {c.email}
          </a>
        ) : (
          dash
        ),
      exportValue: (c) => c.email
    },
    {
      id: 'phone',
      label: 'Telefono',
      render: (c) =>
        c.phone ? (
          <a href={`tel:${c.phone}`} className="hover:text-brand-600 hover:underline">
            {c.phone}
          </a>
        ) : (
          dash
        ),
      exportValue: (c) => c.phone
    },
    { id: 'city', label: 'Città', render: (c) => c.city ?? dash, exportValue: (c) => c.city },
    {
      id: 'status',
      label: 'Stato',
      render: (c) => (
        <span className={c.status === 'inattivo' ? 'px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700' : 'px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700'}>
          {c.status === 'inattivo' ? 'Inattivo' : 'Attivo'}
        </span>
      ),
      exportValue: (c) => (c.status === 'inattivo' ? 'Inattivo' : 'Attivo')
    },
    { id: 'taxCode', label: 'Codice fiscale', defaultHidden: true, render: (c) => <span className="font-mono text-xs">{c.taxCode ?? '—'}</span>, exportValue: (c) => c.taxCode },
    { id: 'notes', label: 'Note', defaultHidden: true, render: (c) => <span className="text-xs text-slate-600 line-clamp-2">{c.notes ?? '—'}</span>, exportValue: (c) => c.notes },
    {
      id: 'actions',
      label: '',
      fixed: true,
      align: 'right',
      render: (c) => (
        <span className="inline-flex gap-1">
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
        </span>
      )
    }
  ]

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
      <DataTable
        bare
        localSort
        tableId="client-contacts"
        exportRows={sorted}
        exportName="contatti-cliente"
        columns={columns}
        rows={sorted}
        rowKey={(c) => c.id}
        loading={!rows}
        emptyText="Nessun contatto per questo cliente."
      />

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
