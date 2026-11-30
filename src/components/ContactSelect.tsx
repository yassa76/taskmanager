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
    let alive = true
    // i contatti del cliente + quelli senza cliente (che valgono per qualunque task)
    fetch(`/api/contacts?forClient=${clientId ?? ''}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: any[]) => {
        if (!alive) return
        const opts = rows.filter((c) => c.status !== 'inattivo' || c.id === value).map((c) => ({ id: c.id, label: `${c.firstName} ${c.lastName}${c.isPrimary ? ' (principale)' : ''}${c.client ? '' : ' · senza cliente'}${c.status === 'inattivo' ? ' (inattivo)' : ''}` }))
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
      emptyLabel={options.length ? '— Nessun contatto —' : '— Nessun contatto disponibile —'}
      placeholder="Cerca contatto..."
      className={className}
    />
  )
}
