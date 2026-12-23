import { describe, expect, it } from 'vitest'
import { backupFile, parseBackup } from './backup'

const valid = {
  app: 'monetra',
  version: 1,
  exportedAt: '2026-10-29T10:00:00.000Z',
  data: {
    accounts: [{ id: 'a1', nom: 'Courant', type: 'courant', banque: '', solde: 10 }],
    transactions: [],
    recurring: [],
    budgets: [],
  },
}

describe('parseBackup', () => {
  it('accepte une sauvegarde valide et complète les sections absentes', () => {
    const b = parseBackup(JSON.stringify(valid))
    expect(b.data.accounts).toHaveLength(1)
    expect(b.data.goals).toEqual([])
  })

  it('rejette un fichier qui n’est pas une sauvegarde Monetra', () => {
    expect(() => parseBackup('pas du json')).toThrow('JSON valide')
    expect(() => parseBackup('{"foo":1}')).toThrow('sauvegarde Monetra')
  })

  it('rejette un élément invalide', () => {
    const bad = { ...valid, data: { ...valid.data, transactions: [{ id: 't1' }] } }
    expect(() => parseBackup(JSON.stringify(bad))).toThrow('Opération n° 1')
  })

  const op = { id: 't1', date: '2026-10-29', montant: 5, type: 'depense', categorie: 'courses', compteId: 'a1', note: '' }
  const rec = { id: 'r1', libelle: 'Loyer', montant: 5, type: 'depense', jourDuMois: 31, categorie: 'logement', compteId: 'a1', dateDebut: '2026-10-01' }
  const parse = (data: object) => () => parseBackup(JSON.stringify({ ...valid, data: { ...valid.data, ...data } }))

  it('accepte opérations, récurrents et virements valides', () => {
    expect(parse({ transactions: [op, { ...op, id: 't2', type: 'virement', versCompteId: 'a2' }] })).not.toThrow()
    expect(parse({ recurring: [rec, { ...rec, id: 'r2', dateFin: '2027-06-30', derniereGeneration: '2026-10' }] })).not.toThrow()
  })

  it.each([
    [{ date: '2026-02-31' }, 'date invalide'],
    [{ date: '-01-01' }, 'date invalide'],
    [{ montant: -5 }, 'montant invalide'],
    [{ montant: 0 }, 'montant invalide'],
    [{ type: 'autre' }, 'type inconnu'],
    [{ type: 'virement', versCompteId: 'a1' }, "compte d'arrivée invalide"],
  ])('refuse une opération avec %o', (change, message) => {
    expect(parse({ transactions: [op, { ...op, id: 't2', ...change }] })).toThrow(`Opération n° 2 : ${message}`)
  })

  it.each([
    [{ jourDuMois: 0 }, 'jour du mois invalide'],
    [{ jourDuMois: 1.5 }, 'jour du mois invalide'],
    [{ dateDebut: '0202-01-01' }, 'date de début invalide'],
    [{ dateFin: 'demain' }, 'date de fin invalide'],
    [{ derniereGeneration: '2026-13' }, 'dernier mois généré invalide'],
  ])('refuse un récurrent avec %o', (change, message) => {
    expect(parse({ recurring: [{ ...rec, ...change }] })).toThrow(`Récurrent n° 1 : ${message}`)
  })

  it('refuse un doublon et une date de sauvegarde illisible', () => {
    expect(parse({ transactions: [op, op] })).toThrow('présent deux fois')
    expect(() => parseBackup(JSON.stringify({ ...valid, exportedAt: 'hier' }))).toThrow('Date de sauvegarde')
  })
})

it('nomme le fichier avec la date locale, même juste après minuit', () => {
  const at = new Date(2026, 11, 23, 0, 30)
  const backup = { ...parseBackup(JSON.stringify(valid)), exportedAt: at.toISOString() }
  expect(backupFile(backup).name).toBe('monetra-2026-12-23.json')
})
