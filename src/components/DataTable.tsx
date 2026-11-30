'use client'

import { ChevronDownIcon, ChevronUpIcon } from './icons'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { useColumnPrefs } from '@/lib/useColumnPrefs'

export interface Column<T> {
  id: string
  label: string
  render: (row: T) => ReactNode
  /** chiave di ordinamento: se presente l'intestazione e' cliccabile */
  sortKey?: string
  align?: 'left' | 'center' | 'right'
  tdClassName?: string
  title?: string
  /** colonna principale: su telefono e' il titolo della scheda */
  primary?: boolean
  /** colonna delle azioni: resta sempre in fondo, non si sposta e non si nasconde */
  fixed?: boolean
  /** colonna nascosta di default (l'utente puo' mostrarla) */
  defaultHidden?: boolean
  /** valore in testo/numero per l'esportazione; senza, la colonna non si esporta */
  exportValue?: (row: T) => string | number | null | undefined
  /** valore per l'ordinamento locale (es. data ISO al posto di quella formattata); senza, si usa exportValue */
  sortValue?: (row: T) => string | number | null | undefined
}

interface Props<T> {
  tableId: string
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  sortKey?: string
  sortDir?: 'asc' | 'desc'
  onSort?: (key: string) => void
  /** ordinamento fatto qui sulle righe ricevute (per tabelle senza ordinamento lato pagina): intestazioni cliccabili per le colonne con sortValue o exportValue */
  localSort?: boolean
  loading?: boolean
  emptyText?: ReactNode
  rowClassName?: (row: T) => string | undefined
  /** nasconde il pulsante "Colonne" (es. tabelle minuscole) */
  noCustomize?: boolean
  /** senza bordo e ombra esterni: per tabelle dentro una scheda che li ha gia' */
  bare?: boolean
  /** tutte le righe (filtrate e ordinate, non solo la pagina) per l'esportazione; di default `rows` */
  exportRows?: T[]
  /** nome base del file esportato */
  exportName?: string
  /** selezione righe (per azioni multiple): insieme di chiavi selezionate e callback */
  selected?: Set<string>
  onSelectedChange?: (next: Set<string>) => void
  /** voci aggiuntive nel menu delle opzioni (es. esportazioni speciali) */
  extraItems?: { label: string; onClick: () => void | Promise<void>; disabled?: boolean }[]
  /** esportazione "completa" alternativa a quella della vista (es. task + sub-task su 2 fogli), scelta nel popup Esporta */
  fullExport?: { label: string; run: () => Promise<void> }
}

const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' }

// Tabella con colonne riordinabili/nascondibili per utente (trascinando le intestazioni o dal pannello
// "Colonne") e, su telefono, una vista a schede al posto della tabella.
export default function DataTable<T>({
  tableId,
  columns,
  rows: rowsIn,
  rowKey,
  sortKey,
  sortDir,
  onSort,
  localSort,
  loading,
  emptyText = 'Nessun elemento.',
  rowClassName,
  noCustomize,
  bare,
  exportRows,
  exportName,
  selected,
  onSelectedChange,
  extraItems,
  fullExport
}: Props<T>) {
  const [lsKey, setLsKey] = useState<string | null>(null)
  const [lsDir, setLsDir] = useState<'asc' | 'desc'>('asc')
  const lsCol = localSort && lsKey ? columns.find((c) => c.id === lsKey) : undefined
  const sortLocal = <R,>(list: R[]): R[] => {
    const get = lsCol ? (lsCol.sortValue ?? lsCol.exportValue) : undefined
    if (!get) return list
    const dir = lsDir === 'asc' ? 1 : -1
    return [...list].sort((a, b) => {
      const x = (get as (r: R) => string | number | null | undefined)(a)
      const y = (get as (r: R) => string | number | null | undefined)(b)
      const xe = x === null || x === undefined || x === ''
      const ye = y === null || y === undefined || y === ''
      if (xe || ye) return xe && ye ? 0 : xe ? 1 : -1 // i vuoti sempre in fondo
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir
      return String(x).localeCompare(String(y), 'it', { numeric: true, sensitivity: 'base' }) * dir
    })
  }
  const rows = useMemo(() => sortLocal(rowsIn), [rowsIn, lsCol, lsDir]) // eslint-disable-line react-hooks/exhaustive-deps
  const exportList = exportRows ? sortLocal(exportRows) : rows
  const selectable = !!selected && !!onSelectedChange
  const pageKeys = rows.map((r) => rowKey(r))
  const allSelected = selectable && pageKeys.length > 0 && pageKeys.every((k) => selected!.has(k))
  function toggleOne(k: string) {
    if (!selectable) return
    const next = new Set(selected)
    if (next.has(k)) next.delete(k)
    else next.add(k)
    onSelectedChange!(next)
  }
  function toggleAll() {
    if (!selectable) return
    const next = new Set(selected)
    if (allSelected) pageKeys.forEach((k) => next.delete(k))
    else pageKeys.forEach((k) => next.add(k))
    onSelectedChange!(next)
  }
  const { pref, save, reset } = useColumnPrefs(tableId)
  // Personalizzare le colonne (riordino, nascondi, mostra) si puo' solo da desktop (>= 1024px):
  // su tablet e telefono resta la vista semplice, senza nulla da spostare per sbaglio.
  const desktop = useIsDesktop()
  const canCustomize = desktop && !noCustomize
  // pannello "Mostra colonne": posizione sullo schermo (null = chiuso)
  const [panelAt, setPanelAt] = useState<{ x: number; y: number } | null>(null)
  // menu del tasto destro su un'intestazione
  const [menu, setMenu] = useState<{ x: number; y: number; colId: string } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const [optMenu, setOptMenu] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const dragId = useRef<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)

  const movable = useMemo(() => columns.filter((c) => !c.fixed), [columns])
  const fixedCols = useMemo(() => columns.filter((c) => c.fixed), [columns])

  // ordine effettivo: quello salvato (ignorando id sconosciuti) + eventuali colonne nuove in coda
  const order = useMemo(() => {
    const ids = movable.map((c) => c.id)
    const saved = (pref?.order ?? []).filter((id) => ids.includes(id))
    return [...saved, ...ids.filter((id) => !saved.includes(id))]
  }, [movable, pref])

  const hidden = useMemo(
    () => new Set(pref ? pref.hidden : movable.filter((c) => c.defaultHidden).map((c) => c.id)),
    [movable, pref]
  )

  const visible = useMemo(() => {
    const byId = new Map(movable.map((c) => [c.id, c]))
    const list = order.map((id) => byId.get(id)!).filter((c) => c && !hidden.has(c.id))
    // la colonna principale non si puo' nascondere: se serve la si rimette in testa
    const primary = movable.find((c) => c.primary)
    if (primary && !list.includes(primary)) list.unshift(primary)
    return [...list, ...fixedCols]
  }, [movable, order, hidden, fixedCols])

  function commit(nextOrder: string[], nextHidden: Set<string>) {
    save({ order: nextOrder, hidden: Array.from(nextHidden) })
  }

  function moveTo(id: string, targetId: string) {
    if (id === targetId) return
    const next = order.filter((x) => x !== id)
    const at = next.indexOf(targetId)
    // si inserisce prima della colonna di destinazione se si veniva da destra, dopo se da sinistra
    const from = order.indexOf(id)
    const to = order.indexOf(targetId)
    next.splice(from < to ? at + 1 : at, 0, id)
    commit(next, hidden)
  }

  function toggle(id: string) {
    const next = new Set(hidden)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    commit(order, next)
  }

  const primaryCol = visible.find((c) => c.primary) ?? visible[0]
  const actionCols = visible.filter((c) => c.fixed)
  const detailCols = visible.filter((c) => !c.fixed && c !== primaryCol)

  const empty = !loading && rows.length === 0

  return (
    <div>
      {canCustomize && (
        <div className={clsx('relative flex justify-end mb-1', bare && 'px-3 pt-1')}>
          <button
            ref={btnRef}
            onClick={() => setOptMenu((v) => !v)}
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-brand-600 hover:bg-slate-50"
            title="Opzioni della tabella: colonne ed esportazione"
            aria-label="Opzioni della tabella"
            aria-haspopup="menu"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </svg>
          </button>
          {optMenu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setOptMenu(false)} />
              <div className={clsx('absolute right-0 top-full mt-1 w-64 bg-white border border-slate-200 rounded-lg shadow-lg py-1 text-sm z-40', bare && 'right-3')}>
                <button
                  onClick={() => {
                    const r = btnRef.current?.getBoundingClientRect()
                    setPanelAt({ x: (r?.right ?? 300) - 288, y: (r?.bottom ?? 0) + 4 })
                    setOptMenu(false)
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50"
                >
                  Colonne…
                </button>
                <button
                  onClick={() => {
                    setExportOpen(true)
                    setOptMenu(false)
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50"
                >
                  Esporta…
                </button>
                {extraItems?.map((it) => (
                  <button
                    key={it.label}
                    disabled={it.disabled}
                    onClick={() => {
                      setOptMenu(false)
                      void it.onClick()
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50 disabled:text-slate-300"
                  >
                    {it.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {canCustomize && exportOpen && (
        <ExportDialog
          onClose={() => setExportOpen(false)}
          pageRows={rows}
          allRows={exportList}
          visibleCols={visible.filter((c) => !c.fixed && c.exportValue)}
          allCols={movable.filter((c) => c.exportValue)}
          fileBase={exportName ?? tableId}
          fullExport={fullExport}
        />
      )}

      {canCustomize && menu && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault()
              setMenu(null)
            }}
          />
          <div
            className="fixed z-50 w-52 bg-white border border-slate-200 rounded-lg shadow-lg py-1 text-sm"
            style={{ left: Math.min(menu.x, window.innerWidth - 216), top: Math.min(menu.y, window.innerHeight - 100) }}
          >
            {(() => {
              const col = columns.find((c) => c.id === menu.colId)
              const canHide = !!col && !col.fixed && !col.primary
              return (
                <button
                  disabled={!canHide}
                  onClick={() => {
                    if (col) toggle(col.id)
                    setMenu(null)
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 disabled:text-slate-300 disabled:hover:bg-transparent"
                  title={canHide ? undefined : 'Questa colonna non si può nascondere'}
                >
                  Nascondi colonna{col ? ` «${col.label}»` : ''}
                </button>
              )
            })()}
            <button
              onClick={() => {
                setPanelAt({ x: menu.x, y: menu.y })
                setMenu(null)
              }}
              className="w-full text-left px-3 py-2 hover:bg-slate-50"
            >
              Mostra colonne…
            </button>
          </div>
        </>
      )}

      {canCustomize && panelAt && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setPanelAt(null)} />
          <div
            className="fixed w-72 max-w-[92vw] bg-white border border-slate-200 rounded-xl shadow-lg z-40 p-3"
            style={{ left: Math.max(8, Math.min(panelAt.x, window.innerWidth - 296)), top: Math.min(panelAt.y, window.innerHeight - 380) }}
          >
            <p className="text-xs text-slate-500 mb-2">
              Spunta le colonne da vedere e riordinale trascinandole. La scelta è solo tua.
            </p>
            <ul className="space-y-1 max-h-72 overflow-y-auto">
              {order.map((id) => {
                const c = movable.find((m) => m.id === id)!
                return (
                  <li
                    key={id}
                    draggable
                    onDragStart={() => (dragId.current = id)}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setOverId(id)
                    }}
                    onDragLeave={() => setOverId((o) => (o === id ? null : o))}
                    onDrop={() => {
                      if (dragId.current) moveTo(dragId.current, id)
                      dragId.current = null
                      setOverId(null)
                    }}
                    className={clsx(
                      'flex items-center gap-2 px-2 py-1.5 rounded-lg border text-sm',
                      overId === id ? 'border-brand-500 bg-brand-50' : 'border-slate-100'
                    )}
                  >
                    <span className="cursor-grab text-slate-300 select-none" aria-hidden>
                      ⋮⋮
                    </span>
                    <label className="flex-1 flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={!hidden.has(id) || !!c.primary}
                        disabled={!!c.primary}
                        onChange={() => toggle(id)}
                        className="accent-brand-600"
                      />
                      <span className="truncate">{c.label}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
            <button onClick={reset} className="mt-2 text-xs text-brand-600 hover:underline">
              Ripristina ordine e colonne predefiniti
            </button>
          </div>
        </>
      )}

      {/* Telefono: una scheda per riga */}
      <div className={clsx('md:hidden space-y-2', bare && 'p-3')}>
        {loading && <p className="text-center py-8 text-slate-400">Caricamento...</p>}
        {empty && <div className="text-center py-8 text-slate-400 text-sm">{emptyText}</div>}
        {rows.map((row) => (
          <div
            key={rowKey(row)}
            className={clsx(
              'bg-white border border-slate-200 rounded-xl p-3 shadow-sm',
              selectable && selected!.has(rowKey(row)) && 'ring-2 ring-brand-400',
              rowClassName?.(row)
            )}
          >
            <div className="flex items-start justify-between gap-2">
              {selectable && (
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-brand-600 shrink-0"
                  checked={selected!.has(rowKey(row))}
                  onChange={() => toggleOne(rowKey(row))}
                  aria-label="Seleziona"
                />
              )}
              <div className="min-w-0 flex-1 font-semibold">{primaryCol?.render(row)}</div>
              {actionCols.length > 0 && (
                <div className="shrink-0 flex items-center gap-3">{actionCols.map((c) => <span key={c.id}>{c.render(row)}</span>)}</div>
              )}
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
              {detailCols.map((c) => (
                <div key={c.id} className="min-w-0">
                  <dt className="text-[11px] uppercase tracking-wide text-slate-400">{c.label}</dt>
                  <dd className="text-slate-700">{c.render(row)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>

      {/* Schermi medi e grandi: tabella */}
      <div className={clsx('hidden md:block overflow-x-auto', !bare && 'bg-white rounded-xl border border-slate-200 shadow-sm')}>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              {selectable && (
                <th className="pl-3 py-2 w-8">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand-600"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label="Seleziona tutti in questa pagina"
                  />
                </th>
              )}
              {visible.map((c) => {
                const canDrag = !c.fixed && canCustomize
                return (
                  <th
                    key={c.id}
                    title={c.title}
                    draggable={canDrag}
                    onDragStart={() => (dragId.current = c.id)}
                    onDragOver={(e) => {
                      if (canDrag && dragId.current) {
                        e.preventDefault()
                        setOverId(c.id)
                      }
                    }}
                    onDragLeave={() => setOverId((o) => (o === c.id ? null : o))}
                    onDrop={() => {
                      if (canDrag && dragId.current) moveTo(dragId.current, c.id)
                      dragId.current = null
                      setOverId(null)
                    }}
                    onContextMenu={(e) => {
                      if (!canCustomize) return
                      e.preventDefault()
                      setMenu({ x: e.clientX, y: e.clientY, colId: c.id })
                    }}
                    onClick={() => {
                      if (c.sortKey) return onSort?.(c.sortKey)
                      if (localSort && (c.sortValue || c.exportValue)) {
                        if (lsKey === c.id) setLsDir((d) => (d === 'asc' ? 'desc' : 'asc'))
                        else {
                          setLsKey(c.id)
                          setLsDir('asc')
                        }
                      }
                    }}
                    className={clsx(
                      'px-3 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap select-none',
                      ALIGN[c.align ?? 'left'],
                      (c.sortKey || (localSort && (c.sortValue || c.exportValue))) && 'cursor-pointer hover:text-brand-600',
                      canDrag && 'cursor-grab',
                      overId === c.id && 'bg-brand-50'
                    )}
                  >
                    {c.label}
                    {(c.sortKey && sortKey === c.sortKey) || (localSort && !c.sortKey && lsKey === c.id) ? ((c.sortKey ? sortDir : lsDir) === 'asc' ? <ChevronUpIcon className="inline w-3 h-3 ml-0.5" /> : <ChevronDownIcon className="inline w-3 h-3 ml-0.5" />) : null}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={visible.length + (selectable ? 1 : 0)} className="text-center py-8 text-slate-400">
                  Caricamento...
                </td>
              </tr>
            )}
            {empty && (
              <tr>
                <td colSpan={visible.length + (selectable ? 1 : 0)} className="text-center py-8 text-slate-400">
                  {emptyText}
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                className={clsx(
                  'border-b border-slate-100 hover:bg-slate-50',
                  selectable && selected!.has(rowKey(row)) && 'bg-brand-50/60',
                  rowClassName?.(row)
                )}
              >
                {selectable && (
                  <td className="pl-3 py-2 w-8">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand-600"
                      checked={selected!.has(rowKey(row))}
                      onChange={() => toggleOne(rowKey(row))}
                      aria-label="Seleziona"
                    />
                  </td>
                )}
                {visible.map((c) => (
                  <td key={c.id} className={clsx('px-3 py-2', ALIGN[c.align ?? 'left'], c.tdClassName)}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// true solo su schermo largo (desktop): li' si puo' usare mouse, tasto destro e trascinamento
function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px) and (pointer: fine)')
    const update = () => setDesktop(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return desktop
}

// Popup di esportazione: formato, righe, colonne e intestazioni. Tutto nel browser, nessun dato passa dal server.
function ExportDialog<T>({
  onClose,
  pageRows,
  allRows,
  visibleCols,
  allCols,
  fileBase,
  fullExport
}: {
  onClose: () => void
  pageRows: T[]
  allRows: T[]
  visibleCols: Column<T>[]
  allCols: Column<T>[]
  fileBase: string
  fullExport?: { label: string; run: () => Promise<void> }
}) {
  const [what, setWhat] = useState<'view' | 'full'>('view')
  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx')
  const [rowsScope, setRowsScope] = useState<'all' | 'page'>('all')
  const [colsScope, setColsScope] = useState<'visible' | 'all'>('visible')
  const [header, setHeader] = useState(true)
  const [separator, setSeparator] = useState<';' | ','>(';')
  const [busy, setBusy] = useState(false)

  const cols = colsScope === 'visible' ? visibleCols : allCols
  const data = rowsScope === 'all' ? allRows : pageRows

  async function run() {
    setBusy(true)
    if (what === 'full' && fullExport) {
      try {
        await fullExport.run()
      } finally {
        setBusy(false)
      }
      onClose()
      return
    }
    const stamp = new Date().toISOString().slice(0, 10)
    const table: (string | number)[][] = data.map((row) => cols.map((c) => c.exportValue!(row) ?? ''))
    if (header) table.unshift(cols.map((c) => c.label))

    if (format === 'xlsx') {
      const XLSX = await import('xlsx')
      const ws = XLSX.utils.aoa_to_sheet(table)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Dati')
      XLSX.writeFile(wb, `${fileBase}-${stamp}.xlsx`)
    } else {
      const esc = (v: string | number) => {
        const t = String(v)
        return t.includes(separator) || /["\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
      }
      // BOM iniziale: Excel riconosce cosi' l'UTF-8 (accenti corretti)
      const csv = '\uFEFF' + table.map((r) => r.map(esc).join(separator)).join('\r\n')
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `${fileBase}-${stamp}.csv`
      a.click()
      URL.revokeObjectURL(url)
    }
    setBusy(false)
    onClose()
  }

  const radio = 'accent-brand-600'
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-slate-800 mb-4">Esporta tabella</h2>

        {fullExport && (
          <fieldset className="mb-4">
            <legend className="text-xs font-semibold text-slate-500 uppercase mb-1">Cosa esportare</legend>
            <label className="flex items-center gap-2 text-sm py-0.5">
              <input type="radio" className={radio} checked={what === 'view'} onChange={() => setWhat('view')} />
              La vista attuale (filtri e colonne a tua scelta)
            </label>
            <label className="flex items-center gap-2 text-sm py-0.5">
              <input type="radio" className={radio} checked={what === 'full'} onChange={() => setWhat('full')} />
              {fullExport.label}
            </label>
          </fieldset>
        )}

        {what === 'full' && fullExport ? (
          <p className="text-sm text-slate-500 mb-5">
            L&apos;esportazione completa ignora filtri e colonne scelte e produce un file Excel con tutti i dati.
          </p>
        ) : (
          <>

        <fieldset className="mb-4">
          <legend className="text-xs font-semibold text-slate-500 uppercase mb-1">Formato</legend>
          <label className="flex items-center gap-2 text-sm py-0.5">
            <input type="radio" className={radio} checked={format === 'xlsx'} onChange={() => setFormat('xlsx')} />
            Excel (.xlsx)
          </label>
          <label className="flex items-center gap-2 text-sm py-0.5">
            <input type="radio" className={radio} checked={format === 'csv'} onChange={() => setFormat('csv')} />
            CSV (testo, apribile anche da Excel)
          </label>
          {format === 'csv' && (
            <label className="flex items-center gap-2 text-sm mt-1 ml-6 text-slate-600">
              Separatore
              <select
                value={separator}
                onChange={(e) => setSeparator(e.target.value as ';' | ',')}
                className="border border-slate-200 rounded px-2 py-1 text-sm"
              >
                <option value=";">Punto e virgola (Excel in italiano)</option>
                <option value=",">Virgola</option>
              </select>
            </label>
          )}
        </fieldset>

        <fieldset className="mb-4">
          <legend className="text-xs font-semibold text-slate-500 uppercase mb-1">Righe</legend>
          <label className="flex items-center gap-2 text-sm py-0.5">
            <input type="radio" className={radio} checked={rowsScope === 'all'} onChange={() => setRowsScope('all')} />
            Tutte quelle filtrate ({allRows.length})
          </label>
          <label className="flex items-center gap-2 text-sm py-0.5">
            <input type="radio" className={radio} checked={rowsScope === 'page'} onChange={() => setRowsScope('page')} />
            Solo quelle della pagina visibile ({pageRows.length})
          </label>
        </fieldset>

        <fieldset className="mb-4">
          <legend className="text-xs font-semibold text-slate-500 uppercase mb-1">Colonne</legend>
          <label className="flex items-center gap-2 text-sm py-0.5">
            <input type="radio" className={radio} checked={colsScope === 'visible'} onChange={() => setColsScope('visible')} />
            Quelle che vedo ({visibleCols.length})
          </label>
          <label className="flex items-center gap-2 text-sm py-0.5">
            <input type="radio" className={radio} checked={colsScope === 'all'} onChange={() => setColsScope('all')} />
            Tutte, anche quelle nascoste ({allCols.length})
          </label>
        </fieldset>

        <label className="flex items-center gap-2 text-sm mb-5">
          <input type="checkbox" className={radio} checked={header} onChange={(e) => setHeader(e.target.checked)} />
          Includi la riga con i nomi delle colonne
        </label>
          </>
        )}

        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100">
            Annulla
          </button>
          <button
            onClick={run}
            disabled={busy || (what === 'view' && (cols.length === 0 || data.length === 0))}
            className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
          >
            {busy ? 'Esportazione...' : 'Esporta'}
          </button>
        </div>
      </div>
    </div>
  )
}
