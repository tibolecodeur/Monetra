import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { saveAccount } from './mutations'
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
