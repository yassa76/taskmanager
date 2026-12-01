'use client'

import ClientContacts from './ClientContacts'
import { useValueList } from '@/lib/useValueList'
import DateText from './DateText'
import { formatNumber } from '@/lib/formatNumber'
import { BTN_PRIMARY } from './PageBar'
import { CheckboxIcon, ArrowLeftIcon, ArrowRightIcon, RefreshIcon, WarningIcon, PinIcon, EditIcon, DeleteIcon } from './icons'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import type { ClientDTO, TaskDTO, TeamMemberDTO } from '@/types'
import { STATUS_COLORS, STATUS_LABELS, countActiveSubtasks } from '@/lib/taskStatus'
import { getInitials } from '@/lib/initials'
import Breadcrumbs from './Breadcrumbs'
import DataTable, { type Column } from './DataTable'
import ActivityLogPanel from './ActivityLogPanel'
import TaskFormModal from './TaskFormModal'
import Combobox from './Combobox'
import ClientLocationFields from './ClientLocationFields'
import { countryLabel } from '@/lib/geoShared'
import ReadOnlyGuard from './ReadOnlyGuard'
import SubtaskCount from './SubtaskCount'
import { formatDate } from '@/lib/formatDate'

interface OwnerLite {
  id: string
  name: string
  email: string
}

export default function ClientDetailView({ clientId }: { clientId: string }) {
  const { items: industryItems, labelOf: industryLabel } = useValueList('client_industry')
  const [client, setClient] = useState<ClientDTO | null>(null)
  const [tasks, setTasks] = useState<TaskDTO[]>([])
  const [allClients, setAllClients] = useState<ClientDTO[]>([])
  const [owners, setOwners] = useState<OwnerLite[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [showEditForm, setShowEditForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: '',
    description: '',
    industry: '',
    status: 'attivo',
    ownerId: '',
    address: '',
    country: '',
    province: '',
    city: ''
  })

  const [showTaskForm, setShowTaskForm] = useState(false)
  const [editingTask, setEditingTask] = useState<TaskDTO | null>(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [includeClosed, setIncludeClosed] = useState(false)
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 10

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const [clientRes, tasksRes, teamRes, clientsRes] = await Promise.all([
        fetch(`/api/clients/${clientId}`),
        fetch(`/api/tasks?clientId=${clientId}`),
        fetch('/api/team'),
        fetch('/api/clients')
      ])
      if (!clientRes.ok) {
        setError(`Errore nel caricare il cliente (status ${clientRes.status})`)
        return
      }
      const clientData: ClientDTO = await clientRes.json()
      setClient(clientData)
      setForm({
        name: clientData.name,
        description: clientData.description || '',
        industry: clientData.industry || '',
        status: clientData.status,
        ownerId: clientData.owner?.id || '',
        address: clientData.address || '',
        country: clientData.country || '',
        province: clientData.province || '',
        city: clientData.city || ''
      })
      setTasks(tasksRes.ok ? await tasksRes.json() : [])
      setAllClients(clientsRes.ok ? await clientsRes.json() : [])
      if (teamRes.ok) {
        const team: TeamMemberDTO[] = await teamRes.json()
        setOwners(
          team
            .filter((t) => t.status !== 'inactive' && t.matchedUser)
            .map((t) => ({ id: t.matchedUser!.id, name: t.matchedUser!.name || t.email, email: t.email }))
            .sort((a, b) => a.name.localeCompare(b.name))
        )
      }
    } catch (e: any) {
      setError(`Errore imprevisto: ${e?.message || e}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, overdueOnly, search, includeClosed])

  async function saveClient() {
    if (!form.name.trim()) return
    setSaving(true)
    await fetch(`/api/clients/${clientId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name.trim(),
        description: form.description.trim() || null,
        industry: form.industry || null,
        status: form.status,
        ownerId: form.ownerId || null,
        address: form.address.trim() || null,
        country: form.country || null,
        province: form.province || null,
        city: form.city || null
      })
    })
    setSaving(false)
    setShowEditForm(false)
    load()
  }

  async function deleteTask(t: TaskDTO) {
    if (!confirm(`Eliminare il task "${t.title}"?`)) return
    const res = await fetch(`/api/tasks/${t.id}`, { method: 'DELETE' })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      alert(body.error || `Errore nell'eliminazione (status ${res.status})`)
    }
    load()
  }

  if (loading) return <p className="text-slate-400">Caricamento...</p>
  if (error) return <p className="text-red-500">{error}</p>
  if (!client) return <p className="text-slate-400">Cliente non trovato.</p>

  const visibleTasks = tasks
    .filter((t) =>
      statusFilter ? t.status === statusFilter : includeClosed || (t.status !== 'completato' && t.status !== 'annullato')
    )
    .filter(
      (t) => !overdueOnly || (t.endDate && new Date(t.endDate) < new Date() && t.status !== 'completato' && t.status !== 'annullato')
    )
    .filter((t) => !search || t.title.toLowerCase().includes(search.toLowerCase()))

  const totalPages = Math.max(1, Math.ceil(visibleTasks.length / PAGE_SIZE))
  const pagedTasks = visibleTasks.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const taskColumns: Column<TaskDTO>[] = [
    {
      id: 'title',
      exportValue: (r) => r.title,
      label: 'Task',
      primary: true,
      tdClassName: 'max-w-xs',
      render: (t) => (
        <Link href={`/tasks/${t.id}`} className="block truncate text-brand-600 font-semibold hover:underline" title={t.title}>
          {t.title}
        </Link>
      )
    },
    {
      id: 'owner',
      exportValue: (r) => r.owner.name || r.owner.email,
      label: 'Owner',
      render: (t) => (
        <Link href={`/owners/${t.owner.id}`} className="text-brand-600 hover:underline">
          {t.owner.name || t.owner.email}
        </Link>
      )
    },
    {
      id: 'endDate',
      exportValue: (r) => r.endDate ? formatDate(r.endDate) : '',
      sortValue: (r) => r.endDate ?? null,
      label: 'Scadenza',
      render: (t) => <DateText value={t.endDate} overdue={!!(t.endDate && new Date(t.endDate) < new Date() && t.status !== 'completato' && t.status !== 'annullato')} />
    },
    {
      id: 'status',
      exportValue: (r) => STATUS_LABELS[r.status],
      label: 'Stato',
      render: (t) => (
        <span className={clsx('px-2 py-1 rounded-full text-xs font-medium', STATUS_COLORS[t.status])}>{STATUS_LABELS[t.status]}</span>
      )
    },
    {
      id: 'subtasks',
      exportValue: (r) => countActiveSubtasks(r.subtasks.map((x) => x.status)),
      label: 'Sub-task attivi',
      title: 'Sub-task ancora da fare (da avviare o in corso)',
      align: 'center',
      render: (t) => <SubtaskCount active={countActiveSubtasks(t.subtasks.map((s) => s.status))} total={t.subtasks.length} />
    },
    {
      id: 'actions',
      label: 'Azioni',
      fixed: true,
      align: 'right',
      tdClassName: 'whitespace-nowrap',
      render: (t) => (
        <ReadOnlyGuard className="inline-flex">
          <button
            onClick={() => {
              setEditingTask(t)
              setShowTaskForm(true)
            }}
            className="inline-flex text-slate-400 hover:text-brand-600 mr-3 align-middle"
            title="Modifica"
          >
            <EditIcon />
          </button>
          <button onClick={() => deleteTask(t)} className="inline-flex text-slate-400 hover:text-red-600 align-middle" title="Elimina">
            <DeleteIcon />
          </button>
        </ReadOnlyGuard>
      )
    }
  ]

  return (
    <div>
      <Breadcrumbs
        track
        items={[
          { label: 'Clienti', href: '/clients' },
          { label: client.name }
        ]}
      />

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-6 xl:items-start">
        <div className="min-w-0">
      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-xl font-bold text-slate-800">{client.name}</h1>
              {client.industry && (
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-brand-50 text-brand-700">
                  {industryLabel(client.industry)}
                </span>
              )}
              <span
                className={
                  client.status === 'inattivo'
                    ? 'px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700'
                    : 'px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700'
                }
              >
                {client.status === 'inattivo' ? 'Inattivo' : 'Attivo'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Creato
              {client.createdBy ? (
                <>
                  {' da '}
                  <Link
                    href={`/owners/${client.createdBy.id}`}
                    className="font-medium text-slate-500 hover:text-brand-600 hover:underline"
                    title={client.createdBy.name || client.createdBy.email}
                  >
                    {getInitials(client.createdBy.name)}
                  </Link>
                </>
              ) : (
                ''
              )}{' '}
              il <DateText value={client.createdAt} plain />
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={load}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              <RefreshIcon /> Aggiorna
            </button>
            <ReadOnlyGuard className="inline-flex">
              <button
                onClick={() => setShowEditForm(true)}
                className="inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100"
                title="Modifica"
              >
                <EditIcon />
              </button>
            </ReadOnlyGuard>
          </div>
        </div>
        {client.description && <p className="text-slate-500 text-sm mt-2">{client.description}</p>}
        {(client.address || client.city || client.country) && (
          <p className="text-sm text-slate-500 mt-2">
            <PinIcon className="w-4 h-4 text-brand-600 mr-1" />
            {[
              client.address,
              client.country === 'IT'
                ? [client.city, client.province ? `(${client.province})` : ''].filter(Boolean).join(' ')
                : [client.city, client.province].filter(Boolean).join(', '),
              countryLabel(client.country)
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
        )}
        <p className="text-xs text-slate-400 mt-2">
          Owner:{' '}
          {client.owner ? (
            <Link href={`/owners/${client.owner.id}`} className="text-brand-600 hover:underline">
              {client.owner.name || client.owner.email}
            </Link>
          ) : (
            '—'
          )}
        </p>
      </div>

      <ClientContacts clientId={client.id} />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm mb-4">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-semibold text-slate-800">Task associati <span className="text-slate-400 font-normal">({tasks.length})</span></h2>
          {client.status === 'inattivo' ? (
            <span className="text-xs text-slate-400" title="Riattiva il cliente per poter aggiungere nuovi task">
              Cliente inattivo: nuovi task non consentiti
            </span>
          ) : (
            <ReadOnlyGuard className="inline-flex">
              <button
                onClick={() => {
                  setEditingTask(null)
                  setShowTaskForm(true)
                }}
                title="Nuovo task" aria-label="Nuovo task"
            className={BTN_PRIMARY}
              >
                + Nuovo
              </button>
            </ReadOnlyGuard>
          )}
        </div>

        <div className="p-3 border-b border-slate-100 flex flex-wrap gap-2 items-center">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm"
          >
            <option value="">Tutti gli stati</option>
            <option value="da_avviare">Da avviare</option>
            <option value="in_corso">In corso</option>
            <option value="completato">Completato</option>
            <option value="annullato">Annullato</option>
          </select>
          <button
            onClick={() => setOverdueOnly((v) => !v)}
            className={clsx(
              'px-3 py-1.5 rounded-lg text-sm font-medium border transition',
              overdueOnly ? 'bg-red-50 border-red-200 text-red-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
            )}
          >
            <WarningIcon /> In ritardo
          </button>
          <button
            onClick={() => setIncludeClosed((v) => !v)}
            className={clsx(
              'px-3 py-1.5 rounded-lg text-sm font-medium border transition',
              includeClosed
                ? 'bg-slate-100 border-slate-300 text-slate-700'
                : 'border-slate-200 text-slate-500 hover:bg-slate-50'
            )}
          >
            <CheckboxIcon checked={includeClosed} /> Mostra completati/annullati
          </button>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca per titolo..."
            className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm flex-1 min-w-[160px]"
          />
        </div>

        <DataTable
          bare
          localSort
          tableId="client-tasks"
          exportRows={visibleTasks}
          exportName="task-cliente"
          columns={taskColumns}
          rows={pagedTasks}
          rowKey={(t) => t.id}
          emptyText={tasks.length === 0 ? 'Nessun task associato a questo cliente.' : 'Nessun task trovato con questi filtri.'}
        />

        {visibleTasks.length > PAGE_SIZE && (
          <div className="flex items-center justify-between px-4 py-2 border-t border-slate-100 text-xs text-slate-500">
            <span>
              {formatNumber(visibleTasks.length)} task — pagina {page} di {totalPages}
            </span>
            <div className="flex gap-1">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-2 py-1 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-100"
              >
                <ArrowLeftIcon />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-2 py-1 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-100"
              >
                <ArrowRightIcon />
              </button>
            </div>
          </div>
        )}
      </div>

        </div>
        <aside className="min-w-0 [&>*:first-child]:mt-0">
          <ActivityLogPanel entityType="client" entityId={client.id} />
        </aside>
      </div>

      {showEditForm && (
        <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-800 mb-4">Modifica cliente</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500">Nome *</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Descrizione</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  rows={2}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                />
              </div>
              <ClientLocationFields
                value={{ address: form.address, country: form.country, province: form.province, city: form.city }}
                onChange={(loc) => setForm((f) => ({ ...f, ...loc }))}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-500">Industry</label>
                  <select
                    value={form.industry}
                    onChange={(e) => setForm((f) => ({ ...f, industry: e.target.value }))}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                  >
                    <option value="">—</option>
                    {form.industry && !industryItems.some((i) => i.id === form.industry) && <option value={form.industry}>{industryLabel(form.industry)} (disattivata)</option>}
                    {industryItems.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500">Owner</label>
                  <Combobox
                    value={form.ownerId}
                    onChange={(id) => setForm((f) => ({ ...f, ownerId: id }))}
                    options={owners.map((o) => ({ id: o.id, label: o.name }))}
                    emptyLabel="—"
                    placeholder="Cerca owner..."
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500">Stato</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                  >
                    <option value="attivo">Attivo</option>
                    <option value="inattivo">Inattivo</option>
                  </select>
                  <p className="text-xs text-slate-400 mt-1">Se inattivo, non sarà selezionabile per nuovi task.</p>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setShowEditForm(false)}
                className="px-4 py-2 rounded-lg text-slate-600 text-sm font-medium hover:bg-slate-100"
              >
                Annulla
              </button>
              <button
                onClick={saveClient}
                disabled={saving || !form.name.trim()}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
              >
                {saving ? 'Salvataggio...' : 'Salva modifiche'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showTaskForm && (
        <TaskFormModal
          owners={owners}
          clients={allClients}
          task={editingTask || undefined}
          defaultClientId={client.id}
          onClose={() => {
            setShowTaskForm(false)
            setEditingTask(null)
          }}
          onSaved={() => {
            setShowTaskForm(false)
            setEditingTask(null)
            load()
          }}
        />
      )}

    </div>
  )
}
