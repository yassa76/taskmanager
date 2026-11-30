'use client'

import { formatDate } from '@/lib/formatDate'
import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import { STATUS_COLORS, STATUS_LABELS } from '@/lib/taskStatus'
import { getInitials } from '@/lib/initials'
import type { SubtaskDetailDTO, TeamMemberDTO } from '@/types'
import Breadcrumbs from './Breadcrumbs'
import ActivityLogPanel from './ActivityLogPanel'
import CommentsPanel from './CommentsPanel'
import Combobox from './Combobox'
import { EditIcon, DeleteIcon, ArrowLeftIcon, ArrowRightIcon, RepeatIcon, IconSelectWrap, UserIcon, CalendarIcon, PlayIcon, CheckIcon, SubArrowIcon, WarningIcon } from './icons'
import ReadOnlyGuard from './ReadOnlyGuard'
import RecurrenceFields from './RecurrenceFields'
import ContactSelect from './ContactSelect'
import StatusPath from './StatusPath'
import { RECURRENCE_HELP, recurrenceLabel } from '@/lib/recurrenceShared'

export default function SubtaskDetailView({ subtaskId }: { subtaskId: string }) {
  const router = useRouter()
  const [subtask, setSubtask] = useState<SubtaskDetailDTO | null>(null)
  const [team, setTeam] = useState<TeamMemberDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [contactId, setContactId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [showEditForm, setShowEditForm] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState('da_avviare')
  const [ownerId, setOwnerId] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [closedAt, setClosedAt] = useState('')
  const [recurrence, setRecurrence] = useState('')
  const [recurrenceEnd, setRecurrenceEnd] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [subtaskRes, teamRes] = await Promise.all([
        fetch(`/api/subtasks/${subtaskId}`),
        fetch('/api/team')
      ])
      if (!subtaskRes.ok) {
        const body = await subtaskRes.json().catch(() => ({}))
        setError(body.error || `Errore nel caricare il sub-task (status ${subtaskRes.status})`)
        return
      }
      const data: SubtaskDetailDTO = await subtaskRes.json()
      setSubtask(data)
      setTitle(data.title)
      setDescription(data.description || '')
      setStatus(data.status)
      setOwnerId(data.owner.id)
      setStartDate(data.startDate.slice(0, 10))
      setEndDate(data.endDate ? data.endDate.slice(0, 10) : '')
      setClosedAt(data.closedAt ? data.closedAt.slice(0, 10) : '')
      setRecurrence(data.recurrence || '')
      setRecurrenceEnd(data.recurrenceEndDate ? data.recurrenceEndDate.slice(0, 10) : '')
      setTeam(teamRes.ok ? await teamRes.json() : [])
    } catch (e: any) {
      setError(`Errore imprevisto: ${e?.message || e}`)
    } finally {
      setLoading(false)
    }
  }, [subtaskId])

  useEffect(() => {
    load()
  }, [load])

  const owners = team
    .filter((t) => t.status !== 'inactive' && t.matchedUser)
    .map((t) => ({ id: t.matchedUser!.id, name: t.matchedUser!.name || t.email, email: t.email }))
    .sort((a, b) => a.name.localeCompare(b.name))

  function openEdit() {
    if (!subtask) return
    setTitle(subtask.title)
    setDescription(subtask.description || '')
    setStatus(subtask.status)
    setOwnerId(subtask.owner.id)
    setStartDate(subtask.startDate.slice(0, 10))
    setEndDate(subtask.endDate ? subtask.endDate.slice(0, 10) : '')
    setClosedAt(subtask.closedAt ? subtask.closedAt.slice(0, 10) : '')
    setContactId(subtask.contactId || '')
    setShowEditForm(true)
  }

  async function save() {
    setSaving(true)
    await fetch(`/api/subtasks/${subtaskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        description: description.trim() || null,
        status,
        ownerId,
        startDate: startDate || null,
        endDate: endDate || null,
        closedAt: closedAt || null,
        contactId: contactId || null,
        recurrence: recurrence || '',
        recurrenceEndDate: recurrence && recurrenceEnd ? recurrenceEnd : null
      })
    })
    setSaving(false)
    setShowEditForm(false)
    load()
  }

  // "Chiudi oggi" imposta SOLO la data di chiusura effettiva (closedAt) e lo
  // stato: non tocca la data di scadenza (endDate), che resta il termine
  // originariamente previsto.
  async function closeNow() {
    const today = new Date().toISOString().slice(0, 10)
    setSaving(true)
    await fetch(`/api/subtasks/${subtaskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'completato', closedAt: today })
    })
    setSaving(false)
    load()
  }

  // Scorciatoia rapida: passa da "Da avviare" a "In corso" senza aprire il modale.
  async function startNow() {
    setSaving(true)
    await fetch(`/api/subtasks/${subtaskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'in_corso' })
    })
    setSaving(false)
    load()
  }

  async function patchSubtask(body: Record<string, unknown>) {
    setSaving(true)
    const res = await fetch(`/api/subtasks/${subtaskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    if (!res.ok) {
      const b = await res.json().catch(() => ({}))
      alert(b.error || `Errore nel salvataggio (status ${res.status})`)
    }
    setSaving(false)
    load()
  }

  function changeStatus(st: string) {
    if (st === 'completato') return closeNow()
    return patchSubtask({ status: st })
  }

  async function deleteSubtask() {
    if (!subtask) return
    if (!confirm(`Eliminare il sub-task "${subtask.title}"?`)) return
    await fetch(`/api/subtasks/${subtaskId}`, { method: 'DELETE' })
    router.push(`/tasks/${subtask.taskId}`)
  }

  if (loading) return <p className="text-slate-400">Caricamento...</p>
  if (error) return <p className="text-red-500">{error}</p>
  if (!subtask) return <p className="text-slate-400">Sub-task non trovato.</p>

  const isOverdue =
    subtask.endDate && new Date(subtask.endDate) < new Date() && subtask.status !== 'completato' && subtask.status !== 'annullato'

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: 'Task', href: '/tasks' },
          ...(subtask.task.clientId
            ? [{ label: subtask.task.clientName || 'Cliente', href: `/clients/${subtask.task.clientId}` }]
            : []),
          { label: subtask.task.title, href: `/tasks/${subtask.taskId}` },
          { label: subtask.title }
        ]}
      />

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-6 xl:items-start">
        <div className="min-w-0">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-slate-800">{subtask.title}</h1>
              <span className={clsx('px-2 py-1 rounded-full text-xs font-medium', STATUS_COLORS[subtask.status])}>
                {STATUS_LABELS[subtask.status]}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Creato
              {subtask.createdBy ? (
                <>
                  {' da '}
                  <Link
                    href={`/owners/${subtask.createdBy.id}`}
                    className="font-medium text-slate-500 hover:text-brand-600 hover:underline"
                    title={subtask.createdBy.name || subtask.createdBy.email}
                  >
                    {getInitials(subtask.createdBy.name)}
                  </Link>
                </>
              ) : (
                ''
              )}{' '}
              il {formatDate(subtask.createdAt)}
            </p>
            {subtask.recurrence && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 font-medium cursor-help"
                  title={RECURRENCE_HELP}
                >
                  <RepeatIcon className="w-3.5 h-3.5" /> Ricorrente · {recurrenceLabel(subtask.recurrence)}
                  {subtask.recurrenceEndDate ? ` fino al ${formatDate(subtask.recurrenceEndDate)}` : ''}
                </span>
                {subtask.recurrenceSourceId && (
                  <Link href={`/subtasks/${subtask.recurrenceSourceId}`} className="text-brand-600 hover:underline">
                    <ArrowLeftIcon /> Sub-task precedente
                  </Link>
                )}
                {subtask.recurrenceNextId ? (
                  <Link href={`/subtasks/${subtask.recurrenceNextId}`} className="text-brand-600 hover:underline">
                    Sub-task successivo <ArrowRightIcon />
                  </Link>
                ) : (
                  <span className="text-slate-400">
                    {subtask.status === 'completato'
                      ? 'Serie conclusa: non ci sono altri sub-task da creare'
                      : 'Il successivo verrà creato quando questo sarà completato'}
                  </span>
                )}
              </div>
            )}
            {!subtask.recurrence && subtask.recurrenceSourceId && (
              <p className="mt-2 text-xs">
                <Link href={`/subtasks/${subtask.recurrenceSourceId}`} className="text-brand-600 hover:underline">
                  <ArrowLeftIcon /> Sub-task precedente
                </Link>
              </p>
            )}
          </div>
          <ReadOnlyGuard className="flex gap-2 shrink-0">
            {subtask.status === 'da_avviare' && (
              <button
                onClick={startNow}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-sm font-medium hover:bg-amber-600"
              >
                <PlayIcon /> Avvia
              </button>
            )}
            <button
              onClick={openEdit}
              className="inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100"
              title="Modifica"
            >
              <EditIcon />
            </button>
            <button
              onClick={deleteSubtask}
              className="inline-flex items-center px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
              title="Elimina"
            >
              <DeleteIcon />
            </button>
          </ReadOnlyGuard>
        </div>

        <div className="mb-4">
          <ReadOnlyGuard className="block">
            <StatusPath status={subtask.status} onChange={changeStatus} restoreTo="da_avviare" />
          </ReadOnlyGuard>
        </div>

        <div className="mb-4">
          <p className="text-xs text-slate-400 uppercase">Descrizione</p>
          <p className="text-slate-700 text-sm mt-0.5">{subtask.description || '—'}</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-sm">
          <div>
            <p className="text-xs text-slate-400 uppercase">Contatto</p>
            {subtask.contactId ? (
              <Link href={`/contacts?open=${subtask.contactId}`} className="text-brand-600 font-medium hover:underline">
                {subtask.contactName}
              </Link>
            ) : (
              <p className="text-slate-700">—</p>
            )}
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase">Owner</p>
            <div className="flex items-center gap-2">
              <Link href={`/owners/${subtask.owner.id}`} className="text-brand-600 hover:underline truncate">
                {subtask.owner.name || subtask.owner.email}
              </Link>
              <ReadOnlyGuard className="inline-flex">
<IconSelectWrap title="Cambia owner" icon={<UserIcon />}>
<select
                  value={subtask.owner.id}
                  onChange={(e) => patchSubtask({ ownerId: e.target.value })}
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
            <p className="text-xs text-slate-400 uppercase">Data inizio</p>
            <p className="text-slate-700">{formatDate(subtask.startDate)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase">Data di scadenza</p>
            <div className="flex items-center gap-2">
              <p className={clsx(isOverdue ? 'text-red-600 font-semibold' : 'text-slate-700')}>
              {subtask.endDate ? formatDate(subtask.endDate) : '—'}
            </p>
              <ReadOnlyGuard className="inline-flex">
<IconSelectWrap title="Cambia scadenza" icon={<CalendarIcon />}>
<input
                  type="date"
                  onClick={(e) => (e.currentTarget as HTMLInputElement).showPicker?.()}
                  value={subtask.endDate ? subtask.endDate.slice(0, 10) : ''}
                  onChange={(e) => e.target.value && patchSubtask({ endDate: e.target.value })}
                  className=""
                  title="Cambia scadenza"
                  aria-label="Cambia scadenza"
                />
</IconSelectWrap>
</ReadOnlyGuard>
            </div>
          </div>
          <div>
            <p className="text-xs text-slate-400 uppercase">Data di chiusura</p>
            <p className="text-slate-700">{subtask.closedAt ? formatDate(subtask.closedAt) : '—'}</p>
          </div>
        </div>

        {subtask.status !== 'completato' && subtask.status !== 'annullato' && (
          <ReadOnlyGuard className="mt-6 pt-4 border-t border-slate-100 block w-full">
            <button onClick={closeNow} className="text-sm text-emerald-700 font-medium hover:underline">
              <CheckIcon /> Chiudi oggi
            </button>
          </ReadOnlyGuard>
        )}
      </div>

        </div>
        <aside className="min-w-0 [&>*:first-child]:mt-0">
          <CommentsPanel entityType="subtask" entityId={subtaskId} />
          <ActivityLogPanel entityType="subtask" entityId={subtaskId} />
        </aside>
      </div>

      {showEditForm && (
        <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-800 mb-4">Modifica sub-task</h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500">Nome</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Dettagli / note</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  placeholder="Aggiungi dettagli, note, contesto..."
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-500">Owner</label>
                  <Combobox
                    value={ownerId}
                    onChange={setOwnerId}
                    options={owners.map((o) => ({ id: o.id, label: o.name }))}
                    placeholder="Cerca owner..."
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500">Stato</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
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
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500">Data di scadenza *</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className={clsx(
                      'w-full border rounded-lg px-3 py-2 mt-1',
                      endDate && new Date(endDate) < new Date() && status !== 'completato' && status !== 'annullato'
                        ? 'border-red-300 text-red-600 font-semibold'
                        : 'border-slate-200'
                    )}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500">Data di chiusura</label>
                  <input
                    type="date"
                    value={closedAt}
                    onChange={(e) => setClosedAt(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
                  />
                </div>
              </div>
              {subtask.task.clientId && (
                <div>
                  <label className="text-xs font-medium text-slate-500">Contatto (opzionale)</label>
                  <ContactSelect clientId={subtask.task.clientId} value={contactId} onChange={setContactId} className="mt-1" />
                </div>
              )}
              <RecurrenceFields
                recurrence={recurrence}
                recurrenceEnd={recurrenceEnd}
                onChange={(r, e) => {
                  setRecurrence(r)
                  setRecurrenceEnd(e)
                }}
              />
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setShowEditForm(false)}
                className="px-4 py-2 rounded-lg text-slate-600 text-sm font-medium hover:bg-slate-100"
              >
                Annulla
              </button>
              <button
                onClick={save}
                disabled={saving || !title.trim() || !endDate}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
              >
                {saving ? 'Salvataggio...' : 'Salva modifiche'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
