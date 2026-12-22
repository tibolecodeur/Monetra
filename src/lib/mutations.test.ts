import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { byNewest } from './hooks'
import {
  addTransaction,
  deleteAccount,
  deleteTransaction,
  duplicateTransaction,
  restoreTransaction,
  saveAccount,
  updateTransaction,
} from './mutations'
import { generateRecurring, saveRecurring, type RecurringInput } from './recurring'

const loyer: RecurringInput = {
  libelle: 'Loyer',
  montant: 500,
  type: 'depense',
  jourDuMois: 1,
  categorie: 'logement',
  compteId: 'a1',
  dateDebut: '2026-12-01',
}

const solde = async () => (await db.accounts.get('a1'))?.solde
const dates = async () => (await db.transactions.toArray()).map((t) => t.date).sort()

beforeEach(async () => {
  // Seule l'horloge est simulée : IndexedDB a besoin des vrais minuteurs.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 21, 12) })
  await Promise.all(db.tables.map((t) => t.clear()))
  await db.accounts.add({ id: 'a1', nom: 'Courant', type: 'courant', banque: '', solde: 1000 })
})
afterEach(() => void vi.useRealTimers())

describe('saveRecurring', () => {
  it('crée les échéances passées sans toucher au solde quand il les compte déjà', async () => {
    expect(await saveRecurring(loyer, { alreadyCounted: true })).toBe(1)
    expect(await dates()).toEqual(['2026-12-01'])
    expect(await solde()).toBe(1000)
    // Les échéances suivantes, elles, sont bien déduites.
    vi.setSystemTime(new Date(2027, 0, 1, 9))
    expect(await generateRecurring()).toBe(1)
    expect(await solde()).toBe(500)
  })

  it('déduit les échéances passées du solde sinon', async () => {
    await saveRecurring({ ...loyer, dateDebut: '2026-11-01' })
    expect(await dates()).toEqual(['2026-11-01', '2026-12-01'])
    expect(await solde()).toBe(0)
  })

  it("ne régénère pas une occurrence créée pendant que la fiche était ouverte", async () => {
    await saveRecurring(loyer, { alreadyCounted: true })
    const { derniereGeneration: _, ...opened } = (await db.recurring.toArray())[0]
    vi.setSystemTime(new Date(2027, 0, 1, 9))
    await generateRecurring()
    expect(await saveRecurring({ ...opened, montant: 510 })).toBe(0)
    expect(await dates()).toEqual(['2026-12-01', '2027-01-01'])
    expect(await solde()).toBe(500)
    expect((await db.recurring.toArray())[0]).toMatchObject({ montant: 510, derniereGeneration: '2027-01' })
  })
})

describe('virements', () => {
  const base = { date: '2026-12-21', montant: 100, note: '' }
  const virement = { ...base, type: 'virement' as const, categorie: 'epargne' as const, compteId: 'a1', versCompteId: 'l1' }
  const soldes = async () => [await solde(), (await db.accounts.get('l1'))?.solde, (await db.accounts.get('p1'))?.solde]

  beforeEach(async () => {
    await db.accounts.add({ id: 'l1', nom: 'Livret', type: 'livret', banque: '', solde: 200 })
    await db.accounts.add({ id: 'p1', nom: 'PEL', type: 'pel', banque: '', solde: 0 })
  })

  it('débite un compte et crédite l’autre ; suppression et annulation font le chemin inverse', async () => {
    const id = await addTransaction(virement)
    expect(await soldes()).toEqual([900, 300, 0])
    const t = (await db.transactions.get(id))!
    await deleteTransaction(id)
    expect(await soldes()).toEqual([1000, 200, 0])
    await restoreTransaction(t)
    expect(await soldes()).toEqual([900, 300, 0])
  })

  it('modification du montant, du compte d’arrivée, puis du type', async () => {
    const id = await addTransaction(virement)
    await updateTransaction(id, { ...virement, montant: 150, versCompteId: 'p1' })
    expect(await soldes()).toEqual([850, 200, 150])
    await updateTransaction(id, { ...base, type: 'depense', categorie: 'courses', compteId: 'a1' })
    expect(await soldes()).toEqual([900, 200, 0])
    expect(await db.transactions.get(id)).not.toHaveProperty('versCompteId')
  })

  it('une ancienne dépense « Épargne » convertie en virement crédite le livret', async () => {
    const id = await addTransaction({ ...base, type: 'depense', categorie: 'epargne', compteId: 'a1' })
    expect(await soldes()).toEqual([900, 200, 0])
    await updateTransaction(id, virement)
    expect(await soldes()).toEqual([900, 300, 0])
  })

  it('récurrent : chaque échéance débite un compte et crédite l’autre', async () => {
    const mensuel: RecurringInput = { ...loyer, libelle: 'Épargne', type: 'virement', categorie: 'epargne', montant: 50.1, versCompteId: 'l1' }
    await saveRecurring(mensuel, { alreadyCounted: true })
    expect(await soldes()).toEqual([1000, 200, 0])
    // Deux mois sans ouvrir l'app : deux échéances rattrapées.
    vi.setSystemTime(new Date(2027, 1, 3))
    expect(await generateRecurring()).toBe(2)
    expect(await soldes()).toEqual([899.8, 300.2, 0])
    expect((await db.transactions.toArray()).every((t) => t.versCompteId === 'l1')).toBe(true)
    // Le compte d'arrivée reste protégé même sans opération.
    await db.transactions.clear()
    expect((await deleteAccount('l1')).ok).toBe(false)
  })

  it('refuse de supprimer le compte d’arrivée d’un virement', async () => {
    await addTransaction(virement)
    expect((await deleteAccount('l1')).ok).toBe(false)
    expect((await deleteAccount('p1')).ok).toBe(true)
  })
})

describe('ordre des opérations', () => {
  const op = { montant: 1, type: 'depense' as const, categorie: 'courses' as const, compteId: 'a1' }
  const notes = async () => (await db.transactions.toArray()).sort(byNewest).map((t) => t.note)

  it('la dernière saisie d’abord dans une même journée, les anciennes sans heure ensuite', async () => {
    await db.transactions.add({ ...op, id: 'vieille', date: '2026-12-21', note: 'sans heure' })
    for (const [i, note] of ['a', 'b', 'c', 'd'].entries()) {
      vi.setSystemTime(new Date(2026, 11, 21, 12, i))
      await addTransaction({ ...op, date: '2026-12-21', note })
    }
    await addTransaction({ ...op, date: '2026-12-20', note: 'hier' })
    expect(await notes()).toEqual(['d', 'c', 'b', 'a', 'sans heure', 'hier'])
  })

  it('modifier garde la place, dupliquer passe en tête', async () => {
    const id = await addTransaction({ ...op, date: '2026-12-21', note: 'a' })
    vi.setSystemTime(new Date(2026, 11, 21, 13))
    await addTransaction({ ...op, date: '2026-12-21', note: 'b' })
    vi.setSystemTime(new Date(2026, 11, 21, 14))
    await updateTransaction(id, { ...op, date: '2026-12-21', note: 'a2' })
    expect(await notes()).toEqual(['b', 'a2'])
    await duplicateTransaction((await db.transactions.get(id))!, '2026-12-21')
    expect(await notes()).toEqual(['a2', 'b', 'a2'])
  })
})

describe('saveAccount', () => {
  const compte = { id: 'a1', nom: 'Principal', type: 'courant' as const, banque: '' }

  it('garde le solde de la base quand il n’a pas été retouché', async () => {
    await db.accounts.update('a1', { solde: 640 })
    await saveAccount(compte)
    expect(await db.accounts.get('a1')).toMatchObject({ nom: 'Principal', solde: 640 })
  })

  it('applique le solde saisi', async () => {
    await saveAccount({ ...compte, solde: -30 })
    expect(await solde()).toBe(-30)
  })
})
