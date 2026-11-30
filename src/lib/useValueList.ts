'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

export interface ValueOption {
  id: string
  code: string
  label: string
  active: boolean
}

// Voci attive di una lista valori, con l'etichetta nella lingua predefinita. Le liste si leggono una volta per pagina
// (cache nel modulo); `reload` forza una nuova lettura (es. dopo aver modificato la lista nell'amministrazione).
const cache = new Map<string, ValueOption[]>()
const inflight = new Map<string, Promise<ValueOption[]>>()

function fetchList(key: string): Promise<ValueOption[]> {
  let p = inflight.get(key)
  if (!p) {
    p = fetch(`/api/value-lists/${encodeURIComponent(key)}?inactive=1`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => {
        const items: ValueOption[] = (d.items ?? []).map((i: any) => ({ id: i.id, code: i.code, label: i.label, active: i.active !== false }))
        cache.set(key, items)
        return items
      })
      .catch(() => [] as ValueOption[])
      .finally(() => inflight.delete(key))
    inflight.set(key, p)
  }
  return p
}

export function invalidateValueList(key?: string) {
  if (key) cache.delete(key)
  else cache.clear()
}

export function useValueList(key: string) {
  const [all, setItems] = useState<ValueOption[]>(cache.get(key) ?? [])
  const items = useMemo(() => all.filter((i) => i.active), [all]) // quelle che si possono scegliere
  const [loading, setLoading] = useState(!cache.has(key))
  const load = useCallback(() => {
    cache.delete(key)
    setLoading(true)
    fetchList(key).then((v) => {
      setItems(v)
      setLoading(false)
    })
  }, [key])
  useEffect(() => {
    if (cache.has(key)) return
    fetchList(key).then((v) => {
      setItems(v)
      setLoading(false)
    })
  }, [key])
  // etichetta di una voce a partire dal suo id (come salvato nei record); per le viste salvate piu' vecchie vale anche il codice.
  // Anche le voci disattivate hanno l'etichetta, cosi' i record che le usano restano leggibili.
  const labelOf = useCallback((idOrCode: string | null | undefined) => (idOrCode ? all.find((i) => i.id === idOrCode || i.code === idOrCode)?.label ?? '' : ''), [all])
  return { items, loading, labelOf, reload: load }
}
