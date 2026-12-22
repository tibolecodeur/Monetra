import { useState, type FormEvent } from 'react'
import { useToast } from '../lib/toast'
import { EXPENSE_CATEGORIES, INCOME_CATEGORY, resolveTransfer, TRANSFER_HINTS } from '../lib/categories'
import { currentMonth, isMonthKey } from '../lib/dates'
import { amountToInput, parseAmount } from '../lib/format'
import { useAccounts, useRecurring } from '../lib/hooks'
import { deleteRecurring } from '../lib/mutations'
import { dueOccurrences, saveRecurring } from '../lib/recurring'
import type { CategoryId, Recurring, TransactionType } from '../lib/types'
import { Segmented } from './Segmented'
import { Button } from './Button'
import { useConfirm } from '../lib/confirm'
import { GlassSelect } from './liquid-glass/glass-select'
import { GlassInput } from './liquid-glass/glass-input'
import { Switch } from './liquid-glass/controls/Switch'

/** Le violet d'accent (--color-accent) : l'interrupteur en verre veut une couleur, pas une variable CSS. */
const ACCENT = '#7c4dff'
/** Premier mois accepté : une année à moitié tapée (« 0202 ») créerait des siècles d'opérations. */
const FIRST_MONTH = '2000-01'

interface Props {
  recurring?: Recurring
  onDone: () => void
  onNeedAccount: () => void
}

export function RecurringForm({ recurring, onDone, onNeedAccount }: Props) {
  const accounts = useAccounts()
  const allRecurring = useRecurring()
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
  const [versId, setVersId] = useState<string | null>(recurring?.versCompteId ?? null)
  const [debut, setDebut] = useState(recurring?.dateDebut.slice(0, 7) ?? currentMonth())
  const [dateFin, setDateFin] = useState(recurring?.dateFin ?? '')
  // À la création, le solde saisi pour le compte est celui du jour : il compte déjà les échéances passées.
  const [alreadyCounted, setAlreadyCounted] = useState(!recurring)
  const [error, setError] = useState<string | null>(null)

  if (!accounts || !allRecurring) return null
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

  const { destinations, to, categorie: transferCat } = resolveTransfer(accounts, account, versId)

  const jourDuMois = Number(jour)
  const validDay = Number.isInteger(jourDuMois) && jourDuMois >= 1 && jourDuMois <= 31
  const validStart = isMonthKey(debut) && debut >= FIRST_MONTH
  // Opérations passées que l'enregistrement va créer : l'utilisateur dit si son solde en tient déjà compte.
  const due =
    validDay && validStart
      ? dueOccurrences({
          id: '',
          libelle,
          montant: 0,
          type,
          jourDuMois,
          categorie,
          compteId: account,
          dateDebut: `${debut}-01`,
          dateFin: dateFin || undefined,
          derniereGeneration: allRecurring.find((r) => r.id === recurring?.id)?.derniereGeneration,
        }).length
      : 0

  const balances = type === 'virement' ? 'le solde des deux comptes' : 'le solde du compte'

  async function submit(e: FormEvent) {
    e.preventDefault()
    const montant = parseAmount(amount)
    if (!libelle.trim()) return setError('Donnez un libellé, par exemple « Loyer ».')
    if (!(montant > 0)) return setError('Saisissez un montant supérieur à 0, par exemple 9,99.')
    if (!validDay) return setError('Le jour du mois doit être compris entre 1 et 31.')
    if (!validStart) return setError('Choisissez le mois de départ (« À partir de »), à partir de 2000.')
    if (type === 'virement' && (!to || !transferCat)) return setError("Choisissez le compte d'arrivée.")
    const dateDebut = `${debut}-01`
    if (dateFin && dateFin < dateDebut) return setError('La date de fin doit être après le mois de début.')
    setSaving(true)
    const created = await saveRecurring(
      {
        id: recurring?.id,
        libelle: libelle.trim(),
        montant,
        type,
        jourDuMois,
        categorie: type === 'virement' && transferCat ? transferCat : type === 'revenu' ? INCOME_CATEGORY.id : categorie,
        compteId: account,
        ...(type === 'virement' && to ? { versCompteId: to.id } : {}),
        dateDebut,
        dateFin: dateFin || undefined,
      },
      { alreadyCounted: due > 0 && alreadyCounted },
    )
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
          // Un virement demande deux comptes.
          ...(accounts.length > 1 || type === 'virement' ? [{ value: 'virement' as const, label: 'Virement' }] : []),
        ]}
      />
      <label className="field">
        <span className="field-label">Libellé</span>
        <GlassInput size="lg" material="tinted" className="w-full bg-(--surface-2)" clearLabel="Effacer"
          value={libelle}
          onValueChange={(v) => setLibelle(v)}
          placeholder={{ revenu: 'Ex. Salaire', depense: 'Ex. Loyer', virement: 'Ex. Épargne du mois' }[type]}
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
        label={type === 'virement' ? 'Depuis' : 'Compte'}
        className="glass-field w-full"
        value={account}
        onValueChange={(v) => v && setCompteId(v)}
        options={accounts.map((a) => ({ value: a.id, label: a.nom }))}
      />
      {type === 'virement' && (
        <>
          <GlassSelect
            // Remonté si le départ change : la liste des arrivées n'est plus la même.
            key={account}
            label="Vers"
            className="glass-field w-full"
            placeholder="Choisir un compte"
            value={to?.id ?? null}
            onValueChange={(v) => v && setVersId(v)}
            options={destinations.map((a) => ({ value: a.id, label: a.nom }))}
          />
          {transferCat && <p className="hint">{TRANSFER_HINTS[transferCat === 'epargne' ? 'epargne' : 'neutre']}</p>}
        </>
      )}
      {type === 'depense' && categorie === 'epargne' && accounts.length > 1 && (
        <p className="hint">Vers l'un de vos comptes ? Choisissez « Virement » en haut : il sera crédité.</p>
      )}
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
      {due > 0 && (
        <div className="switch-row glass-switch-row">
          <Switch
            label={type === 'virement' ? 'Déjà compté dans les soldes' : 'Déjà compté dans le solde'}
            description={
              due === 1
                ? `Une échéance est déjà passée. Désactivez pour la répercuter sur ${balances}.`
                : `${due} échéances sont déjà passées. Désactivez pour les répercuter sur ${balances}.`
            }
            labelSide="left"
            color={ACCENT}
            checked={alreadyCounted}
            onChange={setAlreadyCounted}
          />
        </div>
      )}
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
