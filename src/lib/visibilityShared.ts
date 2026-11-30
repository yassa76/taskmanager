// Opzioni di visibilita' dei ruoli aziendali (condivise tra server e browser).

export type TaskVisibility = 'own' | 'own_and_below' | 'all'
export type ClientVisibility = 'all' | 'related'

export const TASK_VISIBILITY_LABELS: Record<TaskVisibility, string> = {
  own: 'Solo i propri',
  own_and_below: 'I propri e quelli dei ruoli sottostanti',
  all: 'Tutti'
}

export const CLIENT_VISIBILITY_LABELS: Record<ClientVisibility, string> = {
  all: 'Tutti i clienti',
  related: 'Solo i clienti dove ha task o che possiede'
}

export function isTaskVisibility(v: unknown): v is TaskVisibility {
  return v === 'own' || v === 'own_and_below' || v === 'all'
}
export function isClientVisibility(v: unknown): v is ClientVisibility {
  return v === 'all' || v === 'related'
}

// Registro della visibilita': per ogni oggetto si dichiara COME si decide chi lo vede.
//  - per proprietario/gerarchia (task), per elenco (clienti);
//  - "parent": segue il record genitore (un contatto si vede se si vede il suo cliente);
//  - "all": lo vedono tutti, senza filtri; "mine": vedo solo quelli che ho creato io.
// Per aggiungere un oggetto con la stessa logica basta una riga in VISIBILITY_OBJECTS.
export type ContactVisibility = 'parent' | 'all' | 'mine'

export const CONTACT_VISIBILITY_LABELS: Record<ContactVisibility, string> = {
  parent: 'Come il cliente (chi vede il cliente vede i contatti)',
  all: 'Tutti i contatti',
  mine: 'Solo i contatti creati da lui/lei'
}

export function isContactVisibility(v: unknown): v is ContactVisibility {
  return v === 'parent' || v === 'all' || v === 'mine'
}

export interface VisibilityObjectDef {
  key: 'contact'
  label: string
  parent: 'client'
  modes: ContactVisibility[]
  default: ContactVisibility
}

export const VISIBILITY_OBJECTS: VisibilityObjectDef[] = [
  { key: 'contact', label: 'Contatti', parent: 'client', modes: ['parent', 'all', 'mine'], default: 'parent' }
]
