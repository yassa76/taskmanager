// Regole di cancellazione: cosa succede ai "figli" quando si elimina il "padre". Tipi e definizioni condivisi (browser e server).

export type DeleteAction = 'cascade' | 'detach' | 'block'

export const DELETE_ACTION_LABELS: Record<DeleteAction, string> = {
  cascade: 'Elimina anche i figli',
  detach: 'Tieni i figli e togli il riferimento al padre',
  block: 'Blocca l’eliminazione finché ci sono figli'
}

export interface DeleteRuleDef {
  key: string
  parent: string
  child: string
  options: DeleteAction[] // quelle che hanno senso per la coppia
  default: DeleteAction // il comportamento di prima: non cambia finche' l'amministratore non sceglie altro
  note?: string
}

export const DELETE_RULES: DeleteRuleDef[] = [
  { key: 'client.contacts', parent: 'Cliente', child: 'Contatti', options: ['cascade', 'detach', 'block'], default: 'cascade', note: 'Un contatto può esistere anche senza cliente.' },
  { key: 'client.tasks', parent: 'Cliente', child: 'Task', options: ['cascade', 'detach', 'block'], default: 'block', note: 'Eliminando i task si eliminano anche i loro sub-task. Un task può esistere anche senza cliente.' },
  { key: 'task.subtasks', parent: 'Task', child: 'Sub-task', options: ['cascade', 'block'], default: 'block', note: 'Un sub-task non ha senso senza il suo task: non si può "staccare".' },
  { key: 'contact.tasks', parent: 'Contatto', child: 'Task e sub-task collegati', options: ['detach', 'block'], default: 'detach', note: 'I task e i sub-task non si eliminano mai insieme a un contatto.' }
]

export type DeleteRules = Record<string, DeleteAction>

export function defaultDeleteRules(): DeleteRules {
  return Object.fromEntries(DELETE_RULES.map((r) => [r.key, r.default]))
}
