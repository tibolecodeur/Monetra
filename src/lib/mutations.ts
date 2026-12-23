import { db } from './db'
import { round2 } from './format'
import { uid } from './uid'
import type { Account, Recurring, Transaction } from './types'

/** Répercute une opération sur les soldes (`direction` à −1 pour l'annuler). Un virement touche ses deux comptes. */
export async function applyToBalances(t: Omit<Transaction, 'id' | 'date' | 'note'>, direction: 1 | -1) {
  if (t.type === 'virement') {
    await adjustBalance(t.compteId, -t.montant * direction)
    if (t.versCompteId) await adjustBalance(t.versCompteId, t.montant * direction)
  } else await adjustBalance(t.compteId, (t.type === 'revenu' ? t.montant : -t.montant) * direction)
}

async function adjustBalance(compteId: string, delta: number) {
  if (delta === 0) return
  await db.accounts
    .where('id')
    .equals(compteId)
    .modify((a) => {
      a.solde = round2(a.solde + delta)
    })
}

export async function addTransaction(input: Omit<Transaction, 'id' | 'creeLe'>): Promise<string> {
  const t: Transaction = { ...input, id: uid(), creeLe: new Date().toISOString() }
  await db.transaction('rw', db.transactions, db.accounts, async () => {
    await db.transactions.add(t)
    await applyToBalances(t, 1)
  })
  return t.id
}

/** Copie d'une opération, datée du jour ; jamais rattachée à un récurrent. */
export async function duplicateTransaction(t: Transaction, date: string): Promise<string> {
  const { id: _id, recurringId: _rec, ...rest } = t
  return addTransaction({ ...rest, date })
}

/** Réinsère une transaction supprimée (annulation), avec son identifiant d'origine. */
export async function restoreTransaction(t: Transaction) {
  await db.transaction('rw', db.transactions, db.accounts, async () => {
    if (await db.transactions.get(t.id)) return
    await db.transactions.add(t)
    await applyToBalances(t, 1)
  })
}

export async function updateTransaction(id: string, changes: Omit<Transaction, 'id' | 'creeLe'>) {
  await db.transaction('rw', db.transactions, db.accounts, async () => {
    const previous = await db.transactions.get(id)
    if (!previous) return
    const next: Transaction = { ...previous, ...changes, id }
    if (next.type !== 'virement') delete next.versCompteId
    await db.transactions.put(next)
    await applyToBalances(previous, -1)
    await applyToBalances(next, 1)
  })
}

export async function deleteTransaction(id: string) {
  await db.transaction('rw', db.transactions, db.accounts, async () => {
    const previous = await db.transactions.get(id)
    if (!previous) return
    await db.transactions.delete(id)
    await applyToBalances(previous, -1)
  })
}

/**
 * Crée ou modifie un compte. En modification, `solde` absent veut dire « inchangé » : la valeur de la base
 * est gardée, car elle a pu évoluer (récurrent généré) pendant que la fiche était ouverte.
 */
export async function saveAccount(input: Omit<Account, 'id' | 'solde'> & { id?: string; solde?: number }): Promise<string> {
  const id = input.id ?? uid()
  await db.transaction('rw', db.accounts, async () => {
    const solde = input.solde ?? (await db.accounts.get(id))?.solde ?? 0
    await db.accounts.put({ ...input, id, solde: round2(solde) })
  })
  return id
}

/** Refuse la suppression d'un compte encore utilisé. */
export async function deleteAccount(id: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const [txCount, recCount] = await Promise.all([
    db.transactions.filter((t) => t.compteId === id || t.versCompteId === id).count(),
    db.recurring.filter((r) => r.compteId === id || r.versCompteId === id).count(),
  ])
  if (txCount > 0 || recCount > 0) {
    return {
      ok: false,
      reason: `Ce compte est utilisé par ${txCount} transaction(s) et ${recCount} récurrent(s).`,
    }
  }
  await db.accounts.delete(id)
  return { ok: true }
}

/** Les transactions déjà générées sont conservées. */
export async function deleteRecurring(id: string) {
  await db.recurring.delete(id)
}

/** Annulation d'une suppression de récurrent. */
export async function restoreRecurring(rec: Recurring) {
  await db.recurring.put(rec)
}
