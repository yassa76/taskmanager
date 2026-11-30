'use client'

import { useEffect, useState } from 'react'
import Combobox from './Combobox'

// Menu dei contatti di un cliente (quelli che la persona puo' vedere). Senza cliente non c'e' nulla da scegliere.
export default function ContactSelect({
  clientId,
  value,
  onChange,
  className
}: {
  clientId: string | null | undefined
  value: string
  onChange: (id: string) => void
  className?: string
}) {
  const [options, setOptions] = useState<{ id: string; label: string }[]>([])

  useEffect(() => {
    if (!clientId) {
      setOptions([])
      return
    }
    let alive = true
    fetch(`/api/contacts?clientId=${clientId}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: any[]) => {
        if (!alive) return
        const opts = rows.map((c) => ({ id: c.id, label: `${c.firstName} ${c.lastName}${c.isPrimary ? ' (principale)' : ''}` }))
        setOptions(opts)
        // il contatto scelto non appartiene a questo cliente: si toglie
        if (value && !opts.some((o) => o.id === value)) onChange('')
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [clientId]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Combobox
      value={value}
      onChange={onChange}
      options={options}
      emptyLabel={clientId ? (options.length ? '— Nessun contatto —' : '— Nessun contatto per questo cliente —') : '— Scegli prima il cliente —'}
      placeholder="Cerca contatto..."
      className={className}
    />
  )
}
