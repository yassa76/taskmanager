import { prisma } from './prisma'
import { DEFAULT_VALUE_LIST_SETTINGS, LANGUAGE_CATALOG, pickLabel, type ValueItemDTO, type ValueListSettings } from './valueListsShared'

const SETTING_KEY = 'value_list_languages'

export async function getValueListSettings(): Promise<ValueListSettings> {
  const row = await prisma.appSetting.findUnique({ where: { key: SETTING_KEY } }).catch(() => null)
  if (!row) return DEFAULT_VALUE_LIST_SETTINGS
  try {
    const v = JSON.parse(row.value)
    const known = new Set(LANGUAGE_CATALOG.map((l) => l.code))
    const languages = Array.isArray(v.languages) ? v.languages.filter((c: unknown) => typeof c === 'string' && known.has(c)) : []
    if (languages.length === 0) return DEFAULT_VALUE_LIST_SETTINGS
    return { languages, defaultLang: languages.includes(v.defaultLang) ? v.defaultLang : languages[0] }
  } catch {
    return DEFAULT_VALUE_LIST_SETTINGS
  }
}

export async function saveValueListSettings(s: ValueListSettings) {
  await prisma.appSetting.upsert({ where: { key: SETTING_KEY }, update: { value: JSON.stringify(s) }, create: { key: SETTING_KEY, value: JSON.stringify(s) } })
}

// UN SOLO MODELLO per tutti i campi con tendina: il campo salva l'id della voce (collegamento con ON DELETE SET NULL).
// Per collegare un campo a una lista basta una riga qui: lista -> campi (anche piu' di uno) che la usano.
// Serve a contare gli usi (una voce in uso non si elimina, si disattiva) e a controllare i valori ricevuti.
export const PICKLIST_FIELDS: Record<string, { model: 'contact' | 'client'; field: string }[]> = {
  contact_role: [{ model: 'contact', field: 'roleId' }],
  client_industry: [{ model: 'client', field: 'industryId' }]
}

export async function itemUsage(listKey: string, item: { id: string }): Promise<number> {
  const fields = PICKLIST_FIELDS[listKey] ?? []
  const counts = await Promise.all(fields.map((f) => (prisma as any)[f.model].count({ where: { [f.field]: item.id } }) as Promise<number>))
  return counts.reduce((a, b) => a + b, 0)
}

const itemInclude = { labels: true } as const

// Le voci di una lista, gia' con l'etichetta nella lingua richiesta. `all`: anche le disattivate, con i dati per l'amministrazione.
export async function loadItems(listKey: string, opts: { lang?: string; all?: boolean; inactive?: boolean } = {}): Promise<ValueItemDTO[] | null> {
  const list = await prisma.valueList.findUnique({ where: { key: listKey } })
  if (!list) return null
  const settings = await getValueListSettings()
  const lang = opts.lang && settings.languages.includes(opts.lang) ? opts.lang : settings.defaultLang
  const rows = await prisma.valueListItem.findMany({
    where: { listId: list.id, ...(opts.all || opts.inactive ? {} : { active: true }) },
    include: itemInclude,
    orderBy: [{ position: 'asc' }, { code: 'asc' }]
  })
  return Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      code: r.code,
      position: r.position,
      active: r.active,
      label: pickLabel(r.labels, r.code, lang, settings.defaultLang),
      labels: opts.all ? Object.fromEntries(r.labels.map((l) => [l.lang, l.label])) : {},
      usage: opts.all ? await itemUsage(listKey, r) : undefined
    }))
  )
}

// Etichetta di una voce nella lingua predefinita (per i testi che il server compone, es. DTO dei contatti).
export function labelOfItem(item: { code: string; labels: { lang: string; label: string }[] } | null | undefined, defaultLang = 'it'): string | null {
  if (!item) return null
  return pickLabel(item.labels, item.code, defaultLang, defaultLang)
}

// La voce (id) appartiene a questa lista? Con `activeOnly` deve anche essere attiva (per scegliere un valore nuovo).
export async function isItemOfList(listKey: string, id: string, opts: { activeOnly?: boolean } = {}): Promise<boolean> {
  return !!(await prisma.valueListItem.findFirst({
    where: { id, list: { key: listKey }, ...(opts.activeOnly ? { active: true } : {}) },
    select: { id: true }
  }))
}
