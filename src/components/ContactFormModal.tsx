'use client'

import { useEffect, useState } from 'react'
import Combobox from './Combobox'
import ClientLocationFields from './ClientLocationFields'
import { validateTaxCode, normalizeTaxCode } from '@/lib/taxCode'
import { BTN, BTN_PRIMARY } from './PageBar'
import type { ContactDTO } from '@/types'

interface RoleOpt {
  id: string
  name: string
}

// Modulo di un contatto (nuovo o in modifica). Con `clientId` il cliente e' fisso (apertura dalla scheda del cliente);
// altrimenti si sceglie dall'elenco `clients`.
export default function ContactFormModal({
  contact,
  clientId,
  clients,
  readOnly,
  onSaved,
  onClose
}: {
  contact?: ContactDTO | null
  clientId?: string
  clients?: { id: string; name: string }[]
  readOnly?: boolean
  onSaved: (c: ContactDTO) => void
  onClose: () => void
}) {
  const [roles, setRoles] = useState<RoleOpt[]>([])
  const [form, setForm] = useState({
    clientId: contact?.client?.id ?? clientId ?? '',
    firstName: contact?.firstName ?? '',
    lastName: contact?.lastName ?? '',
    roleId: contact?.role?.id ?? '',
    isPrimary: contact?.isPrimary ?? false,
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    taxCode: contact?.taxCode ?? '',
    address: contact?.address ?? '',
    country: contact?.country ?? '',
    province: contact?.province ?? '',
    city: contact?.city ?? '',
    notes: contact?.notes ?? '',
    status: contact?.status ?? 'attivo'
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/settings/contact-roles')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setRoles(d.roles ?? []))
      .catch(() => {})
  }, [])

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  const cfError = form.taxCode.trim() ? validateTaxCode(form.taxCode) : null

  async function save() {
    setError(null)
    if (!form.firstName.trim() || !form.lastName.trim()) return setError('Nome e cognome sono obbligatori')
    if (cfError) return setError(cfError)
    setSaving(true)
    const res = await fetch(contact ? `/api/contacts/${contact.id}` : '/api/contacts', {
      method: contact ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, clientId: form.clientId || null, isPrimary: form.clientId ? form.isPrimary : false, taxCode: normalizeTaxCode(form.taxCode), roleId: form.roleId || null })
    })
    const data = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) return setError(data.error || `Errore (status ${res.status})`)
    onSaved(data)
  }

  const input = 'w-full border border-slate-200 rounded-lg px-3 py-2 mt-1 text-sm disabled:bg-slate-50'

  return (
    <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl">
        <h2 className="text-lg font-bold text-slate-800 mb-4">{contact ? (readOnly ? 'Contatto' : 'Modifica contatto') : 'Nuovo contatto'}</h2>
        <fieldset disabled={readOnly} className="space-y-3 m-0 min-w-0 border-0 p-0">
          {!clientId && (
            <div>
              <label className="text-xs font-medium text-slate-500">Cliente (opzionale)</label>
              <Combobox
                value={form.clientId}
                onChange={(id) => set('clientId', id)}
                options={(clients ?? []).map((c) => ({ id: c.id, label: c.name }))}
                emptyLabel="— Nessun cliente —"
                placeholder="Cerca cliente..."
                className="mt-1"
              />
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-500">Nome *</label>
              <input value={form.firstName} onChange={(e) => set('firstName', e.target.value)} className={input} />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Cognome *</label>
              <input value={form.lastName} onChange={(e) => set('lastName', e.target.value)} className={input} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-500">Stato</label>
              <select value={form.status} onChange={(e) => set('status', e.target.value as 'attivo' | 'inattivo')} className={input}>
                <option value="attivo">Attivo</option>
                <option value="inattivo">Inattivo</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Ruolo</label>
              <select value={form.roleId} onChange={(e) => set('roleId', e.target.value)} className={input}>
                <option value="">—</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="flex items-center gap-2 text-sm text-slate-700 h-9">
              <input type="checkbox" checked={form.isPrimary && !!form.clientId} disabled={!form.clientId} onChange={(e) => set('isPrimary', e.target.checked)} className="accent-brand-600" />
              Contatto principale del cliente
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-500">Email</label>
              <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="nome@gmail.com" className={input} />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500">Telefono</label>
              <input type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} className={input} />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Codice fiscale</label>
            <input
              value={form.taxCode}
              onChange={(e) => set('taxCode', e.target.value.toUpperCase())}
              maxLength={16}
              placeholder="RSSMRA85T10A562S"
              className={`${input} font-mono ${cfError ? 'border-red-300' : ''}`}
            />
            {cfError && <p className="text-xs text-red-600 mt-1">{cfError}</p>}
          </div>
          <ClientLocationFields
            value={{ address: form.address, country: form.country, province: form.province, city: form.city }}
            onChange={(loc) => setForm((f) => ({ ...f, ...loc }))}
          />
          <div>
            <label className="text-xs font-medium text-slate-500">Note</label>
            <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={4} maxLength={5000} className={input} />
          </div>
        </fieldset>
        {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
        <div className="flex justify-end gap-2 mt-5">
          <button onClick={onClose} className={BTN}>
            {readOnly ? 'Chiudi' : 'Annulla'}
          </button>
          {!readOnly && (
            <button onClick={save} disabled={saving} className={`${BTN_PRIMARY} disabled:opacity-50`}>
              {saving ? 'Salvo...' : 'Salva'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
