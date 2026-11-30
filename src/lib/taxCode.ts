// Codice fiscale italiano delle persone fisiche: 16 caratteri. Controllo del formato (con le sostituzioni per omocodia)
// e della cifra di controllo.
const FORMAT = /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/

const ODD: Record<string, number> = {
  '0': 1, '1': 0, '2': 5, '3': 7, '4': 9, '5': 13, '6': 15, '7': 17, '8': 19, '9': 21,
  A: 1, B: 0, C: 5, D: 7, E: 9, F: 13, G: 15, H: 17, I: 19, J: 21, K: 2, L: 4, M: 18, N: 20, O: 11,
  P: 3, Q: 6, R: 8, S: 12, T: 14, U: 16, V: 10, W: 22, X: 25, Y: 24, Z: 23
}

function evenValue(c: string): number {
  return /\d/.test(c) ? Number(c) : c.charCodeAt(0) - 65
}

export function normalizeTaxCode(v: string): string {
  return v.replace(/\s+/g, '').toUpperCase()
}

// Restituisce un messaggio d'errore, oppure null se il codice e' valido (o vuoto: il campo e' facoltativo).
export function validateTaxCode(input: string | null | undefined): string | null {
  const v = normalizeTaxCode(input ?? '')
  if (!v) return null
  if (v.length !== 16 || !FORMAT.test(v)) return 'Codice fiscale non valido: sono 16 caratteri (6 lettere, 2 cifre, 1 lettera, 2 cifre, 1 lettera, 3 cifre, 1 lettera)'
  let sum = 0
  for (let i = 0; i < 15; i++) sum += i % 2 === 0 ? ODD[v[i]] : evenValue(v[i])
  if (String.fromCharCode(65 + (sum % 26)) !== v[15]) return 'Codice fiscale non valido: la lettera di controllo non corrisponde'
  return null
}
