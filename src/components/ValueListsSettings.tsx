'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import { useCan } from '@/lib/useCan'
import { BTN, BTN_PRIMARY } from './PageBar'
import DataTable, { type Column } from './DataTable'
import { EditIcon, DeleteIcon } from './icons'
import { invalidateValueList } from '@/lib/useValueList'
import { LANGUAGE_CATALOG, type ValueItemDTO, type ValueListDTO, type ValueListSettings } from '@/lib/valueListsShared'

interface ListDetail {
  list: { id: string; key: string; name: string; description: string | null; isSystem: boolean }
  items: ValueItemDTO[]
}

const field = 'w-full border border-slate-200 rounded-lg px-3 py-2 mt-1 text-sm disabled:bg-slate-50'

// Amministrazione delle liste valori: a sinistra le liste, a destra le voci della lista scelta.
export default function ValueListsSettings() {
  const canCreate = useCan('valuelists', 'create')
  const canUpdate = useCan('valuelists', 'update')
  const canDelete = useCan('valuelists', 'delete')
  const [lists, setLists] = useState<ValueListDTO[] | null>(null)
  const [settings, setSettings] = useState<ValueListSettings>({ languages: ['it'], defaultLang: 'it' })
  const [selKey, setSelKey] = useState<string | null>(null)
  const [detail, setDetail] = useState<ListDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<'' | 'attive' | 'disattivate'>('')
  const [editing, setEditing] = useState<ValueItemDTO | 'new' | null>(null)
  const [newList, setNewList] = useState<{ name: string } | null>(null)

  const loadLists = useCallback(async () => {
    const res = await fetch('/api/value-lists')
    if (!res.ok) return setLists([])
    const d = await res.json()
    setLists(d.lists)
    setSettings(d.settings)
    setSelKey((k) => k ?? d.lists[0]?.key ?? null)
  }, [])
  useEffect(() => {
    loadLists()
  }, [loadLists])

  const loadDetail = useCallback(async (key: string) => {
    const res = await fetch(`/api/value-lists/${encodeURIComponent(key)}?admin=1`)
    if (res.ok) setDetail(await res.json())
  }, [])
  useEffect(() => {
    if (selKey) loadDetail(selKey)
  }, [selKey, loadDetail])

  async function call(url: string, method: string, body?: unknown): Promise<boolean> {
    setError(null)
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(data.error || `Errore (status ${res.status})`)
      return false
    }
    if (selKey) {
      invalidateValueList(selKey)
      await loadDetail(selKey)
    }
    await loadLists()
    return true
  }

  const items = detail?.items ?? []
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((i) => {
      if (activeFilter === 'attive' && !i.active) return false
      if (activeFilter === 'disattivate' && i.active) return false
      if (!q) return true
      return i.code.toLowerCase().includes(q) || Object.values(i.labels).some((l) => l.toLowerCase().includes(q))
    })
  }, [items, search, activeFilter])

  async function move(item: ValueItemDTO, dir: -1 | 1) {
    const ids = items.map((i) => i.id)
    const at = ids.indexOf(item.id)
    const to = at + dir
    if (to < 0 || to >= ids.length) return
    ;[ids[at], ids[to]] = [ids[to], ids[at]]
    await call(`/api/value-lists/${selKey}/items`, 'PUT', { ids })
  }

  async function removeItem(item: ValueItemDTO) {
    if (!confirm(`Eliminare la voce "${item.label}"?`)) return
    await call(`/api/value-lists/items/${item.id}`, 'DELETE')
  }

  const langName = (c: string) => LANGUAGE_CATALOG.find((l) => l.code === c)?.name ?? c
  const columns: Column<ValueItemDTO>[] = [
    {
      id: 'order',
      label: 'Ordine',
      render: (i) => (
        <span className="inline-flex items-center gap-1">
          <span className="w-8 text-slate-500">{i.position}</span>
          {canUpdate && (
            <>
              <button onClick={() => move(i, -1)} title="Sposta su" className="px-1 text-slate-400 hover:text-brand-600">
                ▲
              </button>
              <button onClick={() => move(i, 1)} title="Sposta giù" className="px-1 text-slate-400 hover:text-brand-600">
                ▼
              </button>
            </>
          )}
        </span>
      ),
      sortValue: (i) => i.position,
      exportValue: (i) => i.position
    },
    { id: 'code', label: 'Codice', render: (i) => <span className="font-mono text-xs">{i.code}</span>, exportValue: (i) => i.code },
    ...settings.languages.map<Column<ValueItemDTO>>((lang) => ({
      id: `label_${lang}`,
      label: langName(lang),
      primary: lang === settings.defaultLang,
      render: (i) => i.labels[lang] || <span className="text-slate-300">—</span>,
      exportValue: (i) => i.labels[lang] ?? ''
    })),
    {
      id: 'active',
      label: 'Stato',
      render: (i) => (
        <span className={clsx('px-2 py-0.5 rounded-full text-xs font-medium', i.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500')}>{i.active ? 'Attiva' : 'Disattivata'}</span>
      ),
      exportValue: (i) => (i.active ? 'Attiva' : 'Disattivata')
    },
    { id: 'usage', label: 'Usata da', title: 'Quanti record usano questa voce', render: (i) => i.usage ?? 0, sortValue: (i) => i.usage ?? 0, exportValue: (i) => i.usage ?? 0 },
    {
      id: 'actions',
      label: '',
      fixed: true,
      align: 'right',
      render: (i) => (
        <span className="inline-flex gap-1">
          {canUpdate && (
            <button onClick={() => setEditing(i)} title="Modifica" className="text-brand-600 hover:bg-brand-50 p-1 rounded">
              <EditIcon />
            </button>
          )}
          {canDelete && (
            <button onClick={() => removeItem(i)} title="Elimina" className="text-red-600 hover:bg-red-50 p-1 rounded">
              <DeleteIcon />
            </button>
          )}
        </span>
      )
    }
  ]

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start">
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100">
            <h2 className="font-semibold text-slate-800">Liste</h2>
            {canCreate && (
              <button onClick={() => setNewList({ name: '' })} className={BTN_PRIMARY}>
                + Nuova
              </button>
            )}
          </div>
          {!lists && <p className="text-sm text-slate-400 px-4 py-3">Caricamento...</p>}
          <ul className="divide-y divide-slate-100">
            {(lists ?? []).map((l) => (
              <li key={l.key}>
                <button onClick={() => setSelKey(l.key)} className={clsx('w-full text-left px-4 py-2 text-sm hover:bg-slate-50', selKey === l.key && 'bg-brand-50')}>
                  <span className={clsx('font-medium', selKey === l.key ? 'text-brand-700' : 'text-slate-800')}>{l.name}</span>
                  <span className="block text-xs text-slate-400">
                    {l.key} · {l.itemCount} {l.itemCount === 1 ? 'voce' : 'voci'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <LanguagesCard settings={settings} canUpdate={canUpdate} onSaved={loadLists} setError={setError} />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden min-w-0">
        {!detail ? (
          <p className="text-sm text-slate-400 px-4 py-3">Scegli una lista.</p>
        ) : (
          <>
            <div className="px-4 py-3 border-b border-slate-100 flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h2 className="font-semibold text-slate-800">
                  {detail.list.name} {detail.list.isSystem && <span className="ml-1 text-[10px] uppercase text-slate-400">usata da un campo dell&apos;app</span>}
                </h2>
                <p className="text-xs text-slate-400 font-mono">{detail.list.key}</p>
                {detail.list.description && <p className="text-sm text-slate-500 mt-1">{detail.list.description}</p>}
              </div>
              <div className="flex gap-2">
                {canDelete && !detail.list.isSystem && (
                  <button
                    onClick={async () => {
                      if (!confirm(`Eliminare la lista "${detail.list.name}" e tutte le sue voci?`)) return
                      if (await call(`/api/value-lists/${detail.list.key}`, 'DELETE')) {
                        setSelKey(null)
                        setDetail(null)
                        await loadLists()
                      }
                    }}
                    className={BTN}
                  >
                    Elimina lista
                  </button>
                )}
                {canCreate && (
                  <button onClick={() => setEditing('new')} className={BTN_PRIMARY}>
                    + Nuova voce
                  </button>
                )}
              </div>
            </div>
            <div className="p-3 border-b border-slate-100 flex flex-wrap gap-2 items-center">
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cerca per codice o etichetta..." className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm flex-1 min-w-[160px]" />
              <select value={activeFilter} onChange={(e) => setActiveFilter(e.target.value as '' | 'attive' | 'disattivate')} className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm">
                <option value="">Tutte le voci</option>
                <option value="attive">Solo attive</option>
                <option value="disattivate">Solo disattivate</option>
              </select>
            </div>
            {error && <p className="text-sm text-red-600 px-4 py-2">{error}</p>}
            <DataTable bare localSort tableId="value-list-items" exportName={`lista-${detail.list.key}`} columns={columns} rows={shown} rowKey={(i) => i.id} emptyText={items.length === 0 ? 'Nessuna voce: aggiungine una.' : 'Nessuna voce trovata.'} />
          </>
        )}
        {!detail && error && <p className="text-sm text-red-600 px-4 py-2">{error}</p>}
      </div>

      {editing && selKey && (
        <ItemModal
          item={editing === 'new' ? null : editing}
          languages={settings.languages}
          defaultLang={settings.defaultLang}
          langName={langName}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            const ok = editing === 'new' ? await call(`/api/value-lists/${selKey}/items`, 'POST', payload) : await call(`/api/value-lists/items/${editing.id}`, 'PATCH', payload)
            if (ok) setEditing(null)
            return ok
          }}
          error={error}
        />
      )}

      {newList && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-800 mb-3">Nuova lista</h2>
            <label className="text-xs font-medium text-slate-500">Nome</label>
            <input value={newList.name} onChange={(e) => setNewList({ name: e.target.value })} className={field} placeholder="Es. Tipo di indirizzo" autoFocus />
            <p className="text-xs text-slate-400 mt-1">Il nome tecnico si ricava dal nome (es. tipo_di_indirizzo).</p>
            {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setNewList(null)} className={BTN}>
                Annulla
              </button>
              <button
                onClick={async () => {
                  setError(null)
                  const res = await fetch('/api/value-lists', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: newList.name }) })
                  const d = await res.json().catch(() => ({}))
                  if (!res.ok) return setError(d.error || 'Errore')
                  setNewList(null)
                  await loadLists()
                  setSelKey(d.key)
                }}
                className={BTN_PRIMARY}
              >
                Crea
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ItemModal({
  item,
  languages,
  defaultLang,
  langName,
  onClose,
  onSave,
  error
}: {
  item: ValueItemDTO | null
  languages: string[]
  defaultLang: string
  langName: (c: string) => string
  onClose: () => void
  onSave: (payload: Record<string, unknown>) => Promise<boolean>
  error: string | null
}) {
  const [code, setCode] = useState(item?.code ?? '')
  const [labels, setLabels] = useState<Record<string, string>>(item?.labels ?? {})
  const [active, setActive] = useState(item?.active ?? true)
  const [saving, setSaving] = useState(false)
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md p-5 shadow-2xl">
        <h2 className="text-lg font-bold text-slate-800 mb-3">{item ? 'Modifica voce' : 'Nuova voce'}</h2>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-500">Codice {item ? '(non modificabile)' : '(facoltativo)'}</label>
            <input value={code} onChange={(e) => setCode(e.target.value)} disabled={!!item} placeholder={item ? '' : 'Se vuoto, si usa l’etichetta'} className={`${field} font-mono`} />
          </div>
          {languages.map((lang) => (
            <div key={lang}>
              <label className="text-xs font-medium text-slate-500">
                Etichetta · {langName(lang)} {lang === defaultLang ? '*' : '(facoltativa)'}
              </label>
              <input value={labels[lang] ?? ''} onChange={(e) => setLabels((l) => ({ ...l, [lang]: e.target.value }))} className={field} />
            </div>
          ))}
          {item && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-brand-600" />
              Attiva (se disattivata non si sceglie più, ma resta dove è già usata)
            </label>
          )}
        </div>
        {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className={BTN}>
            Annulla
          </button>
          <button
            disabled={saving}
            onClick={async () => {
              setSaving(true)
              await onSave(item ? { labels, active } : { code: code.trim() || undefined, labels })
              setSaving(false)
            }}
            className={`${BTN_PRIMARY} disabled:opacity-50`}
          >
            {saving ? 'Salvo...' : 'Salva'}
          </button>
        </div>
      </div>
    </div>
  )
}

function LanguagesCard({ settings, canUpdate, onSaved, setError }: { settings: ValueListSettings; canUpdate: boolean; onSaved: () => Promise<void>; setError: (e: string | null) => void }) {
  async function save(languages: string[], defaultLang: string) {
    setError(null)
    const res = await fetch('/api/value-lists', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ languages, defaultLang }) })
    if (!res.ok) setError((await res.json().catch(() => ({}))).error || 'Errore')
    invalidateValueList()
    await onSaved()
  }
  return (
    <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
      <h2 className="font-semibold text-slate-800 mb-1">Lingue</h2>
      <p className="text-xs text-slate-400 mb-2">Per ogni voce si scrive un’etichetta per lingua attiva. Quella predefinita è obbligatoria e fa da ripiego.</p>
      <ul className="space-y-1">
        {LANGUAGE_CATALOG.map((l) => {
          const on = settings.languages.includes(l.code)
          return (
            <li key={l.code} className="flex items-center justify-between gap-2 text-sm">
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!canUpdate || (on && settings.languages.length === 1)}
                  onChange={(e) => save(e.target.checked ? [...settings.languages, l.code] : settings.languages.filter((c) => c !== l.code), settings.defaultLang)}
                  className="accent-brand-600"
                />
                {l.name}
              </label>
              {on && (
                <label className="text-xs text-slate-500 flex items-center gap-1">
                  <input type="radio" name="vl-default-lang" checked={settings.defaultLang === l.code} disabled={!canUpdate} onChange={() => save(settings.languages, l.code)} className="accent-brand-600" />
                  predefinita
                </label>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
