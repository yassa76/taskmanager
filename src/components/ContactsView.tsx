'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import DataTable, { type Column } from './DataTable'
import ContactFormModal from './ContactFormModal'
import PageBar, { BTN, BTN_PRIMARY } from './PageBar'
import { ArrowLeftIcon, ArrowRightIcon, DeleteIcon, EditIcon, RefreshIcon } from './icons'
import { useCan } from '@/lib/useCan'
import { formatNumber } from '@/lib/formatNumber'
import { filterSelectClass } from '@/lib/ui'
import type { ContactDTO } from '@/types'

const PAGE_SIZE = 25

type SortKey = 'name' | 'client' | 'role' | 'city'

export default function ContactsView() {
  const params = useSearchParams()
  const router = useRouter()
  const canCreate = useCan('contact', 'create')
  const [rows, setRows] = useState<ContactDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [clients, setClients] = useState<{ id: string; name: string }[]>([])
  const [search, setSearch] = useState('')
  const [clientFilter, setClientFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<ContactDTO | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const [c, cl] = await Promise.all([fetch('/api/contacts'), fetch('/api/clients')])
    setRows(c.ok ? await c.json() : [])
    if (cl.ok) setClients((await cl.json()).map((x: any) => ({ id: x.id, name: x.name })))
    setLoading(false)
  }, [])
  useEffect(() => {
    load()
  }, [load])

  // arrivo dalla ricerca globale: /contacts?open=ID apre la scheda
  const openId = params?.get('open')
  useEffect(() => {
    if (!openId || rows.length === 0) return
    const c = rows.find((r) => r.id === openId)
    if (c) setEditing(c)
  }, [openId, rows])

  const roleNames = useMemo(() => Array.from(new Set(rows.map((r) => r.role?.name).filter(Boolean) as string[])).sort(), [rows])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const out = rows.filter((c) => {
      if (clientFilter && c.client.id !== clientFilter) return false
      if (roleFilter && c.role?.name !== roleFilter) return false
      if (!q) return true
      return [c.firstName, c.lastName, c.email, c.phone, c.taxCode, c.city, c.client.name].some((v) => (v ?? '').toLowerCase().includes(q))
    })
    const val = (c: ContactDTO) =>
      sortKey === 'name' ? `${c.lastName} ${c.firstName}` : sortKey === 'client' ? c.client.name : sortKey === 'role' ? c.role?.name ?? '' : c.city ?? ''
    out.sort((a, b) => val(a).localeCompare(val(b), 'it', { sensitivity: 'base' }) * (sortDir === 'asc' ? 1 : -1))
    return out
  }, [rows, search, clientFilter, roleFilter, sortKey, sortDir])

  useEffect(() => setPage(1), [search, clientFilter, roleFilter])
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  function toggleSort(k: SortKey) {
    if (k === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(k)
      setSortDir('asc')
    }
  }

  async function remove(c: ContactDTO) {
    if (!confirm(`Eliminare il contatto ${c.firstName} ${c.lastName}? I task e sub-task collegati restano, senza contatto.`)) return
    const res = await fetch(`/api/contacts/${c.id}`, { method: 'DELETE' })
    if (!res.ok) return setError((await res.json().catch(() => ({}))).error || 'Errore')
    load()
  }

  const columns: Column<ContactDTO>[] = [
    {
      id: 'name',
      label: 'Nome',
      sortKey: 'name',
      primary: true,
      render: (c) => (
        <button onClick={() => setEditing(c)} className="font-medium text-slate-800 hover:text-brand-600 hover:underline text-left">
          {c.lastName} {c.firstName}
          {c.isPrimary && <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-brand-50 text-brand-700">Principale</span>}
        </button>
      ),
      exportValue: (c) => `${c.firstName} ${c.lastName}`
    },
    {
      id: 'client',
      label: 'Cliente',
      sortKey: 'client',
      render: (c) => (
        <Link href={`/clients/${c.client.id}`} className="text-slate-700 hover:text-brand-600 hover:underline">
          {c.client.name}
        </Link>
      ),
      exportValue: (c) => c.client.name
    },
    { id: 'role', label: 'Ruolo', sortKey: 'role', render: (c) => c.role?.name ?? <span className="text-slate-300">—</span>, exportValue: (c) => c.role?.name },
    {
      id: 'email',
      label: 'Email',
      render: (c) =>
        c.email ? (
          <a href={`mailto:${c.email}`} className="hover:text-brand-600 hover:underline">
            {c.email}
          </a>
        ) : (
          <span className="text-slate-300">—</span>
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
          <span className="text-slate-300">—</span>
        ),
      exportValue: (c) => c.phone
    },
    { id: 'taxCode', label: 'Codice fiscale', defaultHidden: true, render: (c) => <span className="font-mono text-xs">{c.taxCode ?? '—'}</span>, exportValue: (c) => c.taxCode },
    { id: 'city', label: 'Città', sortKey: 'city', render: (c) => c.city ?? <span className="text-slate-300">—</span>, exportValue: (c) => c.city },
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
    <div>
      <PageBar
        left={
          <>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca nome, email, telefono, codice fiscale..."
              className="border border-slate-300 rounded-lg px-3 h-9 text-sm w-64 max-w-full"
            />
            <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className={filterSelectClass(clientFilter)}>
              <option value="">Tutti i clienti</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className={filterSelectClass(roleFilter)}>
              <option value="">Tutti i ruoli</option>
              {roleNames.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </>
        }
        right={
          <>
            <button onClick={load} className={BTN} title="Aggiorna">
              <RefreshIcon /> Aggiorna
            </button>
            {canCreate && (
              <button onClick={() => setCreating(true)} className={BTN_PRIMARY} title="Nuovo contatto">
                + Nuovo
              </button>
            )}
          </>
        }
      />
      {error && <p className="text-sm text-red-600 mb-2">{error}</p>}

      <DataTable
        tableId="contacts"
        exportRows={filtered}
        exportName="contatti"
        columns={columns}
        rows={paged}
        rowKey={(c) => c.id}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={(k) => toggleSort(k as SortKey)}
        loading={loading}
        emptyText={rows.length === 0 ? 'Nessun contatto ancora.' : 'Nessun contatto trovato con questi filtri.'}
      />

      {filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between mt-3 text-sm text-slate-500">
          <span>
            {formatNumber(filtered.length)} contatti totali — pagina {page} di {totalPages}
          </span>
          <div className="flex gap-1">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="px-3 h-9 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-slate-100">
              <ArrowLeftIcon /> Precedente
            </button>
            <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-3 h-9 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-slate-100">
              Successiva <ArrowRightIcon />
            </button>
          </div>
        </div>
      )}

      {(creating || editing) && (
        <ContactFormModal
          contact={editing}
          clients={clients}
          readOnly={!!editing && !editing.canEdit}
          onClose={() => {
            setCreating(false)
            setEditing(null)
            if (openId) router.replace('/contacts')
          }}
          onSaved={() => {
            setCreating(false)
            setEditing(null)
            if (openId) router.replace('/contacts')
            load()
          }}
        />
      )}
    </div>
  )
}
