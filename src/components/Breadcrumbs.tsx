'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

interface BreadcrumbItem {
  label: string
  href?: string
}

// Percorso (molliche) dei record aperti uno dopo l'altro: Clienti / ACI Mobilita' / Mario Rossi.
// Si azzera quando si torna a una lista o al menu (vedi NavBar); aprendo di nuovo un record gia' nel percorso
// si torna a quel punto. Vale per un massimo di MAX_TRAIL record.
interface TrailEntry {
  href: string
  label: string
  rootLabel: string
  rootHref: string
}
const KEY = 'tm-trail'
const MAX_TRAIL = 6

export function clearTrail() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* storage non disponibile: nessun percorso, solo le molliche semplici */
  }
}

function readTrail(): TrailEntry[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

// `track`: la pagina e' un record (cliente, contatto, task...) e va nel percorso. Senza, sono le molliche semplici.
export default function Breadcrumbs({ items, track }: { items: BreadcrumbItem[]; track?: boolean }) {
  const pathname = usePathname()
  const [trail, setTrail] = useState<TrailEntry[] | null>(null)
  const current = items[items.length - 1]
  const root = items[0]

  useEffect(() => {
    if (!track || !current) return
    let list = readTrail()
    const entry: TrailEntry = { href: pathname, label: current.label, rootLabel: root.label, rootHref: root.href || '/home' }
    const idx = list.findIndex((e) => e.href === pathname)
    if (idx >= 0) list = [...list.slice(0, idx), entry] // si torna indietro nel percorso
    else list = [...list, entry]
    list = list.slice(-MAX_TRAIL)
    try {
      sessionStorage.setItem(KEY, JSON.stringify(list))
    } catch {
      /* ignora */
    }
    setTrail(list)
  }, [track, pathname, current?.label]) // eslint-disable-line react-hooks/exhaustive-deps

  const linkCls = 'text-brand-600 hover:underline truncate max-w-[200px]'
  const sep = <span className="text-slate-300">/</span>

  // piu' di un record nel percorso: lista di partenza + record aperti fin qui
  if (track && trail && trail.length > 1) {
    const first = trail[0]
    return (
      <nav className="flex items-center flex-wrap gap-1 text-sm text-slate-500 mb-3" aria-label="Percorso">
        <Link href={first.rootHref} onClick={clearTrail} className="text-brand-600 hover:underline">
          {first.rootLabel}
        </Link>
        {trail.map((e, i) => (
          <span key={e.href} className="flex items-center gap-1">
            {sep}
            {i < trail.length - 1 ? (
              <Link href={e.href} className={linkCls} title={e.label}>
                {e.label}
              </Link>
            ) : (
              <span className="text-slate-700 font-medium truncate max-w-[240px]">{e.label}</span>
            )}
          </span>
        ))}
      </nav>
    )
  }

  // molliche semplici (struttura della pagina): un clic su un livello superiore riparte da zero
  return (
    <nav className="flex items-center flex-wrap gap-1 text-sm text-slate-500 mb-3">
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && sep}
          {item.href ? (
            <Link href={item.href} onClick={clearTrail} className="text-brand-600 hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="text-slate-700 font-medium truncate max-w-[240px]">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}
