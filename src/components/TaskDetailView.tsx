'use client'

import ContactSelect from './ContactSelect'
import { formatNumber } from '@/lib/formatNumber'
import { CheckboxIcon, ArrowLeftIcon, ArrowRightIcon, RefreshIcon, EditIcon, DeleteIcon, IconSelectWrap, UserIcon, CalendarIcon, RepeatIcon, PlayIcon, CheckIcon, SubArrowIcon, WarningIcon } from './icons'
import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import { STATUS_COLORS, STATUS_LABELS } from '@/lib/taskStatus'
import { getInitials } from '@/lib/initials'
import type { TaskDTO, TeamMemberDTO, ClientDTO, SubtaskDTO } from '@/types'
import TaskFormModal from './TaskFormModal'
import Combobox from './Combobox'
import CloseParentModal from './CloseParentModal'
import Breadcrumbs from './Breadcrumbs'
import DataTable, { type Column } from './DataTable'
import ActivityLogPanel from './ActivityLogPanel'
import CommentsPanel from './CommentsPanel'
import ReadOnlyGuard from './ReadOnlyGuard'
import RecurrenceFields from './RecurrenceFields'
import RecurrenceBadge from './RecurrenceBadge'
import StatusPath from './StatusPath'
import { formatDate } from '@/lib/formatDate'

export default function TaskDetailView({ taskId }: { taskId: string }) {
  const router = useRouter()
  const [task, setTask] = useState<TaskDTO | null>(null)
  const [team, setTeam] = useState<TeamMemberDTO[]>([])
  const [clients, setClients] = useState<ClientDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showEditForm, setShowEditForm] = useState(false)
  const [pendingClose, setPendingClose] = useState(false)

  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [newSubtaskOwnerId, setNewSubtaskOwnerId] = useState('')
  const [newSubtaskEndDate, setNewSubtaskEndDate] = useState('')
  const [savingSubtask, setSavingSubtask] = useState(false)

  const [editingSubtask, setEditingSubtask] = useState<SubtaskDTO | null>(null)
  const [subTitle, setSubTitle] = useState('')
  const [subDescription, setSubDescription] = useState('')
  const [subOwnerId, setSubOwnerId] = useState('')
  const [subStatus, setSubStatus] = useState('da_avviare')
  const [subStartDate, setSubStartDate] = useState('')
  const [subEndDate, setSubEndDate] = useState('')
  const [subClosedAt, setSubClosedAt] = useState('')
  const [subRecurrence, setSubRecurrence] = useState('')
  const [subContactId, setSubContactId] = useState('')
  const [newSubContactId, setNewSubContactId] = useState('')
  const [subRecurrenceEnd, setSubRecurrenceEnd] = useState('')
  const [newSubRecurrence, setNewSubRecurrence] = useState('')
  const [newSubRecurrenceEnd, setNewSubRecurrenceEnd] = useState('')
  const [savingSubtaskEdit, setSavingSubtaskEdit] = useState(false)
  const [subStatusFilter, setSubStatusFilter] = useState('')
  const [subOverdueOnly, setSubOverdueOnly] = useState(false)
  const [subSearch, setSubSearch] = useState('')
  const [subIncludeClosed, setSubIncludeClosed] = useState(false)
  const [subPage, setSubPage] = useState(1)
  const SUB_PAGE_SIZE = 10

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [taskRes, teamRes, clientsRes] = await Promise.all([
        fetch(`/api/tasks/${taskId}`),
        fetch('/api/team'),
        fetch('/api/clients')
      ])
      if (!taskRes.ok) {
        const body = await taskRes.json().catch(() => ({}))
        setError(body.error || `Errore nel caricare il task (status ${taskRes.status})`)
        return
      }
      const data = await taskRes.json()
      setTask(data)
      setNewSubtaskOwnerId((prev) => prev || data.owner?.id || '')
      setTeam(teamRes.ok ? await teamRes.json() : [])
      setClients(clientsRes.ok ? await clientsRes.json() : [])
    } catch (e: any) {
      setError(`Errore imprevisto: ${e?.message || e}`)
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    setSubPage(1)
  }, [subStatusFilter, subOverdueOnly, subSearch, subIncludeClosed])

  const owners = team
    .filter((t) => t.status !== 'inactive' && t.matchedUser)
    .map((t) => ({ id: t.matchedUser!.id, name: t.matchedUser!.name || t.email, email: t.email }))
    .sort((a, b) => a.name.localeCompare(b.name))

  function openEditSubtask(s: SubtaskDTO) {
    setEditingSubtask(s)
    setSubTitle(s.title)
    setSubDescription(s.description || '')
    setSubOwnerId(s.owner.id)
    setSubStatus(s.status)
    setSubStartDate(s.startDate.slice(0, 10))
    setSubEndDate(s.endDate ? s.endDate.slice(0, 10) : '')
    setSubClosedAt(s.closedAt ? s.closedAt.slice(0, 10) : '')
    setSubRecurrence(s.recurrence || '')
    setSubContactId(s.contactId || '')
    setSubRecurrenceEnd(s.recurrenceEndDate ? s.recurrenceEndDate.slice(0, 10) : '')
  }

  async function saveSubtaskEdit() {
    if (!editingSubtask) return
    setSavingSubtaskEdit(true)
    const res = await fetch(`/api/subtasks/${editingSubtask.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: subTitle.trim(),
        description: subDescription.trim() || null,
        ownerId: subOwnerId,
        status: subStatus,
        startDate: subStartDate || null,
        endDate: subEndDate || null,
        closedAt: subClosedAt || null,
        contactId: subContactId || null,
        recurrence: subRecurrence || '',
        recurrenceEndDate: subRecurrence && subRecurrenceEnd ? subRecurrenceEnd : null
      })
    })
    const data = await res.json().catch(() => ({}))
    setSavingSubtaskEdit(false)
    setEditingSubtask(null)
    await load()
    if (data.pendingClosure) setPendingClose(true)
  }

  async function deleteSubtask(subtaskId: string) {
    if (!confirm('Eliminare questo sub-task?')) return
    await fetch(`/api/subtasks/${subtaskId}`, { method: 'DELETE' })
    load()
  }

  async function addSubtask() {
    if (!newSubtaskTitle.trim() || !newSubtaskEndDate || !task) return
    setSavingSubtask(true)
    await fetch(`/api/tasks/${task.id}/subtasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newSubtaskTitle.trim(),
        ownerId: newSubtaskOwnerId,
        endDate: newSubtaskEndDate,
        contactId: newSubContactId || null,
        recurrence: newSubRecurrence || '',
        recurrenceEndDate: newSubRecurrence && newSubRecurrenceEnd ? newSubRecurrenceEnd : null
      })
    })
    setNewSubtaskTitle('')
    setNewSubtaskEndDate('')
    setNewSubRecurrence('')
    setNewSubContactId('')
    setNewSubRecurrenceEnd('')
    setSavingSubtask(false)
    load()
  }

  async function deleteTask() {
    if (!task) return
    if (!confirm(`Eliminare il task "${task.title}"?`)) return
    const res = await fetch(`/api/tasks/${task.id}`, { method: 'DELETE' })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      alert(body.error || `Errore nell'eliminazione (status ${res.status})`)
      return
    }
    router.push('/tasks')
  }

  async function confirmCloseParent(confirmValue: boolean) {
    if (!task) return
    await fetch(`/api/tasks/${task.id}/close`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: confirmValue })
    })
    setPendingClose(false)
    load()
  }

  async function patchTask(body: Record<string, unknown>) {
    if (!task) return
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      alert(b.error || `Errore nel salvataggio (status ${res.status})`)
    }
    load()
  }

  async function startTask() {
    if (!task) return
    await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'in_corso' })
    })
    load()
  }

  if (loading) return <p className="text-slate-400">Caricamento...</p>
  if (error) return <p className="text-red-500">{error}</p>
  if (!task) return <p className="text-slate-400">Task non trovato.</p>

  const visibleSubtasks = task.subtasks
    .filter((s) =>
      subStatusFilter
        ? s.status === subStatusFilter
        : subIncludeClosed || (s.status !== 'completato' && s.status !== 'annullato')
    )
    .filter(
      (s) => !subOverdueOnly || (s.endDate && new Date(s.endDate) < new Date() && s.status !== 'completato' && s.status !== 'annullato')
    )
    .filter((s) => !subSearch || s.title.toLowerCase().includes(subSearch.toLowerCase()))

  const subTotalPages = Math.max(1, Math.ceil(visibleSubtasks.length / SUB_PAGE_SIZE))
  const pagedSubtasks = visibleSubtasks.slice((subPage - 1) * SUB_PAGE_SIZE, subPage * SUB_PAGE_SIZE)

  const subColumns: Column<(typeof task.subtasks)[number]>[] = [
    {
      id: 'title',
      exportValue: (r) => r.title,
      label: 'Nome',
      primary: true,
      tdClassName: 'max-w-xs',
      render: (s) => (
        <div className="flex items-center gap-2 min-w-0">
          <Link href={`/subtasks/${s.id}`} className="block truncate text-brand-600 font-medium hover:underline" title={s.title}>
            {s.title}
          </Link>
          <RecurrenceBadge recurrence={s.recurrence} />
        </div>
      )
    },
    {
      id: 'owner',
      exportValue: (r) => r.owner.name || r.owner.email,
      label: 'Owner',
      render: (s) => (
        <Link href={`/owners/${s.owner.id}`} className="text-brand-600 hover:underline">
          {s.owner.name || s.owner.email}
        </Link>
      )
    },
    { id: 'startDate',
      exportValue: (r) => r.startDate ? formatDate(r.startDate) : '', label: 'Data inizio', render: (s) => (s.startDate ? formatDate(s.startDate) : '—') },
    {
      id: 'endDate',
      exportValue: (r) => r.endDate ? formatDate(r.endDate) : '',
      label: 'Data scadenza',
      render: (s) => {
        const overdue = s.endDate && new Date(s.endDate) < new Date() && s.status !== 'completato' && s.status !== 'annullato'
        return <span className={clsx(overdue ? 'text-red-600 font-semibold' : 'text-slate-700')}>{s.endDate ? formatDate(s.endDate) : '—'}</span>
      }
    },
    {
      id: 'status',
      exportValue: (r) => STATUS_LABELS[r.status],
      label: 'Stato',
      render: (s) => (
        <span className={clsx('px-2 py-1 rounded-full text-xs font-medium', STATUS_COLORS[s.status])}>{STATUS_LABELS[s.status]}</span>
      )
    },
    {
      id: 'actions',
      label: 'Azioni',
      fixed: true,
      align: 'right',
      tdClassName: 'whitespace-nowrap',
      render: (s) => (
        <ReadOnlyGuard className="inline-flex">
          <button onClick={() => openEditSubtask(s)} className="inline-flex text-slate-400 hover:text-brand-600 mr-3 align-middle" title="Modifica">
            <EditIcon />
          </button>
          <button onClick={() => deleteSubtask(s.id)} className="inline-flex text-slate-400 hover:text-red-600 align-middle" title="Elimina">
            <DeleteIcon />
          </button>
        </ReadOnlyGuard>
      )
    }
  ]

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: 'Task', href: '/tasks' },
          ...(task.clientId ? [{ label: task.clientName || 'Cliente', href: `/clients/${task.clientId}` }] : []),
          { label: task.title }
        ]}
      />

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-6 xl:items-start">
        <div className="min-w-0">
      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-slate-800">{task.title}</h1>
              <span className={clsx('px-2 py-1 rounded-full text-xs font-medium', STATUS_COLORS[task.status])}>
                {STATUS_LABELS[task.status]}
              </span>
              {task.statusOverride && (
                <span
                  className="text-xs text-slate-400"
                  title="Lo stato è stato impostato manualmente, non deriva più dai sotto-task"
                >
                  (manuale)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Creato
              {task.createdBy ? (
                <>
                  {' da '}
                  <Link
                    href={`/owners/${task.createdBy.id}`}
                    className="font-medium text-slate-500 hover:text-brand-600 hover:underline"
                    title={task.createdBy.name || task.createdBy.email}
                  >
                    {getInitials(task.createdBy.name)}
                  </Link>
                </>
              ) : (
                ''
              )}{' '}
              il {formatDate(task.createdAt)}
            </p>
            {task.description && <p className="text-slate-500 text-sm mt-2">{task.description}</p>}
          </div>
          <div className="flex gap-2 shrink-0">
            {task.status === 'da_avviare' && (
              <ReadOnlyGuard className="inline-flex">
                <button
                  onClick={startTask}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-sm font-medium hover:bg-amber-600"
                >
                  <PlayIcon /> Avvia
                </button>
              </ReadOnlyGuard>
            )}
            <button
              onClick={load}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              <RefreshIcon /> Aggiorna
            </button>
            <ReadOnlyGuard className="flex gap-2">
              <button
                onClick={() => setShowEditForm(true)}
                className="inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100"
                title="Modifica"
              >
                <EditIcon />
              </button>
              <button
                onClick={deleteTask}
                className="inline-flex items-center px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                title="Elimina"
              >
                <DeleteIcon />
              </button>
            </ReadOnlyGuard>
          </div>
        </div>

        <div className="mt-4">
          <ReadOnlyGuard className="block">
            <StatusPath status={task.status} onChange={(st) => patchTask({ status: st })} />
          </ReadOnlyGuard>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4 pt-4 border-t border-slate-100 text-sm">
          <div>
            <p className="text-xs text-slate-400 uppercase">Cliente</p>
            {task.clientId ? (
              <Link href={`/clients/${task.clientId}`} className="text-brand-600 font-medium hover:underline">
                {task.clientName}
              </Link>
            ) : (
              <p className="text-slate-700">—</p>
            )}
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase">Contatto</p>
            {task.contactId ? (
              <Link href={`/contacts/${task.contactId}`} className="text-brand-600 font-medium hover:underline">
                {task.contactName}
              </Link>
            ) : (
              <p className="text-slate-700">—</p>
            )}
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase">Owner</p>
            <div className="flex items-center gap-2">
              <Link href={`/owners/${task.owner.id}`} className="text-brand-600 hover:underline truncate">
                {task.owner.name || task.owner.email}
              </Link>
              <ReadOnlyGuard className="inline-flex">
<IconSelectWrap title="Cambia owner" icon={<UserIcon />}>
<select
                  value={task.owner.id}
                  onChange={(e) => patchTask({ ownerId: e.target.value })}
                  className=""
                  title="Cambia owner"
                  aria-label="Cambia owner"
                >
                  {owners.map((o) => (
                    <option key={o.id} value={o.id} className="text-slate-800">
                      {o.name}
                    </option>
                  ))}
                </select>
</IconSelectWrap>
</ReadOnlyGuard>
            </div>
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase">Data avvio</p>
            <p className="text-slate-700">{task.startDate ? formatDate(task.startDate) : '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase">Data di scadenza</p>
            <div className="flex items-center gap-2">
            <p
                className={clsx(
                  task.endDate && new Date(task.endDate) < new Date() && task.status !== 'completato' && task.status !== 'annullato'
                    ? 'text-red-600 font-semibold'
                    : 'text-slate-700'
                )}
              >
                {task.endDate ? formatDate(task.endDate) : '—'}
              </p>
              <ReadOnlyGuard className="inline-flex">
<IconSelectWrap title="Cambia scadenza" icon={<CalendarIcon />}>
<input
                  type="date"
                  onClick={(e) => (e.currentTarget as HTMLInputElement).showPicker?.()}
                  value={task.endDate ? task.endDate.slice(0, 10) : ''}
                  onChange={(e) => patchTask({ endDate: e.target.value || null })}
                  className=""
                  title="Cambia scadenza"
                  aria-label="Cambia scadenza"
                />
</IconSelectWrap>
</ReadOnlyGuard>
            </div>
          </div>
        </div>

        <div className="mt-4">
          <div className="w-full bg-slate-100 rounded-full h-2">
            <div className="bg-brand-500 h-2 rounded-full" style={{ width: `${task.progress}%` }} />
          </div>
          <span className="text-xs text-slate-400">{task.progress}% completato</span>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm mb-4">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-slate-800">Sub-task <span className="text-slate-400 font-normal">({task.subtasks.length})</span></h2>
          <button
            onClick={load}
            className="text-xs text-slate-500 font-medium hover:text-brand-600"
          >
            <RefreshIcon /> Aggiorna
          </button>
        </div>

        <div className="p-3 border-b border-slate-100 flex flex-wrap gap-2 items-center">
          <select
            value={subStatusFilter}
            onChange={(e) => setSubStatusFilter(e.target.value)}
            className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm"
          >
            <option value="">Tutti gli stati</option>
            <option value="da_avviare">Da avviare</option>
            <option value="in_corso">In corso</option>
            <option value="completato">Completato</option>
            <option value="annullato">Annullato</option>
          </select>
          <button
            onClick={() => setSubOverdueOnly((v) => !v)}
            className={clsx(
              'px-3 py-1.5 rounded-lg text-sm font-medium border transition',
              subOverdueOnly
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'border-slate-200 text-slate-500 hover:bg-slate-50'
            )}
          >
            <WarningIcon /> In ritardo
          </button>
          <button
            onClick={() => setSubIncludeClosed((v) => !v)}
            className={clsx(
              'px-3 py-1.5 rounded-lg text-sm font-medium border transition',
              subIncludeClosed
                ? 'bg-slate-100 border-slate-300 text-slate-700'
                : 'border-slate-200 text-slate-500 hover:bg-slate-50'
            )}
          >
            <CheckboxIcon checked={subIncludeClosed} /> Mostra completati/annullati
          </button>
          <input
            value={subSearch}
            onChange={(e) => setSubSearch(e.target.value)}
            placeholder="Cerca per titolo..."
            className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm flex-1 min-w-[160px]"
          />
        </div>

        <DataTable
          bare
          tableId="task-subtasks"
          exportRows={visibleSubtasks}
          exportName="subtask"
          columns={subColumns}
          rows={pagedSubtasks}
          rowKey={(s) => s.id}
          emptyText={task.subtasks.length === 0 ? 'Nessun sub-task ancora.' : 'Nessun sub-task trovato con questi filtri.'}
        />

        {visibleSubtasks.length > SUB_PAGE_SIZE && (
          <div className="flex items-center justify-between px-4 py-2 border-t border-slate-100 text-xs text-slate-500">
            <span>
              {formatNumber(visibleSubtasks.length)} sub-task — pagina {subPage} di {subTotalPages}
            </span>
            <div className="flex gap-1">
              <button
                onClick={() => setSubPage((p) => Math.max(1, p - 1))}
                disabled={subPage === 1}
                className="px-2 py-1 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-100"
              >
                <ArrowLeftIcon />
              </button>
              <button
                onClick={() => setSubPage((p) => Math.min(subTotalPages, p + 1))}
                disabled={subPage === subTotalPages}
                className="px-2 py-1 rounded border border-slate-200 disabled:opacity-40 hover:bg-slate-100"
              >
                <ArrowRightIcon />
              </button>
            </div>
          </div>
        )}

        </div>

      {/* Riquadro separato (senza overflow-hidden) cosi' il menu degli owner non viene tagliato */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm mb-4">
        <p className="px-4 pt-3 text-xs font-semibold text-slate-500 uppercase">Nuovo sub-task</p>
        <ReadOnlyGuard className="flex gap-2 p-4 flex-wrap w-full">
          <input
            value={newSubtaskTitle}
            onChange={(e) => setNewSubtaskTitle(e.target.value)}
            placeholder="Nuovo sub-task"
            className="flex-1 min-w-[160px] border border-slate-200 rounded-lg px-3 py-1.5 text-sm"
          />
          <Combobox
            value={newSubtaskOwnerId}
            onChange={setNewSubtaskOwnerId}
            options={owners.map((o) => ({ id: o.id, label: o.name }))}
            placeholder="Cerca owner..."
            className="w-40"
          />
          <input
            type="date"
            value={newSubtaskEndDate}
            onChange={(e) => setNewSubtaskEndDate(e.target.value)}
            title="Data di scadenza (obbligatoria)"
            className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm"
          />
          <button
            onClick={addSubtask}
            disabled={savingSubtask || !newSubtaskTitle.trim() || !newSubtaskEndDate}
            className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
          >
            + Aggiungi
          </button>
          {task && <ContactSelect clientId={task.clientId} value={newSubContactId} onChange={setNewSubContactId} className="w-48" />}
          <div className="w-full">
            <RecurrenceFields
              recurrence={newSubRecurrence}
              recurrenceEnd={newSubRecurrenceEnd}
              onChange={(r, e) => {
                setNewSubRecurrence(r)
                setNewSubRecurrenceEnd(e)
              }}
            />
          </div>
        </ReadOnlyGuard>
      </div>

        </div>
        <aside className="min-w-0 [&>*:first-child]:mt-0">
          <CommentsPanel entityType="task" entityId={task.id} />
          <ActivityLogPanel entityType="task" entityId={task.id} />
        </aside>
      </div>

      {showEditForm && (
        <TaskFormModal
          owners={owners}
          clients={clients}
          task={task}
          onClose={() => setShowEditForm(false)}
          onSaved={() => {
            setShowEditForm(false)
            load()
          }}
        />
      )}

      {editingSubtask && (
        <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-800 mb-4">Modifica sub-task</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500">Nome</label>
                <input
                  value={subTitle}
                  onChange={(e) => setSubTitle(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Dettagli / note</label>
                <textarea
                  value={subDescription}
                  onChange={(e) => setSubDescription(e.target.value)}
                  rows={3}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-500">Owner</label>
                  <Combobox
                    value={subOwnerId}
                    onChange={setSubOwnerId}
                    options={owners.map((o) => ({ id: o.id, label: o.name }))}
                    placeholder="Cerca owner..."
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500">Stato</label>
                  <select
                    value={subStatus}
                    onChange={(e) => setSubStatus(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                  >
                    <option value="da_avviare">Da avviare</option>
                    <option value="in_corso">In corso</option>
                    <option value="completato">Completato</option>
                    <option value="annullato">Annullato</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-500">Data inizio</label>
                  <input
                    type="date"
                    value={subStartDate}
                    onChange={(e) => setSubStartDate(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500">Data di scadenza *</label>
                  <input
                    type="date"
                    value={subEndDate}
                    onChange={(e) => setSubEndDate(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500">Data di chiusura</label>
                  <input
                    type="date"
                    value={subClosedAt}
                    onChange={(e) => setSubClosedAt(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                  />
                </div>
              </div>
              {task && (
                <div>
                  <label className="text-xs font-medium text-slate-500">Contatto (opzionale)</label>
                  <ContactSelect clientId={task.clientId} value={subContactId} onChange={setSubContactId} className="mt-1" />
                </div>
              )}
              <RecurrenceFields
                recurrence={subRecurrence}
                recurrenceEnd={subRecurrenceEnd}
                onChange={(r, e) => {
                  setSubRecurrence(r)
                  setSubRecurrenceEnd(e)
                }}
              />
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setEditingSubtask(null)}
                className="px-4 py-2 rounded-lg text-slate-600 text-sm font-medium hover:bg-slate-100"
              >
                Annulla
              </button>
              <button
                onClick={saveSubtaskEdit}
                disabled={savingSubtaskEdit || !subTitle.trim() || !subEndDate}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
              >
                {savingSubtaskEdit ? 'Salvataggio...' : 'Salva modifiche'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingClose && (
        <CloseParentModal
          task={task}
          onConfirm={(confirm) => confirmCloseParent(confirm)}
          onDismiss={() => setPendingClose(false)}
        />
      )}

    </div>
  )
}
