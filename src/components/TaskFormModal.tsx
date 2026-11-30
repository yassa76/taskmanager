'use client'

import ContactSelect from './ContactSelect'
import { CloseIcon } from './icons'
import { RECURRENCE_HELP, RECURRENCE_OPTIONS, RECURRENCE_SHORT } from '@/lib/recurrenceShared'
import { useState } from 'react'
import type { ClientDTO, TaskDTO } from '@/types'
import Combobox from './Combobox'

interface OwnerLite {
  id: string
  name: string
  email: string
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

export default function TaskFormModal({
  owners,
  clients: initialClients,
  task,
  defaultClientId,
  onClose,
  onSaved
}: {
  owners: OwnerLite[]
  clients: ClientDTO[]
  task?: TaskDTO
  defaultClientId?: string
  onClose: () => void
  onSaved: () => void
}) {
  const isEditing = !!task
  const [clients, setClients] = useState<ClientDTO[]>(initialClients)
  const [title, setTitle] = useState(task?.title || '')
  const [description, setDescription] = useState(task?.description || '')
  const [startDate, setStartDate] = useState(task?.startDate ? task.startDate.slice(0, 10) : today())
  const [endDate, setEndDate] = useState(task?.endDate ? task.endDate.slice(0, 10) : '')
  const [ownerId, setOwnerId] = useState(task?.owner?.id || owners[0]?.id || '')
  const [clientId, setClientId] = useState(task?.clientId || defaultClientId || '')
  const [contactId, setContactId] = useState(task?.contactId || '')
  const [status, setStatus] = useState(task?.statusOverride || 'auto')
  const [subtasks, setSubtasks] = useState<
    { title: string; ownerId: string; endDate: string; recurrence: string; recurrenceEnd: string; contactId: string }[]
  >([])
  const [saving, setSaving] = useState(false)

  const [showNewClient, setShowNewClient] = useState(false)
  const [newClientName, setNewClientName] = useState('')
  const [savingClient, setSavingClient] = useState(false)

  const subtasksValid = subtasks.every((s) => s.title.trim().length === 0 || !!s.endDate)
  const isValid =
    title.trim().length > 0 &&
    description.trim().length > 0 &&
    !!startDate &&
    !!endDate &&
    !!ownerId &&
    subtasksValid

  async function createClient() {
    if (!newClientName.trim()) return
    setSavingClient(true)
    const res = await fetch('/api/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newClientName.trim() })
    })
    const created = await res.json()
    const newClient: ClientDTO = {
      id: created.id,
      name: created.name,
      description: created.description ?? null,
      industry: created.industry ?? null,
      status: created.status ?? 'attivo',
      address: created.address ?? null,
      country: created.country ?? null,
      province: created.province ?? null,
      city: created.city ?? null,
      owner: created.owner ?? null,
      projects: [],
      activeTasksCount: 0,
      createdBy: created.createdBy ?? null,
      createdAt: created.createdAt ?? new Date().toISOString()
    }
    setClients((prev) => [...prev, newClient])
    setClientId(created.id)
    setNewClientName('')
    setShowNewClient(false)
    setSavingClient(false)
  }

  function addSubtask() {
    setSubtasks((s) => [...s, { title: '', ownerId, endDate: '', recurrence: '', recurrenceEnd: '', contactId: '' }])
  }

  function updateSubtask(i: number, field: 'title' | 'ownerId' | 'endDate' | 'recurrence' | 'recurrenceEnd' | 'contactId', value: string) {
    setSubtasks((s) => s.map((st, idx) => (idx === i ? { ...st, [field]: value } : st)))
  }

  function removeSubtask(i: number) {
    setSubtasks((s) => s.filter((_, idx) => idx !== i))
  }

  async function submit() {
    if (!isValid) return
    setSaving(true)

    const payload = {
      title: title.trim(),
      description: description.trim(),
      startDate: startDate || null,
      endDate: endDate || null,
      ownerId,
      clientId: clientId || null,
      contactId: contactId || null,
      ...(isEditing ? { status } : {}),
      ...(isEditing
        ? {}
        : {
            subtasks: subtasks
              .filter((s) => s.title.trim().length > 0)
              .map((s) => ({
                title: s.title,
                ownerId: s.ownerId,
                endDate: s.endDate,
                contactId: s.contactId || null,
                recurrence: s.recurrence || null,
                recurrenceEndDate: s.recurrence && s.recurrenceEnd ? s.recurrenceEnd : null
              }))
          })
    }

    if (isEditing) {
      await fetch(`/api/tasks/${task!.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
    } else {
      await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
    }

    setSaving(false)
    onSaved()
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl">
        <h2 className="text-lg font-bold text-slate-800 mb-4">
          {isEditing ? 'Modifica task' : 'Nuovo task'}
        </h2>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-500">Nome task *</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Descrizione task *</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
              rows={3}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-500">Data avvio *</label>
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
                className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Owner *</label>
            <Combobox
              value={ownerId}
              onChange={setOwnerId}
              options={owners.map((o) => ({ id: o.id, label: o.name }))}
              placeholder="Cerca owner..."
              className="mt-1"
            />
          </div>
          {isEditing && (
            <div>
              <label className="text-xs font-medium text-slate-500">Stato</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 mt-1"
              >
                <option value="auto">Automatico (in base ai sotto-task)</option>
                <option value="da_avviare">Da avviare</option>
                <option value="in_corso">In corso</option>
                <option value="completato">Completato</option>
                <option value="annullato">Annullato</option>
              </select>
              <p className="text-xs text-slate-400 mt-1">
                Impostando uno stato manuale, questo avrà la precedenza sui sotto-task finché non torni su
                &quot;Automatico&quot;.
              </p>
            </div>
          )}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-500">Cliente (opzionale)</label>
              <button
                type="button"
                onClick={() => setShowNewClient((v) => !v)}
                className="text-xs text-brand-600 font-medium hover:underline"
              >
                {showNewClient ? 'Annulla' : '+ Nuovo cliente'}
              </button>
            </div>
            {!showNewClient && (
              <Combobox
                value={clientId}
                onChange={setClientId}
                options={clients
                  .filter((c) => c.status !== 'inattivo' || c.id === clientId)
                  .map((c) => ({
                    id: c.id,
                    label: c.status === 'inattivo' ? `${c.name} (inattivo)` : c.name
                  }))}
                emptyLabel="— Nessun cliente —"
                placeholder="Cerca cliente..."
                className="mt-1"
              />
            )}
            {showNewClient && (
              <div className="flex gap-2 mt-1">
                <input
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  placeholder="Nome nuovo cliente"
                  className="flex-1 border border-slate-200 rounded-lg px-3 py-2"
                />
                <button
                  type="button"
                  onClick={createClient}
                  disabled={savingClient || !newClientName.trim()}
                  className="px-3 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium disabled:opacity-50"
                >
                  Salva
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-medium text-slate-500">Contatto (opzionale)</label>
            <ContactSelect clientId={clientId || null} value={contactId} onChange={setContactId} className="mt-1" />
          </div>

          {!isEditing && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-500">Sub-task</label>
                <button
                  type="button"
                  onClick={addSubtask}
                  className="text-xs text-brand-600 font-medium hover:underline"
                >
                  + Aggiungi
                </button>
              </div>
              <div className="space-y-2">
                {subtasks.map((s, i) => (
                  <div key={i} className="flex flex-wrap gap-2">
                    <input
                      value={s.title}
                      onChange={(e) => updateSubtask(i, 'title', e.target.value)}
                      placeholder="Descrizione attività"
                      className="flex-1 min-w-[160px] border border-slate-200 rounded-lg px-3 py-1.5 text-sm"
                    />
                    <Combobox
                      value={s.ownerId}
                      onChange={(id) => updateSubtask(i, 'ownerId', id)}
                      options={owners.map((o) => ({ id: o.id, label: o.name }))}
                      placeholder="Cerca owner..."
                      className="w-36"
                    />
                    <ContactSelect clientId={clientId || null} value={s.contactId} onChange={(id) => updateSubtask(i, 'contactId', id)} className="w-40" />
                    <input
                      type="date"
                      value={s.endDate}
                      onChange={(e) => updateSubtask(i, 'endDate', e.target.value)}
                      title="Data di scadenza (obbligatoria)"
                      className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm"
                    />
                    <select
                      value={s.recurrence}
                      onChange={(e) => updateSubtask(i, 'recurrence', e.target.value)}
                      title={RECURRENCE_HELP}
                      className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm"
                    >
                      <option value="">Singolo</option>
                      {RECURRENCE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    {s.recurrence && (
                      <input
                        type="date"
                        value={s.recurrenceEnd}
                        onChange={(e) => updateSubtask(i, 'recurrenceEnd', e.target.value)}
                        title="Ripeti fino al (facoltativo)"
                        className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => removeSubtask(i)}
                      className="text-slate-400 hover:text-red-600 px-2"
                    >
                      <CloseIcon />
                    </button>
                  </div>
                ))}
                {subtasks.some((s) => s.recurrence) && (
                  <p className="text-xs text-slate-500 bg-slate-50 rounded-lg px-3 py-2">{RECURRENCE_SHORT}</p>
                )}
                {subtasks.length === 0 && (
                  <p className="text-xs text-slate-400">
                    Nessun sub-task aggiunto. Potrai aggiungerne in seguito dalla pagina di dettaglio del task.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-slate-600 text-sm font-medium hover:bg-slate-100">
            Annulla
          </button>
          <button
            onClick={submit}
            disabled={saving || !isValid}
            className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
          >
            {saving ? 'Salvataggio...' : isEditing ? 'Salva modifiche' : 'Crea task'}
          </button>
        </div>
      </div>
    </div>
  )
}
