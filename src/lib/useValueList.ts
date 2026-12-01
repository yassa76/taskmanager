'use client'

import { useCallback, useEffect, useState } from 'react'

export interface ValueOption {
  id: string
  code: string
  label: string
}

// Voci attive di una lista valori, con l'etichetta nella lingua predefinita. Le liste si leggono una volta per pagina
// (cache nel modulo); `reload` forza una nuova lettura (es. dopo aver modificato la lista nell'amministrazione).
const cache = new Map<string, ValueOption[]>()
const inflight = new Map<string, Promise<ValueOption[]>>()

function fetchList(key: string): Promise<ValueOption[]> {
  let p = inflight.get(key)
  if (!p) {
    p = fetch(`/api/value-lists/${encodeURIComponent(key)}`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => {
        const items: ValueOption[] = (d.items ?? []).map((i: any) => ({ id: i.id, code: i.code, label: i.label }))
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
  const [items, setItems] = useState<ValueOption[]>(cache.get(key) ?? [])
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
  // etichetta di un codice (es. il settore salvato nel cliente); se la voce non c'e' piu' si mostra il codice
  const labelOf = useCallback((code: string | null | undefined) => (code ? items.find((i) => i.code === code)?.label ?? code : ''), [items])
  return { items, loading, labelOf, reload: load }
}
