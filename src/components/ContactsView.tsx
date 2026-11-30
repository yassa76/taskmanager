'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import DataTable, { type Column } from './DataTable'
import ContactFormModal from './ContactFormModal'
import PageBar, { BTN, BTN_PRIMARY } from './PageBar'
import { ArrowLeftIcon, ArrowRightIcon, CloseIcon, DeleteIcon, EditIcon, RefreshIcon } from './icons'
import SavedViews from './SavedViews'
import { useScopes } from '@/lib/useScopes'
import { isViewScope, type ViewScope } from '@/lib/scopesShared'
import { useCan } from '@/lib/useCan'
import { formatNumber } from '@/lib/formatNumber'
import { filterSelectClass } from '@/lib/ui'
import type { ContactDTO } from '@/types'

const PAGE_SIZE = 25

type SortKey = 'name' | 'client' | 'role' | 'city' | 'status' | 'primary'

export default function ContactsView() {
  const canCreate = useCan('contact', 'create')
  const [rows, setRows] = useState<ContactDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [clients, setClients] = useState<{ id: string; name: string }[]>([])
  const [search, setSearch] = useState('')
  const [clientFilter, setClientFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [roleOptions, setRoleOptions] = useState<{ id: string; name: string }[]>([])
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<ContactDTO | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // vista standard (miei / del mio team / tutti): se non e' disponibile si usa la piu' ampia
  const scopes = useScopes()
  const [scopeSel, setScopeSel] = useState<ViewScope>('mine')
  const scope: ViewScope = scopes.includes(scopeSel) ? scopeSel : scopes[scopes.length - 1]

  // filtri ricordati navigando su altre pagine (come nei Clienti)
  const [restored, setRestored] = useState(false)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('contactsFilters')
      if (raw) {
        const f = JSON.parse(raw)
        setSearch(f.search || '')
        setClientFilter(f.client || '')
        setRoleFilter(f.role || '')
        setStatusFilter(f.status || '')
        if (isViewScope(f.scope)) setScopeSel(f.scope)
      }
    } catch {}
    setRestored(true)
  }, [])
  useEffect(() => {
    if (!restored) return
    try {
      sessionStorage.setItem('contactsFilters', JSON.stringify({ search, client: clientFilter, role: roleFilter, status: statusFilter, scope: scopeSel }))
    } catch {}
  }, [restored, search, clientFilter, roleFilter, statusFilter, scopeSel])

  const load = useCallback(async () => {
    setLoading(true)
    const [c, cl] = await Promise.all([fetch(`/api/contacts?scope=${scope}`), fetch('/api/clients?scope=all')])
    setRows(c.ok ? await c.json() : [])
    if (cl.ok) setClients((await cl.json()).map((x: any) => ({ id: x.id, name: x.name })))
    setLoading(false)
  }, [scope])
  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    fetch('/api/settings/contact-roles')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setRoleOptions(d.roles ?? []))
      .catch(() => {})
  }, [])

  const roleNames = useMemo(() => Array.from(new Set(rows.map((r) => r.role?.name).filter(Boolean) as string[])).sort(), [rows])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const out = rows.filter((c) => {
      if (clientFilter === '__none' ? !!c.client : clientFilter && c.client?.id !== clientFilter) return false
      if (roleFilter && c.role?.name !== roleFilter) return false
      if (statusFilter && c.status !== statusFilter) return false
      if (!q) return true
      return [c.firstName, c.lastName, c.email, c.phone, c.taxCode, c.city, c.client?.name].some((v) => (v ?? '').toLowerCase().includes(q))
    })
    const val = (c: ContactDTO) =>
      sortKey === 'name' ? `${c.lastName} ${c.firstName}` : sortKey === 'client' ? c.client?.name ?? '' : sortKey === 'role' ? c.role?.name ?? '' : sortKey === 'status' ? c.status : sortKey === 'primary' ? (c.isPrimary ? '0' : '1') : c.city ?? ''
    out.sort((a, b) => val(a).localeCompare(val(b), 'it', { sensitivity: 'base' }) * (sortDir === 'asc' ? 1 : -1))
    return out
  }, [rows, search, clientFilter, roleFilter, statusFilter, sortKey, sortDir])

  useEffect(() => setPage(1), [search, clientFilter, roleFilter, statusFilter])
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  function toggleSort(k: SortKey) {
    if (k === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(k)
      setSortDir('asc')
    }
  }

  // Azione di gruppo: stato, ruolo o eliminazione dei selezionati; riporta quanti non sono stati modificati (permessi).
  async function bulk(body: Record<string, unknown>) {
    const ids = Array.from(selected)
    if (ids.length === 0) return
    setBulkBusy(true)
    const res = await fetch('/api/contacts/bulk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, ...body }) })
    const data = await res.json().catch(() => ({}))
    setBulkBusy(false)
    setSelected(new Set())
    if (!res.ok) setError(data.error || 'Errore')
    else if (data.failed > 0) alert(`${data.failed} contatti su ${ids.length} non sono stati modificati (permessi insufficienti o errore).`)
    load()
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
        <Link href={`/contacts/${c.id}`} className="font-medium text-slate-800 hover:text-brand-600 hover:underline text-left">
          {c.lastName} {c.firstName}
        </Link>
      ),
      exportValue: (c) => `${c.firstName} ${c.lastName}`
    },
    {
      id: 'status',
      label: 'Stato',
      sortKey: 'status',
      render: (c) => (
        <span className={c.status === 'inattivo' ? 'px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700' : 'px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700'}>
          {c.status === 'inattivo' ? 'Inattivo' : 'Attivo'}
        </span>
      ),
      exportValue: (c) => (c.status === 'inattivo' ? 'Inattivo' : 'Attivo')
    },
    {
      id: 'primary',
      label: 'Principale',
      sortKey: 'primary',
      defaultHidden: true,
      render: (c) => (c.isPrimary ? <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-brand-50 text-brand-700">Principale</span> : <span className="text-slate-300">—</span>),
      exportValue: (c) => (c.isPrimary ? 'Sì' : 'No')
    },
    {
      id: 'client',
      label: 'Cliente',
      sortKey: 'client',
      render: (c) =>
        c.client ? (
          <Link href={`/clients/${c.client.id}`} className="text-slate-700 hover:text-brand-600 hover:underline">
            {c.client.name}
          </Link>
        ) : (
          <span className="text-slate-300">—</span>
        ),
      exportValue: (c) => c.client?.name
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
    { id: 'notes', label: 'Note', defaultHidden: true, render: (c) => <span className="text-xs text-slate-600 line-clamp-2">{c.notes ?? '—'}</span>, exportValue: (c) => c.notes },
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
          <SavedViews
            page="contacts"
            current={{ scope, search, client: clientFilter, role: roleFilter, status: statusFilter }}
            scopes={scopes}
            scope={scope}
            onScope={(v) => {
              setScopeSel(v)
              setPage(1)
            }}
            onApply={(d: any) => {
              if (isViewScope(d?.scope)) setScopeSel(d.scope)
              setSearch(d?.search || '')
              setClientFilter(d?.client || '')
              setRoleFilter(d?.role || '')
              setStatusFilter(d?.status || '')
              setPage(1)
            }}
          />
        }
        right={
          <>
            <button onClick={load} className={BTN}>
              <RefreshIcon /> Aggiorna
            </button>
            {canCreate && (
              <button onClick={() => setCreating(true)} title="Nuovo contatto" aria-label="Nuovo contatto" className={BTN_PRIMARY}>
                + Nuovo
              </button>
            )}
          </>
        }
      />
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-2 mb-4">
        <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className={filterSelectClass(clientFilter)}>
          <option value="">Tutti i clienti</option>
          <option value="__none">Senza cliente</option>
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
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={filterSelectClass(statusFilter)}>
          <option value="">Tutti gli stati</option>
          <option value="attivo">Attivo</option>
          <option value="inattivo">Inattivo</option>
        </select>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cerca per nome, email, telefono, codice fiscale..."
          className="border border-slate-200 rounded-lg px-3 h-9 text-sm flex-1 min-w-[180px]"
        />
        {(search || clientFilter || roleFilter || statusFilter) && (
          <button
            onClick={() => {
              setSearch('')
              setClientFilter('')
              setRoleFilter('')
              setStatusFilter('')
            }}
            className="px-3 h-9 rounded-lg text-sm text-slate-500 hover:bg-slate-100"
          >
            <CloseIcon /> Azzera filtri
          </button>
        )}
      </div>
      {error && <p className="text-sm text-red-600 mb-2">{error}</p>}

      {selected.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-sm">
          <span className="font-medium text-brand-700">{selected.size} selezionati</span>
          <select disabled={bulkBusy} value="" onChange={(e) => e.target.value && bulk({ status: e.target.value })} className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white" aria-label="Cambia stato">
            <option value="">Cambia stato…</option>
            <option value="attivo">Attivo</option>
            <option value="inattivo">Inattivo</option>
          </select>
          <select disabled={bulkBusy} value="" onChange={(e) => e.target.value && bulk({ roleId: e.target.value === '__none' ? null : e.target.value })} className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white" aria-label="Cambia ruolo">
            <option value="">Cambia ruolo…</option>
            <option value="__none">— Nessun ruolo —</option>
            {roleOptions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <button
            disabled={bulkBusy}
            onClick={() => {
              if (confirm(`Eliminare ${selected.size} contatti? I task e sub-task collegati restano, senza contatto.`)) bulk({ delete: true })
            }}
            className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 bg-white hover:bg-red-50"
          >
            Elimina
          </button>
          <button onClick={() => setSelected(new Set())} className="ml-auto text-xs text-slate-500 hover:text-brand-600">
            Deseleziona
          </button>
        </div>
      )}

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
        selected={selected}
        onSelectedChange={setSelected}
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
