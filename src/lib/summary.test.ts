import { describe, expect, it } from 'vitest'
import { summarize } from './summary'
import type { Recurring, Transaction } from './types'

const tx = (t: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(),
  date: '2026-10-10',
  montant: 0,
  type: 'depense',
  categorie: 'divers',
  compteId: 'a1',
  note: '',
  ...t,
})

describe('summarize', () => {
  it('virements récurrents à venir : l’épargne est une charge, les autres ne comptent pas', () => {
    const upcoming = (['epargne', 'virement'] as const).map((categorie) => ({
      recurring: { montant: 50, type: 'virement', categorie } as Recurring,
    }))
    const s = summarize([tx({ type: 'revenu', montant: 1000, categorie: 'revenu' })], upcoming)
    expect(s.chargesFixesAVenir).toBe(50)
    expect(s.resteAVivre).toBe(950)
  })

  it('virement : mettre de côté compte comme épargne, les autres ne comptent pas', () => {
    const s = summarize(
      [
        tx({ type: 'revenu', montant: 1000, categorie: 'revenu' }),
        tx({ type: 'virement', montant: 100, categorie: 'epargne', versCompteId: 'livret' }),
        tx({ type: 'virement', montant: 300, categorie: 'virement', versCompteId: 'a2' }),
      ],
      [],
    )
    expect(s.resteAVivre).toBe(900)
    expect(s.parCategorie).toEqual([{ categorie: 'epargne', total: 100 }])
  })

  it('sépare charges fixes et dépenses variables et calcule le reste à vivre', () => {
    const s = summarize(
      [
        tx({ type: 'revenu', montant: 1000, categorie: 'revenu', recurringId: 'r' }),
        tx({ montant: 400, categorie: 'logement', recurringId: 'r2' }),
        tx({ montant: 50.1, categorie: 'courses' }),
        tx({ montant: 20.2, categorie: 'courses' }),
      ],
      [{ recurring: { montant: 10, type: 'depense' } as Recurring }],
    )
    expect(s.revenus).toBe(1000)
    expect(s.chargesFixes).toBe(410)
    expect(s.chargesFixesAVenir).toBe(10)
    expect(s.depensesVariables).toBe(70.3)
    expect(s.resteAVivre).toBe(519.7)
    expect(s.parCategorie[0]).toEqual({ categorie: 'logement', total: 400 })
  })
})
