import { useState, type FormEvent } from 'react'
import { useToast } from '../lib/toast'
import { EXPENSE_CATEGORIES, INCOME_CATEGORY } from '../lib/categories'
import { currentMonth } from '../lib/dates'
import { amountToInput, parseAmount } from '../lib/format'
import { useAccounts } from '../lib/hooks'
import { deleteRecurring, saveRecurring } from '../lib/mutations'
import { generateRecurring } from '../lib/recurring'
import type { CategoryId, Recurring, TransactionType } from '../lib/types'
import { Segmented } from './Segmented'
import { Button } from './Button'
import { useConfirm } from '../lib/confirm'
import { GlassSelect } from './liquid-glass/glass-select'
import { GlassInput } from './liquid-glass/glass-input'

interface Props {
  recurring?: Recurring
  onDone: () => void
  onNeedAccount: () => void
}

export function RecurringForm({ recurring, onDone, onNeedAccount }: Props) {
  const accounts = useAccounts()
  const toast = useToast()
  const confirm = useConfirm()
  const [saving, setSaving] = useState(false)
  const [type, setType] = useState<TransactionType>(recurring?.type ?? 'depense')
  const [libelle, setLibelle] = useState(recurring?.libelle ?? '')
  const [amount, setAmount] = useState(recurring ? amountToInput(recurring.montant) : '')
  const [jour, setJour] = useState(String(recurring?.jourDuMois ?? 1))
  const [categorie, setCategorie] = useState<CategoryId>(
    recurring && recurring.type === 'depense' ? recurring.categorie : 'abonnements',
  )
  const [compteId, setCompteId] = useState(recurring?.compteId ?? '')
  const [debut, setDebut] = useState(recurring?.dateDebut.slice(0, 7) ?? currentMonth())
  const [dateFin, setDateFin] = useState(recurring?.dateFin ?? '')
  const [error, setError] = useState<string | null>(null)

  if (!accounts) return null
  if (accounts.length === 0) {
    return (
      <div className="empty-state">
        <p>Créez d'abord un compte pour y rattacher vos récurrents.</p>
        <Button block onClick={onNeedAccount}>
          Créer un compte
        </Button>
      </div>
    )
  }
  const account = compteId || accounts[0].id

  async function submit(e: FormEvent) {
    e.preventDefault()
    const montant = parseAmount(amount)
    const jourDuMois = Number(jour)
    if (!libelle.trim()) return setError('Donnez un libellé, par exemple « Loyer ».')
    if (!(montant > 0)) return setError('Saisissez un montant supérieur à 0, par exemple 9,99.')
    if (!Number.isInteger(jourDuMois) || jourDuMois < 1 || jourDuMois > 31)
      return setError('Le jour du mois doit être compris entre 1 et 31.')
    const dateDebut = `${debut}-01`
    if (dateFin && dateFin < dateDebut) return setError('La date de fin doit être après le mois de début.')
    setSaving(true)
    await saveRecurring({
      ...recurring,
      libelle: libelle.trim(),
      montant,
      type,
      jourDuMois,
      categorie: type === 'revenu' ? INCOME_CATEGORY.id : categorie,
      compteId: account,
      dateDebut,
      dateFin: dateFin || undefined,
    })
    const created = await generateRecurring()
    toast({
      message: created > 0 ? `Récurrent enregistré · ${created} transaction(s) créée(s)` : 'Récurrent enregistré',
    })
    onDone()
  }

  async function remove() {
    if (!recurring) return
    const ok = await confirm({
      title: `Supprimer « ${recurring.libelle} » ?`,
      message: 'Les transactions déjà générées sont conservées.',
      confirmLabel: 'Supprimer',
      destructive: true,
    })
    if (!ok) return
    await deleteRecurring(recurring.id)
    toast({ message: 'Récurrent supprimé' })
    onDone()
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <Segmented
        label="Type"
        value={type}
        onChange={setType}
        options={[
          { value: 'depense', label: 'Charge' },
          { value: 'revenu', label: 'Revenu' },
        ]}
      />
      <label className="field">
        <span className="field-label">Libellé</span>
        <GlassInput size="lg" material="tinted" className="w-full bg-(--surface-2)" clearLabel="Effacer"
          value={libelle}
          onValueChange={(v) => setLibelle(v)}
          placeholder={type === 'revenu' ? 'Ex. Salaire' : 'Ex. Loyer'}
          autoFocus={!recurring}
        />
      </label>
      <div className="field-row">
        <label className="field grow">
          <span className="field-label">Montant (€)</span>
          <GlassInput size="lg" material="tinted" className="w-full bg-(--surface-2)" clearLabel="Effacer" inputMode="decimal" value={amount} onValueChange={(v) => setAmount(v)} placeholder="0,00" />
        </label>
        <label className="field narrow">
          <span className="field-label">Jour du mois</span>
          <GlassInput size="lg" material="tinted" className="w-full bg-(--surface-2)" clearable={false} type="number" inputMode="numeric" min={1} max={31} value={jour} onValueChange={(v) => setJour(v)} />
        </label>
      </div>
      {type === 'depense' && (
        <GlassSelect
          label="Catégorie"
          className="glass-field w-full"
          value={categorie}
          onValueChange={(v) => v && setCategorie(v as CategoryId)}
          options={EXPENSE_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
        />
      )}
      <GlassSelect
        label="Compte"
        className="glass-field w-full"
        value={account}
        onValueChange={(v) => v && setCompteId(v)}
        options={accounts.map((a) => ({ value: a.id, label: a.nom }))}
      />
      <div className="field-row">
        <label className="field grow">
          <span className="field-label">À partir de</span>
          <input type="month" value={debut} required onChange={(e) => setDebut(e.target.value)} />
        </label>
        <label className="field grow">
          <span className="field-label">Fin (optionnel)</span>
          <input type="date" value={dateFin} onChange={(e) => setDateFin(e.target.value)} />
        </label>
      </div>
      <p className="hint">
        La transaction est créée automatiquement chaque mois au jour indiqué (dernier jour du mois si besoin).
      </p>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        {recurring && (
          <Button variant="danger" onClick={remove} disabled={saving}>
            Supprimer
          </Button>
        )}
        <Button type="submit" className="grow" disabled={saving}>
          {recurring ? 'Enregistrer' : 'Ajouter'}
        </Button>
      </div>
    </form>
  )
}
