'use client'

import { useEffect, useState } from 'react'
import { useValueList } from '@/lib/useValueList'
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
  const { items: roleItems } = useValueList('contact_role')
  const roles: RoleOpt[] = roleItems.map((r) => ({ id: r.id, name: r.label }))
  if (contact?.role && !roles.some((r) => r.id === contact.role!.id)) roles.push({ id: contact.role.id, name: `${contact.role.name} (disattivata)` })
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


  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  // Possibili duplicati (solo in creazione): si puo' usare un contatto esistente al posto di crearne uno nuovo
  const [dupes, setDupes] = useState<ContactDTO[]>([])
  const [linking, setLinking] = useState<string | null>(null)
  useEffect(() => {
    if (contact) return
    const t = setTimeout(() => {
      const q = new URLSearchParams({ duplicates: '1', firstName: form.firstName, lastName: form.lastName, email: form.email, taxCode: form.taxCode })
      fetch(`/api/contacts?${q}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((rows: ContactDTO[]) => setDupes(rows))
        .catch(() => {})
    }, 400)
    return () => clearTimeout(t)
  }, [contact, form.firstName, form.lastName, form.email, form.taxCode])

  // Ricerca di un contatto esistente da associare (campo in cima al modulo)
  const [search, setSearch] = useState('')
  const [found, setFound] = useState<ContactDTO[]>([])
  useEffect(() => {
    if (contact) return
    if (search.trim().length < 2) {
      setFound([])
      return
    }
    const t = setTimeout(() => {
      fetch(`/api/contacts?q=${encodeURIComponent(search.trim())}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((rows: ContactDTO[]) => setFound(rows))
        .catch(() => {})
    }, 300)
    return () => clearTimeout(t)
  }, [contact, search])

  async function useExisting(d: ContactDTO) {
    if (!form.clientId) return setError('Scegli prima il cliente a cui associare il contatto')
    if (d.client && d.client.id !== form.clientId && !confirm(`${d.firstName} ${d.lastName} e' oggi collegato a ${d.client.name}. Spostarlo su questo cliente?`)) return
    setError(null)
    setLinking(d.id)
    const res = await fetch(`/api/contacts/${d.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: form.clientId })
    })
    const data = await res.json().catch(() => ({}))
    setLinking(null)
    if (!res.ok) return setError(data.error || `Errore (status ${res.status})`)
    onSaved(data)
  }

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
      <div className={`bg-white rounded-t-2xl sm:rounded-2xl w-full ${contact ? 'max-w-lg' : 'max-w-3xl'} max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl`}>
        <h2 className="text-lg font-bold text-slate-800 mb-4">{contact ? (readOnly ? 'Contatto' : 'Modifica contatto') : 'Nuovo contatto'}</h2>
        {!contact && (
          <div className="mb-4 pb-4 border-b border-slate-100">
            <label className="text-xs font-medium text-slate-500">Cerca un contatto esistente (facoltativo)</label>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nome, cognome, email o codice fiscale..." className={input} />
            {search.trim().length >= 2 &&
              (found.length === 0 ? (
                <p className="mt-2 text-sm text-slate-400">Nessun contatto trovato: compila i campi qui sotto per crearne uno nuovo.</p>
              ) : (
                <div className="mt-2 border border-slate-200 rounded-lg overflow-auto max-h-56">
                  <table className="w-full text-xs whitespace-nowrap">
                    <thead className="bg-slate-50 text-slate-500 text-left sticky top-0">
                      <tr>
                        {['Nome', 'Cliente', 'Ruolo', 'Email', 'Telefono', 'Città', 'Stato', ''].map((h) => (
                          <th key={h} className="px-2.5 py-1.5 font-medium">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {found.map((d) => {
                        const already = !!form.clientId && d.client?.id === form.clientId
                        return (
                          <tr key={d.id}>
                            <td className="px-2.5 py-1.5 font-medium">
                              {d.firstName} {d.lastName}
                              {d.isPrimary && <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-brand-50 text-brand-700 font-medium">Principale</span>}
                            </td>
                            <td className="px-2.5 py-1.5">{d.client?.name ?? <span className="text-slate-400">senza cliente</span>}</td>
                            <td className="px-2.5 py-1.5">{d.role?.name ?? '—'}</td>
                            <td className="px-2.5 py-1.5">{d.email ?? '—'}</td>
                            <td className="px-2.5 py-1.5">{d.phone ?? '—'}</td>
                            <td className="px-2.5 py-1.5">{d.city ?? '—'}</td>
                            <td className="px-2.5 py-1.5">{d.status === 'inattivo' ? 'Inattivo' : 'Attivo'}</td>
                            <td className="px-2.5 py-1.5 text-right">
                              {already ? (
                                <span className="text-slate-500">già qui</span>
                              ) : d.canEdit ? (
                                <button type="button" onClick={() => useExisting(d)} disabled={linking === d.id} className="text-brand-600 font-semibold hover:underline disabled:opacity-50">
                                  {linking === d.id ? 'Associo...' : 'Usa questo'}
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            <p className="text-xs text-slate-400 mt-1">Oppure compila i campi sotto per creare un contatto nuovo.</p>
          </div>
        )}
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
        {!contact && dupes.length > 0 && (
          <div className="mt-4 border border-amber-200 bg-amber-50 rounded-lg p-3">
            <p className="text-sm font-medium text-amber-900">Esiste già un contatto simile. Vuoi usare quello?</p>
            <ul className="mt-2 space-y-1.5">
              {dupes.map((d) => {
                const already = !!form.clientId && d.client?.id === form.clientId
                return (
                  <li key={d.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate text-slate-700">
                      <span className="font-medium">
                        {d.firstName} {d.lastName}
                      </span>
                      <span className="text-slate-500"> · {[d.client?.name ?? 'senza cliente', d.email].filter(Boolean).join(' · ')}</span>
                    </span>
                    {already ? (
                      <span className="text-xs text-slate-500 shrink-0">già in questo cliente</span>
                    ) : d.canEdit ? (
                      <button type="button" onClick={() => useExisting(d)} disabled={linking === d.id} className="shrink-0 text-brand-600 font-semibold hover:underline disabled:opacity-50">
                        {linking === d.id ? 'Associo...' : 'Usa questo'}
                      </button>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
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
