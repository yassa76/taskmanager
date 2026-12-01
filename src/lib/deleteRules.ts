import type { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { canDeleteRecord } from './permissions'
import { canEditContact, contactInclude } from './contacts'
import { logActivity } from './activityLog'
import { DELETE_RULES, defaultDeleteRules, type DeleteRules } from './deleteRulesShared'
import type { Visibility } from './visibility'

const SETTING_KEY = 'delete_rules'

export async function getDeleteRules(): Promise<DeleteRules> {
  const out = defaultDeleteRules()
  const row = await prisma.appSetting.findUnique({ where: { key: SETTING_KEY } }).catch(() => null)
  if (!row) return out
  try {
    const saved = JSON.parse(row.value)
    for (const def of DELETE_RULES) if (def.options.includes(saved?.[def.key])) out[def.key] = saved[def.key]
  } catch {
    /* impostazione illeggibile: valgono i comportamenti di prima */
  }
  return out
}

export async function saveDeleteRule(key: string, value: string): Promise<string | null> {
  const def = DELETE_RULES.find((r) => r.key === key)
  if (!def) return 'Regola sconosciuta'
  if (!(def.options as string[]).includes(value)) return 'Scelta non valida per questa coppia'
  const rules = await getDeleteRules()
  rules[key] = value as DeleteRules[string]
  await prisma.appSetting.upsert({ where: { key: SETTING_KEY }, update: { value: JSON.stringify(rules) }, create: { key: SETTING_KEY, value: JSON.stringify(rules) } })
  return null
}

// Esito del controllo prima di un'eliminazione: o un errore da restituire, o i passi da eseguire nella stessa transazione
// del padre e le righe di registro da scrivere dopo.
export interface DeletePlan {
  error?: string
  status?: number
  run: (tx: Prisma.TransactionClient) => Promise<void>
  afterLog: { entityType: 'task' | 'subtask' | 'contact'; entityId: string; entityLabel: string }[]
}

const noop = async () => {}
const fail = (error: string, status: number): DeletePlan => ({ error, status, run: noop, afterLog: [] })
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export async function logPlan(plan: DeletePlan, userId: string | null) {
  for (const l of plan.afterLog) await logActivity({ ...l, action: 'eliminato', userId })
}

// Eliminare un cliente: cosa fare di task e contatti.
export async function planClientDelete(session: any, vis: Visibility, clientId: string): Promise<DeletePlan> {
  const rules = await getDeleteRules()
  const [tasks, contacts] = await Promise.all([
    prisma.task.findMany({ where: { clientId }, select: { id: true, title: true, ownerId: true, subtasks: { select: { id: true, title: true, ownerId: true } } } }),
    prisma.contact.findMany({ where: { clientId }, include: contactInclude })
  ])
  const afterLog: DeletePlan['afterLog'] = []
  const steps: ((tx: Prisma.TransactionClient) => Promise<void>)[] = []

  if (tasks.length > 0) {
    const rule = rules['client.tasks']
    if (rule === 'block') {
      return fail(`Non puoi eliminare questo cliente: ha ${plural(tasks.length, 'task associato', 'task associati')} (anche completati o annullati). Imposta lo stato su "Inattivo" invece, per non perdere lo storico, oppure cambia la regola in Admin > Regole di cancellazione.`, 409)
    }
    if (rule === 'cascade') {
      const subs = tasks.flatMap((t) => t.subtasks)
      if (tasks.some((t) => !canDeleteRecord(session, t.ownerId)) || subs.some((s) => !canDeleteRecord(session, s.ownerId, 'subtask'))) {
        return fail('Eliminando il cliente si eliminerebbero anche task o sub-task che non hai il permesso di eliminare', 403)
      }
      steps.push(async (tx) => void (await tx.task.deleteMany({ where: { clientId } })))
      tasks.forEach((t) => afterLog.push({ entityType: 'task', entityId: t.id, entityLabel: t.title }))
      subs.forEach((s) => afterLog.push({ entityType: 'subtask', entityId: s.id, entityLabel: s.title }))
    } else {
      steps.push(async (tx) => void (await tx.task.updateMany({ where: { clientId }, data: { clientId: null, projectId: null } })))
    }
  }

  if (contacts.length > 0) {
    const rule = rules['client.contacts']
    if (rule === 'block') {
      return fail(`Non puoi eliminare questo cliente: ha ${plural(contacts.length, 'contatto', 'contatti')}. Elimina o sposta prima i contatti, oppure cambia la regola in Admin > Regole di cancellazione.`, 409)
    }
    if (rule === 'cascade') {
      if (contacts.some((c) => !canEditContact(session, vis, c, 'delete'))) {
        return fail('Eliminando il cliente si eliminerebbero anche contatti che non hai il permesso di eliminare', 403)
      }
      steps.push(async (tx) => void (await tx.contact.deleteMany({ where: { clientId } })))
      contacts.forEach((c) => afterLog.push({ entityType: 'contact', entityId: c.id, entityLabel: `${c.firstName} ${c.lastName}` }))
    } else {
      steps.push(async (tx) => void (await tx.contact.updateMany({ where: { clientId }, data: { clientId: null, isPrimary: false } })))
    }
  }

  return {
    run: async (tx) => {
      for (const s of steps) await s(tx)
    },
    afterLog
  }
}

// Eliminare un task: cosa fare dei sub-task.
export async function planTaskDelete(session: any, taskId: string): Promise<DeletePlan> {
  const rules = await getDeleteRules()
  const subs = await prisma.subtask.findMany({ where: { taskId }, select: { id: true, title: true, ownerId: true } })
  if (subs.length === 0) return { run: noop, afterLog: [] }
  if (rules['task.subtasks'] === 'block') {
    return fail(`Non puoi eliminare questo task: ha ${plural(subs.length, 'sotto-task', 'sotto-task')} (anche completati o annullati). Imposta lo stato del task su "Annullato" invece, per non perdere lo storico, oppure cambia la regola in Admin > Regole di cancellazione.`, 409)
  }
  if (subs.some((s) => !canDeleteRecord(session, s.ownerId, 'subtask'))) {
    return fail('Eliminando il task si eliminerebbero anche sub-task che non hai il permesso di eliminare', 403)
  }
  return {
    run: async (tx) => void (await tx.subtask.deleteMany({ where: { taskId } })),
    afterLog: subs.map((s) => ({ entityType: 'subtask' as const, entityId: s.id, entityLabel: s.title }))
  }
}

// Eliminare un contatto: i task e sub-task collegati restano (senza contatto) oppure bloccano l'eliminazione.
export async function planContactDelete(contactId: string): Promise<DeletePlan> {
  const rules = await getDeleteRules()
  if (rules['contact.tasks'] !== 'block') return { run: noop, afterLog: [] }
  const [tasks, subtasks] = await Promise.all([prisma.task.count({ where: { contactId } }), prisma.subtask.count({ where: { contactId } })])
  if (tasks + subtasks > 0) {
    return fail(`Non puoi eliminare questo contatto: è collegato a ${plural(tasks, 'task', 'task')} e ${plural(subtasks, 'sub-task', 'sub-task')}. Imposta lo stato su "Inattivo" invece, oppure cambia la regola in Admin > Regole di cancellazione.`, 409)
  }
  return { run: noop, afterLog: [] }
}
