import type { Prisma } from '@prisma/client'
import type { Visibility } from './visibility'

// Registro delle regole di visibilita': UNICA definizione, per oggetto, di "cosa vede una persona".
// Task e sub-task seguono il ruolo (proprietari visibili); i clienti si vedono tutti o solo se collegati;
// i contatti seguono la modalita' scelta nel ruolo (come il cliente | tutti | creati da me).
// Per aggiungere un oggetto: una voce qui e il nome del suo modello in MODEL_OF (visibility.ts).
// Nessuna dipendenza da Prisma a runtime, cosi' le regole si possono verificare da sole.
export type VisibleObject = 'task' | 'subtask' | 'client' | 'contact'

interface Rule {
  /** filtro Prisma dei record visibili */
  where: (v: Visibility) => any
  /** true quando la persona vede tutto: non serve nemmeno interrogare il database per un singolo record */
  unrestricted: (v: Visibility) => boolean
}

// Un task e' visibile se e' di una persona visibile, se lo ho creato io, o se ho un sub-task al suo interno.
function taskWhere(v: Visibility): Prisma.TaskWhereInput {
  if (v.all) return {}
  return {
    OR: [{ ownerId: { in: v.ownerIds } }, { createdById: v.userId }, { subtasks: { some: { ownerId: { in: v.ownerIds } } } }]
  }
}

// Un sub-task e' visibile se e' di una persona visibile, se il task padre e' di una persona visibile, o se l'ho creato io.
function subtaskWhere(v: Visibility): Prisma.SubtaskWhereInput {
  if (v.all) return {}
  return {
    OR: [{ ownerId: { in: v.ownerIds } }, { task: { ownerId: { in: v.ownerIds } } }, { createdById: v.userId }]
  }
}

// STESSA regola dei sub-task, valutata in memoria (per i sub-task di un task gia' caricato). Deve restare identica a
// subtaskWhere: stanno una accanto all'altra proprio per questo.
export function subtaskVisible(v: Visibility, s: { ownerId?: string; owner?: { id: string }; createdById?: string | null }, taskOwnerId: string): boolean {
  if (v.all) return true
  const ownerId = s.ownerId ?? s.owner?.id
  return (!!ownerId && v.ownerIds.includes(ownerId)) || v.ownerIds.includes(taskOwnerId) || (!!s.createdById && s.createdById === v.userId)
}

// Un cliente e' visibile a tutti oppure, in modalita' "collegati", se e' mio o ha almeno un task visibile.
function clientWhere(v: Visibility): Prisma.ClientWhereInput {
  if (v.clientAll) return {}
  return {
    OR: [{ ownerId: { in: v.ownerIds } }, { createdById: v.userId }, { tasks: { some: taskWhere(v) } }]
  }
}

// Contatti: "all" = tutti; "mine" = creati dalla persona; "parent" = si vede il contatto se si vede il suo cliente
// (quelli senza cliente solo a chi li ha creati).
function contactWhere(v: Visibility): Prisma.ContactWhereInput {
  if (v.contactMode === 'all') return {}
  if (v.contactMode === 'mine') return { createdById: v.userId }
  if (v.clientAll) return {}
  return { OR: [{ client: clientWhere(v) }, { clientId: null, createdById: v.userId }] }
}

export const RULES: Record<VisibleObject, Rule> = {
  task: { where: taskWhere, unrestricted: (v) => v.all },
  subtask: { where: subtaskWhere, unrestricted: (v) => v.all },
  client: { where: clientWhere, unrestricted: (v) => v.clientAll },
  contact: { where: contactWhere, unrestricted: (v) => v.contactMode === 'all' }
}
