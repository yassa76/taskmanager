'use client'

import { useEffect, useState } from 'react'
import { useCan } from '@/lib/useCan'
import { CheckIcon } from './icons'
import { DELETE_ACTION_LABELS, DELETE_RULES, type DeleteRules } from '@/lib/deleteRulesShared'

// Per ogni coppia padre-figlio: cosa succede ai figli quando si elimina il padre.
export default function DeleteRulesSettings() {
  const canUpdate = useCan('deleterules', 'update')
  const [rules, setRules] = useState<DeleteRules | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [savedKey, setSavedKey] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/settings/delete-rules')
      .then((r) => r.json())
      .then((d) => setRules(d.rules ?? null))
      .catch(() => setError('Impossibile leggere le regole'))
  }, [])

  async function change(key: string, value: string) {
    setError(null)
    const res = await fetch('/api/settings/delete-rules', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value }) })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) return setError(d.error || `Errore (status ${res.status})`)
    setRules((r) => (r ? { ...r, [key]: value as DeleteRules[string] } : r))
    setSavedKey(key)
    setTimeout(() => setSavedKey((k) => (k === key ? null : k)), 2000)
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 max-w-3xl">
      <p className="text-sm text-slate-500 mb-4">
        Quando si elimina un record, cosa succede ai record che dipendono da lui? Per ogni coppia scegli se eliminare anche i figli, tenerli togliendo il riferimento al padre, oppure bloccare l’eliminazione.
        Se scegli di eliminare i figli, l’eliminazione riesce solo a chi ha il permesso di eliminarli tutti. Ogni eliminazione resta nel registro modifiche.
      </p>
      {!rules && !error && <p className="text-sm text-slate-400">Caricamento...</p>}
      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
      {rules && (
        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {DELETE_RULES.map((def) => (
            <li key={def.key} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <div className="sm:w-64 shrink-0">
                <p className="text-sm font-medium text-slate-800">
                  Elimino un {def.parent.toLowerCase()} → {def.child}
                </p>
                {def.note && <p className="text-xs text-slate-400 mt-0.5">{def.note}</p>}
              </div>
              <div className="flex items-center gap-2 flex-1">
                <select
                  value={rules[def.key]}
                  disabled={!canUpdate}
                  onChange={(e) => change(def.key, e.target.value)}
                  className="border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-800 bg-white flex-1 disabled:bg-slate-50"
                >
                  {def.options.map((o) => (
                    <option key={o} value={o}>
                      {DELETE_ACTION_LABELS[o]}
                    </option>
                  ))}
                </select>
                {savedKey === def.key && (
                  <span className="text-sm text-emerald-600 whitespace-nowrap">
                    Salvato <CheckIcon />
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
