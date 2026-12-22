import { db } from './db'
import { addMonths, dayInMonth, isMonthKey, monthOf, today, type MonthKey } from './dates'
import { round2 } from './format'
import { uid } from './uid'
import type { Recurring, Transaction } from './types'

function isActiveOn(r: Recurring, date: string): boolean {
  return date >= r.dateDebut && (!r.dateFin || date <= r.dateFin)
}

/** Occurrences échues (date <= aujourd'hui) pas encore générées. */
export function dueOccurrences(r: Recurring, now = today()): { month: MonthKey; date: string }[] {
  const start = monthOf(r.dateDebut)
  // Date de début illisible : ne rien générer, plutôt que des opérations depuis l'an 1900.
  if (!isMonthKey(start)) return []
  let month = r.derniereGeneration ? addMonths(r.derniereGeneration, 1) : start
  if (month < start) month = start
  const out: { month: MonthKey; date: string }[] = []
  const last = monthOf(now)
  for (; month <= last; month = addMonths(month, 1)) {
    const date = dayInMonth(month, r.jourDuMois)
    if (date > now) break
    if (r.dateFin && date > r.dateFin) break
    if (isActiveOn(r, date)) out.push({ month, date })
  }
  return out
}

/** Occurrences prévues dans `month` mais pas encore passées. */
export function upcomingOccurrences(recurring: Recurring[], month: MonthKey, now = today()) {
  if (month < monthOf(now)) return []
  return recurring
    .map((r) => ({ recurring: r, date: dayInMonth(month, r.jourDuMois) }))
    .filter(
      ({ recurring: r, date }) =>
        date > now && isActiveOn(r, date) && (!r.derniereGeneration || r.derniereGeneration < month),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
}

let running: Promise<number> | null = null

/** Crée les transactions des récurrents échus. Renvoie le nombre créé. */
export function generateRecurring(): Promise<number> {
  running ??= run().finally(() => {
    running = null
  })
  return running
}

/**
 * Crée les transactions échues d'un récurrent, dans la transaction Dexie de l'appelant.
 * `adjustBalance` à faux : le solde du compte tient déjà compte de ces opérations.
 */
async function generateFor(r: Recurring, now: string, adjustBalance = true): Promise<number> {
  const due = dueOccurrences(r, now)
  if (due.length === 0) return 0
  const creeLe = new Date().toISOString()
  const txs: Transaction[] = due.map(({ date }) => ({
    id: uid(),
    date,
    montant: r.montant,
    type: r.type,
    categorie: r.categorie,
    compteId: r.compteId,
    note: r.libelle,
    recurringId: r.id,
    creeLe,
  }))
  await db.transactions.bulkAdd(txs)
  const account = adjustBalance ? await db.accounts.get(r.compteId) : undefined
  if (account) {
    const delta = (r.type === 'revenu' ? r.montant : -r.montant) * txs.length
    await db.accounts.update(account.id, { solde: round2(account.solde + delta) })
  }
  await db.recurring.update(r.id, { derniereGeneration: due[due.length - 1].month })
  return txs.length
}

/** Champs saisis dans le formulaire : `derniereGeneration` n'appartient qu'à la génération. */
export type RecurringInput = Omit<Recurring, 'id' | 'derniereGeneration'> & { id?: string }

/**
 * Enregistre un récurrent et crée ses opérations échues, d'un seul bloc. Renvoie le nombre créé.
 * En modification, l'avancement de la génération est relu dans la base : la fiche a pu rester ouverte
 * pendant que l'app générait une occurrence, qui serait sinon créée une seconde fois.
 */
export function saveRecurring(input: RecurringInput, { alreadyCounted = false } = {}): Promise<number> {
  return db.transaction('rw', db.recurring, db.transactions, db.accounts, async () => {
    const previous = input.id ? await db.recurring.get(input.id) : undefined
    const rec: Recurring = { ...input, id: input.id ?? uid() }
    if (previous?.derniereGeneration) rec.derniereGeneration = previous.derniereGeneration
    await db.recurring.put(rec)
    return generateFor(rec, today(), !alreadyCounted)
  })
}

async function run(): Promise<number> {
  const now = today()
  let created = 0
  await db.transaction('rw', db.recurring, db.transactions, db.accounts, async () => {
    const all = await db.recurring.toArray()
    for (const r of all) created += await generateFor(r, now)
  })
  return created
}
