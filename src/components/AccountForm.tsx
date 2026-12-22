import { useId, useState, type FormEvent } from 'react'
import { ACCOUNT_TYPES } from '../lib/categories'
import { amountToInput, parseAmount } from '../lib/format'
import { deleteAccount, saveAccount } from '../lib/mutations'
import { useToast } from '../lib/toast'
import type { Account, AccountType } from '../lib/types'
import { Button } from './Button'
import { useConfirm } from '../lib/confirm'
import { GlassSelect } from './liquid-glass/glass-select'
import { GlassInput } from './liquid-glass/glass-input'
import { Switch } from './liquid-glass/controls/Switch'

/** Le violet d'accent (--color-accent) : l'interrupteur en verre veut une couleur, pas une variable CSS. */
const ACCENT = '#7c4dff'

interface Props {
  account?: Account
  onDone: () => void
}

type Errors = Partial<Record<'nom' | 'solde' | 'form', string>>

export function AccountForm({ account, onDone }: Props) {
  const toast = useToast()
  const confirm = useConfirm()
  const ids = { nom: useId(), solde: useId() }
  const [nom, setNom] = useState(account?.nom ?? '')
  const [type, setType] = useState<AccountType>(account?.type ?? 'courant')
  const [banque, setBanque] = useState(account?.banque ?? '')
  const initialSolde = account ? amountToInput(Math.abs(account.solde)) : ''
  const [solde, setSolde] = useState(initialSolde)
  // Le clavier décimal de l'iPhone n'a pas de touche « − » : le signe se choisit avec un interrupteur.
  const initialOverdrawn = account ? account.solde < 0 : false
  const [overdrawn, setOverdrawn] = useState(initialOverdrawn)
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const raw = solde.trim()
    // Le « − » reste accepté au clavier (ordinateur).
    const typedMinus = /^[-−]/.test(raw)
    const amount = raw === '' ? 0 : parseAmount(typedMinus ? raw.slice(1) : raw)
    const value = (overdrawn || typedMinus) && amount !== 0 ? -amount : amount
    const next: Errors = {}
    if (!nom.trim()) next.nom = 'Donnez un nom au compte, par exemple « Compte courant ».'
    if (Number.isNaN(value)) next.solde = 'Solde invalide : utilisez des chiffres, par exemple 1250,40.'
    setErrors(next)
    if (next.nom) return document.getElementById(ids.nom)?.focus()
    if (next.solde) return document.getElementById(ids.solde)?.focus()
    setSaving(true)
    await saveAccount({
      id: account?.id,
      nom: nom.trim(),
      type,
      banque: banque.trim(),
      // Solde non retouché : on laisse celui de la base, peut-être plus récent que la fiche.
      solde: account && solde === initialSolde && overdrawn === initialOverdrawn ? undefined : value,
    })
    toast({ message: account ? 'Compte modifié' : 'Compte créé' })
    onDone()
  }

  async function remove() {
    if (!account) return
    if (!(await confirm({ title: `Supprimer le compte « ${account.nom} » ?`, confirmLabel: 'Supprimer', destructive: true }))) return
    const result = await deleteAccount(account.id)
    if (!result.ok) return setErrors({ form: `${result.reason} Supprimez-les ou rattachez-les à un autre compte d'abord.` })
    toast({ message: 'Compte supprimé' })
    onDone()
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <label className="field">
        <span className="field-label">Nom</span>
        <GlassInput size="lg" material="tinted" className="w-full bg-(--surface-2)" clearLabel="Effacer"
          id={ids.nom}
          value={nom}
          onValueChange={(v) => setNom(v)}
          placeholder="Ex. Compte courant"
          autoFocus={!account}
          aria-invalid={Boolean(errors.nom)}
          aria-describedby={errors.nom ? `${ids.nom}-error` : undefined}
        />
        {errors.nom && (
          <span id={`${ids.nom}-error`} className="field-error" role="alert">
            {errors.nom}
          </span>
        )}
      </label>
      <GlassSelect
        label="Type"
        className="glass-field w-full"
        value={type}
        onValueChange={(v) => v && setType(v as AccountType)}
        options={ACCOUNT_TYPES.map((t) => ({ value: t.id, label: t.label }))}
      />
      <label className="field">
        <span className="field-label">Banque (optionnel)</span>
        <GlassInput size="lg" material="tinted" className="w-full bg-(--surface-2)" clearLabel="Effacer" value={banque} onValueChange={(v) => setBanque(v)} autoComplete="organization" />
      </label>
      <label className="field">
        <span className="field-label">Solde actuel (€)</span>
        <GlassInput size="lg" material="tinted" className="w-full bg-(--surface-2)" clearLabel="Effacer"
          id={ids.solde}
          inputMode="decimal"
          value={solde}
          onValueChange={(v) => setSolde(v)}
          placeholder="0,00"
          aria-invalid={Boolean(errors.solde)}
          aria-describedby={`${ids.solde}-hint${errors.solde ? ` ${ids.solde}-error` : ''}`}
        />
        <span id={`${ids.solde}-hint`} className="hint">
          Il évolue ensuite automatiquement avec vos transactions.
        </span>
        {errors.solde && (
          <span id={`${ids.solde}-error`} className="field-error" role="alert">
            {errors.solde}
          </span>
        )}
      </label>
      <div className="switch-row glass-switch-row">
        <Switch
          label="Solde négatif"
          description="Compte à découvert"
          labelSide="left"
          color={ACCENT}
          checked={overdrawn}
          onChange={setOverdrawn}
        />
      </div>
      {errors.form && (
        <p className="field-error" role="alert">
          {errors.form}
        </p>
      )}
      <div className="form-actions">
        {account && (
          <Button variant="danger" onClick={remove} disabled={saving}>
            Supprimer
          </Button>
        )}
        <Button type="submit" className="grow" disabled={saving}>
          {account ? 'Enregistrer' : 'Créer le compte'}
        </Button>
      </div>
    </form>
  )
}
