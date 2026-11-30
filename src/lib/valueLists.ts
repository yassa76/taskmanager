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

// Quanti record usano una voce: serve a non eliminare voci in uso (si disattivano). Una riga per ogni lista collegata a un campo.
const USAGE: Record<string, (item: { id: string; code: string }) => Promise<number>> = {
  contact_role: (i) => prisma.contact.count({ where: { roleId: i.id } }),
  client_industry: (i) => prisma.client.count({ where: { industry: i.code } })
}

export async function itemUsage(listKey: string, item: { id: string; code: string }): Promise<number> {
  const fn = USAGE[listKey]
  return fn ? fn(item) : 0
}

const itemInclude = { labels: true } as const

// Le voci di una lista, gia' con l'etichetta nella lingua richiesta. `all`: anche le disattivate, con i dati per l'amministrazione.
export async function loadItems(listKey: string, opts: { lang?: string; all?: boolean } = {}): Promise<ValueItemDTO[] | null> {
  const list = await prisma.valueList.findUnique({ where: { key: listKey } })
  if (!list) return null
  const settings = await getValueListSettings()
  const lang = opts.lang && settings.languages.includes(opts.lang) ? opts.lang : settings.defaultLang
  const rows = await prisma.valueListItem.findMany({
    where: { listId: list.id, ...(opts.all ? {} : { active: true }) },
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

// La voce e' valida per questa lista e attiva?
export async function isActiveItemCode(listKey: string, code: string): Promise<boolean> {
  const list = await prisma.valueList.findUnique({ where: { key: listKey } })
  if (!list) return true // lista assente: nessun controllo
  return !!(await prisma.valueListItem.findFirst({ where: { listId: list.id, code, active: true } }))
}

// La voce e' una voce della lista dei ruoli dei contatti?
export async function isContactRoleItem(id: string): Promise<boolean> {
  return !!(await prisma.valueListItem.findFirst({ where: { id, list: { key: 'contact_role' } }, select: { id: true } }))
}
