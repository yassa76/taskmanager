'use client'

import { useEffect, useState } from 'react'
import { useCan } from '@/lib/useCan'
import { BTN } from './PageBar'
import { EditIcon, DeleteIcon } from './icons'

interface Row {
  id: string
  name: string
  contacts: number
}

export default function ContactRolesSettings() {
  const canCreate = useCan('contactroles', 'create')
  const canUpdate = useCan('contactroles', 'update')
  const canDelete = useCan('contactroles', 'delete')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function load() {
    const d = await fetch('/api/settings/contact-roles').then((r) => r.json()).catch(() => null)
    setRows(d?.roles ?? [])
  }
  useEffect(() => {
    load()
  }, [])

  async function call(method: string, body?: unknown, query = '') {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/settings/contact-roles${query}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) {
      setError(data.error || `Errore (status ${res.status})`)
      return false
    }
    await load()
    return true
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 max-w-2xl">
      <p className="text-sm text-slate-500 mb-4">
        Elenco dei ruoli tra cui scegliere nei contatti dei clienti (per esempio Referente, Decisore, Amministrazione).
      </p>
      {!rows && <p className="text-sm text-slate-400">Caricamento...</p>}
      {rows && (
        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg mb-4">
          {rows.length === 0 && <li className="px-3 py-3 text-sm text-slate-400">Nessun ruolo: aggiungine uno qui sotto.</li>}
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              {editing?.id === r.id ? (
                <>
                  <input
                    value={editing.name}
                    onChange={(e) => setEditing({ id: r.id, name: e.target.value })}
                    className="flex-1 border border-slate-300 rounded-lg px-2 h-9"
                    autoFocus
                  />
                  <button
                    className={BTN}
                    disabled={busy}
                    onClick={async () => {
                      if (await call('PATCH', { id: r.id, name: editing.name })) setEditing(null)
                    }}
                  >
                    Salva
                  </button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-slate-800">
                    {r.name}
                    {r.contacts > 0 && <span className="ml-2 text-xs text-slate-500">{r.contacts} contatti</span>}
                  </span>
                  {canUpdate && (
                    <button title="Rinomina" onClick={() => setEditing({ id: r.id, name: r.name })} className="text-brand-600 p-1 rounded hover:bg-brand-50">
                      <EditIcon />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      title={r.contacts > 0 ? 'I contatti con questo ruolo resteranno senza ruolo' : 'Elimina'}
                      disabled={busy}
                      onClick={() => {
                        if (confirm(`Eliminare il ruolo "${r.name}"?${r.contacts > 0 ? ` I ${r.contacts} contatti che lo usano resteranno senza ruolo.` : ''}`)) call('DELETE', undefined, `?id=${r.id}`)
                      }}
                      className="text-red-600 p-1 rounded hover:bg-red-50"
                    >
                      <DeleteIcon />
                    </button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {canCreate && (
        <div className="flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nuovo ruolo"
            className="flex-1 border border-slate-300 rounded-lg px-3 h-9 text-sm"
            onKeyDown={async (e) => {
              if (e.key === 'Enter' && name.trim() && (await call('POST', { name }))) setName('')
            }}
          />
          <button
            className={BTN}
            disabled={busy || !name.trim()}
            onClick={async () => {
              if (await call('POST', { name })) setName('')
            }}
          >
            + Aggiungi
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
    </div>
  )
}
