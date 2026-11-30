import clsx from 'clsx'
import { formatDate } from '@/lib/formatDate'

// UNICO modo di mostrare una data: stesso carattere (cifre a larghezza fissa), stesso colore, stesso trattino se manca.
// `overdue` = scaduta (rosso grassetto); `plain` = eredita il colore del testo che la circonda (es. "Creato il ...").
export default function DateText({ value, overdue, plain, className }: { value: string | null | undefined; overdue?: boolean; plain?: boolean; className?: string }) {
  if (!value) return <span className="text-slate-300">—</span>
  return <span className={clsx('tabular-nums whitespace-nowrap', overdue ? 'text-red-600 font-semibold' : !plain && 'text-slate-700', className)}>{formatDate(value)}</span>
}
