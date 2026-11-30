'use client'

import { useCallback, useEffect, useState } from 'react'
import DateText from './DateText'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Breadcrumbs from './Breadcrumbs'
import ContactFormModal from './ContactFormModal'
import ActivityLogPanel from './ActivityLogPanel'
import { EditIcon, DeleteIcon } from './icons'
import { countryLabel } from '@/lib/geoShared'
import type { ContactDTO } from '@/types'

interface LinkedItem {
  id: string
  title: string
  endDate: string | null
  subtitle: string | null
}
type Detail = ContactDTO & { tasks: LinkedItem[]; subtasks: LinkedItem[] }

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-slate-400 uppercase">{label}</p>
      <div className="text-slate-700 break-words">{children || <span className="text-slate-300">—</span>}</div>
    </div>
  )
}

// Scheda di dettaglio del contatto: dati, note, task e sub-task collegati, registro modifiche.
export default function ContactDetailView({ contactId }: { contactId: string }) {
  const router = useRouter()
  const [contact, setContact] = useState<Detail | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [editing, setEditing] = useState(false)
  const [clients, setClients] = useState<{ id: string; name: string }[]>([])

  const load = useCallback(async () => {
    const res = await fetch(`/api/contacts/${contactId}`)
    if (res.status === 404) setNotFound(true)
    else if (res.ok) setContact(await res.json())
    setLoading(false)
  }, [contactId])
  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!editing || clients.length > 0) return
    fetch('/api/clients?scope=all')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: any[]) => setClients(rows.map((c) => ({ id: c.id, name: c.name }))))
      .catch(() => {})
  }, [editing, clients.length])

  async function remove() {
    if (!contact) return
    if (!confirm(`Eliminare il contatto ${contact.firstName} ${contact.lastName}? I task e sub-task collegati restano, senza contatto.`)) return
    const res = await fetch(`/api/contacts/${contact.id}`, { method: 'DELETE' })
    if (res.ok) router.push('/contacts')
  }

  if (loading) return <p className="text-slate-400">Caricamento...</p>
  if (notFound || !contact) return <p className="text-slate-500">Contatto non trovato.</p>

  const place = [contact.address, [contact.city, contact.province].filter(Boolean).join(' '), contact.country ? countryLabel(contact.country) : ''].filter(Boolean).join(', ')

  return (
    <div>
      <Breadcrumbs
        track
        items={[
          { label: 'Contatti', href: '/contacts' },
          { label: `${contact.firstName} ${contact.lastName}` }
        ]}
      />
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-6 xl:items-start">
        <div className="min-w-0">
          <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <h1 className="text-xl font-bold text-slate-800">
                    {contact.firstName} {contact.lastName}
                  </h1>
                  {contact.role && <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-brand-50 text-brand-700">{contact.role.name}</span>}
                  {contact.isPrimary && <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-brand-600 text-white">Principale</span>}
                  <span className={contact.status === 'inattivo' ? 'px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700' : 'px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700'}>
                    {contact.status === 'inattivo' ? 'Inattivo' : 'Attivo'}
                  </span>
                </div>
                <p className="text-xs text-slate-400">Creato il <DateText value={contact.createdAt} plain /></p>
              </div>
              <div className="flex gap-2 shrink-0">
                {contact.canEdit && (
                  <button onClick={() => setEditing(true)} title="Modifica" className="text-brand-600 hover:bg-brand-50 p-1.5 rounded-lg border border-slate-200">
                    <EditIcon />
                  </button>
                )}
                {contact.canDelete && (
                  <button onClick={remove} title="Elimina" className="text-red-600 hover:bg-red-50 p-1.5 rounded-lg border border-slate-200">
                    <DeleteIcon />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-4 pt-4 border-t border-slate-100 text-sm">
              <Field label="Cliente">
                {contact.client && (
                  <Link href={`/clients/${contact.client.id}`} className="text-brand-600 font-medium hover:underline">
                    {contact.client.name}
                  </Link>
                )}
              </Field>
              <Field label="Email">
                {contact.email && (
                  <a href={`mailto:${contact.email}`} className="text-brand-600 hover:underline">
                    {contact.email}
                  </a>
                )}
              </Field>
              <Field label="Telefono">
                {contact.phone && (
                  <a href={`tel:${contact.phone}`} className="text-brand-600 hover:underline">
                    {contact.phone}
                  </a>
                )}
              </Field>
              <Field label="Codice fiscale">{contact.taxCode && <span className="font-mono text-xs">{contact.taxCode}</span>}</Field>
              <div className="col-span-2">
                <Field label="Indirizzo">{place}</Field>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-slate-100 text-sm">
              <p className="text-xs text-slate-400 uppercase">Note</p>
              <p className="text-slate-700 whitespace-pre-wrap mt-0.5">{contact.notes || '—'}</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm mb-4">
            <div className="px-5 py-3 border-b border-slate-200">
              <h2 className="font-semibold text-slate-800">
                Task collegati <span className="text-slate-400 font-normal">({contact.tasks.length})</span>
              </h2>
            </div>
            {contact.tasks.length === 0 ? (
              <p className="text-sm text-slate-400 px-5 py-3">Nessun task collegato a questo contatto.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {contact.tasks.map((t) => (
                  <li key={t.id} className="px-5 py-2 text-sm flex items-center justify-between gap-3">
                    <Link href={`/tasks/${t.id}`} className="text-brand-600 hover:underline font-medium truncate">
                      {t.title}
                    </Link>
                    <span className="text-xs text-slate-500 shrink-0">{t.subtitle}{t.subtitle && t.endDate ? ' · ' : ''}{t.endDate && <DateText value={t.endDate} plain />}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm mb-4">
            <div className="px-5 py-3 border-b border-slate-200">
              <h2 className="font-semibold text-slate-800">
                Sub-task collegati <span className="text-slate-400 font-normal">({contact.subtasks.length})</span>
              </h2>
            </div>
            {contact.subtasks.length === 0 ? (
              <p className="text-sm text-slate-400 px-5 py-3">Nessun sub-task collegato a questo contatto.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {contact.subtasks.map((s) => (
                  <li key={s.id} className="px-5 py-2 text-sm flex items-center justify-between gap-3">
                    <Link href={`/subtasks/${s.id}`} className="text-brand-600 hover:underline font-medium truncate">
                      {s.title}
                    </Link>
                    <span className="text-xs text-slate-500 shrink-0">{s.subtitle}{s.subtitle && s.endDate ? ' · ' : ''}{s.endDate && <DateText value={s.endDate} plain />}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <aside className="min-w-0 [&>*:first-child]:mt-0">
          <ActivityLogPanel entityType="contact" entityId={contact.id} />
        </aside>
      </div>

      {editing && (
        <ContactFormModal
          contact={contact}
          clients={clients}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            load()
          }}
        />
      )}
    </div>
  )
}
