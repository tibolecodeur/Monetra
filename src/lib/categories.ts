import type { Account, AccountType, CategoryId, Transaction } from './types'

export interface Category {
  id: CategoryId
  label: string
}

export const EXPENSE_CATEGORIES: Category[] = [
  { id: 'logement', label: 'Logement' },
  { id: 'courses', label: 'Courses' },
  { id: 'resto', label: 'Resto' },
  { id: 'abonnements', label: 'Abonnements' },
  { id: 'loisirs', label: 'Loisirs' },
  { id: 'epargne', label: 'Épargne' },
  { id: 'divers', label: 'Divers' },
]

export const INCOME_CATEGORY: Category = { id: 'revenu', label: 'Revenu' }

export const TRANSFER_CATEGORY: Category = { id: 'virement', label: 'Virement' }

const BY_ID = new Map<CategoryId, Category>(
  [...EXPENSE_CATEGORIES, INCOME_CATEGORY, TRANSFER_CATEGORY].map((c) => [c.id, c]),
)

export function getCategory(id: CategoryId): Category {
  return BY_ID.get(id) ?? EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1]
}

/**
 * Mettre de côté (compte courant → livret, PEL…) compte comme de l'épargne : cet argent n'est plus disponible
 * pour vivre. Tout autre virement ne fait que déplacer de l'argent.
 */
export function transferCategory(from: AccountType, to: AccountType): CategoryId {
  return from === 'courant' && to !== 'courant' ? 'epargne' : 'virement'
}

/** Effet d'un virement sur le reste à vivre, dit dans les formulaires. */
export const TRANSFER_HINTS = {
  epargne: 'Compté comme épargne : votre reste à vivre baisse, pas le total de vos comptes.',
  neutre: "Déplace l'argent d'un compte à l'autre, sans toucher à votre reste à vivre.",
}

/** Comptes d'arrivée possibles depuis `fromId`, et celui retenu : d'office quand il n'y en a qu'un. */
export function resolveTransfer(accounts: Account[], fromId: string, toId: string | null) {
  const from = accounts.find((a) => a.id === fromId)
  const destinations = accounts.filter((a) => a.id !== fromId)
  const to = destinations.find((a) => a.id === toId) ?? (destinations.length === 1 ? destinations[0] : undefined)
  return { destinations, to, categorie: from && to ? transferCategory(from.type, to.type) : null }
}

/** Virement qui ne compte ni comme un revenu ni comme une dépense. */
export function isNeutral(t: Pick<Transaction, 'type' | 'categorie'>): boolean {
  return t.type === 'virement' && t.categorie !== 'epargne'
}

export const ACCOUNT_TYPES: { id: AccountType; label: string }[] = [
  { id: 'courant', label: 'Compte courant' },
  { id: 'livret', label: 'Livret' },
  { id: 'pel', label: 'PEL' },
  { id: 'per', label: 'PER' },
  { id: 'assurance-vie', label: 'Assurance-vie' },
  { id: 'parts-sociales', label: 'Parts sociales' },
]

export function accountTypeLabel(type: AccountType): string {
  return ACCOUNT_TYPES.find((t) => t.id === type)?.label ?? type
}
