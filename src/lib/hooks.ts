import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { monthBounds, type MonthKey } from './dates'
import type { Account, Recurring, Transaction } from './types'

export function useAccounts(): Account[] | undefined {
  return useLiveQuery(() => db.accounts.toArray().then((list) => list.sort((a, b) => a.nom.localeCompare(b.nom))))
}

export function useRecurring(): Recurring[] | undefined {
  return useLiveQuery(() => db.recurring.toArray())
}

/** Plus récente d'abord ; dans une même journée, la dernière saisie d'abord. */
export function byNewest(a: Transaction, b: Transaction): number {
  return b.date.localeCompare(a.date) || (b.creeLe ?? '').localeCompare(a.creeLe ?? '')
}

/** Transactions du mois, de la plus récente à la plus ancienne. */
export function useMonthTransactions(month: MonthKey): Transaction[] | undefined {
  return useLiveQuery(() => {
    const [start, end] = monthBounds(month)
    return db.transactions.where('date').between(start, end, true, true).toArray().then((list) => list.sort(byNewest))
  }, [month])
}

/** Noms des comptes, uniquement si plusieurs comptes apparaissent dans `items`. */
export function accountLabels(accounts: Account[] | undefined, items: { compteId: string; versCompteId?: string }[] | undefined) {
  const used = new Set(items?.flatMap((i) => (i.versCompteId ? [i.compteId, i.versCompteId] : [i.compteId])))
  const names = new Map<string, string>()
  if (used.size > 1) for (const a of accounts ?? []) names.set(a.id, a.nom)
  return names
}

/** Compte d'une opération ; « Compte courant → Livret A » pour un virement. */
export function accountPath(t: Pick<Transaction, 'type' | 'compteId' | 'versCompteId'>, names: Map<string, string>): string | undefined {
  const from = names.get(t.compteId)
  if (t.type !== 'virement') return from
  return `${from ?? 'Compte supprimé'} → ${names.get(t.versCompteId ?? '') ?? 'Compte supprimé'}`
}
