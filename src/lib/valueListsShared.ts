// Liste valori: tipi e funzioni condivise tra server e browser (nessuna dipendenza da Prisma).

export const LANGUAGE_CATALOG: { code: string; name: string }[] = [
  { code: 'it', name: 'Italiano' },
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'es', name: 'Español' }
]

export interface ValueListSettings {
  languages: string[] // lingue attive (la prima e' quella predefinita)
  defaultLang: string
}

export const DEFAULT_VALUE_LIST_SETTINGS: ValueListSettings = { languages: ['it'], defaultLang: 'it' }

export interface ValueItemDTO {
  id: string
  code: string
  position: number
  active: boolean
  label: string // nella lingua richiesta, con ripiego sulla predefinita e poi sul codice
  labels: Record<string, string> // tutte le lingue (solo per l'amministrazione)
  usage?: number // quanti record la usano (solo per l'amministrazione)
}

export interface ValueListDTO {
  id: string
  key: string
  name: string
  description: string | null
  isSystem: boolean
  itemCount: number
}

// Etichetta di una voce: lingua richiesta, poi quella predefinita, poi il codice.
export function pickLabel(labels: { lang: string; label: string }[], code: string, lang: string, defaultLang: string): string {
  return labels.find((l) => l.lang === lang)?.label || labels.find((l) => l.lang === defaultLang)?.label || labels[0]?.label || code
}

export function normalizeListKey(v: unknown): string {
  return typeof v === 'string' ? v.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) : ''
}
