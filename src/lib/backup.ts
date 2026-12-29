import { db } from './db'
import { localDay } from './backupSchedule'
import { FIRST_MONTH, isDateKey, isMonthKey } from './dates'
import type { BackupData } from './types'

const BACKUP_VERSION = 1

export interface Backup {
  app: 'monetra'
  version: number
  exportedAt: string
  data: BackupData
}

/** Toutes les données de l'app (sans les copies de sécurité). */
export async function collectData(): Promise<BackupData> {
  const [accounts, transactions, recurring, budgets, goals] = await Promise.all([
    db.accounts.toArray(),
    db.transactions.toArray(),
    db.recurring.toArray(),
    db.budgets.toArray(),
    db.goals.toArray(),
  ])
  return { accounts, transactions, recurring, budgets, goals }
}

export function toBackup(data: BackupData, exportedAt = new Date()): Backup {
  return { app: 'monetra', version: BACKUP_VERSION, exportedAt: exportedAt.toISOString(), data }
}

/** Fichier de sauvegarde prêt à partager : « monetra-2026-11-13.json ». */
export function backupFile(backup: Backup): File {
  return new File([JSON.stringify(backup, null, 2)], `monetra-${localDay(new Date(backup.exportedAt))}.json`, {
    type: 'application/json',
  })
}

export type SaveOutcome = 'shared' | 'downloaded' | 'cancelled'

/**
 * Enregistre un fichier de sauvegarde : feuille de partage du système quand elle sait partager un fichier
 * (iPhone : « Enregistrer dans Fichiers », dernier dossier retenu), téléchargement sinon.
 * Appelée directement dans le gestionnaire du toucher, avec un fichier déjà prêt : Safari n'ouvre la
 * feuille de partage que si l'appel suit immédiatement le geste.
 */
export async function saveBackupFile(file: File): Promise<SaveOutcome> {
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Sauvegarde Monetra' })
      return 'shared'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
      throw err
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'downloaded'
}

type Item = Record<string, unknown>
/** Renvoie ce qui ne va pas dans un élément, ou null s'il est valide. */
type Check = (item: Item) => string | null

const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isDate = (v: unknown) => isStr(v) && isDateKey(v)

/** Premier défaut trouvé parmi des règles [respectée ?, défaut]. */
const firstIssue = (...rules: [boolean, string][]) => rules.find(([ok]) => !ok)?.[1] ?? null

/** Montant, type et comptes : communs aux opérations et aux récurrents. */
const flowRules = (v: Item): [boolean, string][] => [
  [isNum(v.montant) && v.montant > 0, 'montant invalide'],
  [v.type === 'revenu' || v.type === 'depense' || v.type === 'virement', 'type inconnu'],
  [isStr(v.categorie), 'catégorie manquante'],
  [isStr(v.compteId), 'compte manquant'],
  [v.type !== 'virement' || (isStr(v.versCompteId) && v.versCompteId !== v.compteId), "compte d'arrivée invalide"],
]

const CHECKS: Record<keyof BackupData, Check> = {
  accounts: (a) =>
    firstIssue(
      [isStr(a.id), 'identifiant manquant'],
      [isStr(a.nom), 'nom manquant'],
      [isStr(a.type), 'type manquant'],
      [isNum(a.solde), 'solde invalide'],
    ),
  transactions: (t) =>
    firstIssue([isStr(t.id), 'identifiant manquant'], [isDate(t.date), 'date invalide'], ...flowRules(t)),
  recurring: (r) =>
    firstIssue(
      [isStr(r.id), 'identifiant manquant'],
      [isStr(r.libelle), 'libellé manquant'],
      ...flowRules(r),
      [Number.isInteger(r.jourDuMois) && isNum(r.jourDuMois) && r.jourDuMois >= 1 && r.jourDuMois <= 31, 'jour du mois invalide'],
      // Un départ trop ancien créerait des siècles d'opérations.
      [isDate(r.dateDebut) && String(r.dateDebut) >= FIRST_MONTH, 'date de début invalide'],
      [r.dateFin === undefined || isDate(r.dateFin), 'date de fin invalide'],
      [
        r.derniereGeneration === undefined || (isStr(r.derniereGeneration) && isMonthKey(r.derniereGeneration)),
        'dernier mois généré invalide',
      ],
    ),
  budgets: (b) => firstIssue([isStr(b.categorie), 'catégorie manquante'], [isNum(b.plafondMensuel), 'plafond invalide']),
  goals: (g) =>
    firstIssue([isStr(g.id), 'identifiant manquant'], [isStr(g.nom), 'nom manquant'], [isNum(g.montantCible), 'montant invalide']),
}

const SECTIONS: Record<keyof BackupData, string> = {
  accounts: 'Compte',
  transactions: 'Opération',
  recurring: 'Récurrent',
  budgets: 'Budget',
  goals: 'Objectif',
}

export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error("Le fichier n'est pas un JSON valide.")
  }
  const obj = raw as Partial<Backup> | null
  if (!obj || obj.app !== 'monetra' || typeof obj.data !== 'object' || obj.data === null) {
    throw new Error("Ce fichier n'est pas une sauvegarde Monetra.")
  }
  if (typeof obj.version !== 'number' || obj.version > BACKUP_VERSION) {
    throw new Error('Version de sauvegarde non prise en charge.')
  }
  if (typeof obj.exportedAt !== 'string' || Number.isNaN(Date.parse(obj.exportedAt))) {
    throw new Error('Date de sauvegarde invalide.')
  }
  const data = obj.data as unknown as Record<string, unknown>
  for (const key of Object.keys(CHECKS) as (keyof BackupData)[]) {
    const list = data[key] ?? []
    if (!Array.isArray(list)) throw new Error(`Section « ${key} » invalide.`)
    const seen = new Set<unknown>()
    list.forEach((item: Item | null, i) => {
      const issue = typeof item !== 'object' || item === null ? 'élément illisible' : CHECKS[key](item)
      const id = key === 'budgets' ? item?.categorie : item?.id
      const problem = issue ?? (seen.has(id) ? 'présent deux fois' : null)
      if (problem) throw new Error(`${SECTIONS[key]} n° ${i + 1} : ${problem}.`)
      seen.add(id)
    })
    data[key] = list
  }
  return obj as Backup
}

/** Remplace toute la base par le contenu de la sauvegarde. */
export async function restoreBackup(backup: Backup) {
  const { accounts, transactions, recurring, budgets, goals } = backup.data
  await db.transaction('rw', [db.accounts, db.transactions, db.recurring, db.budgets, db.goals], async () => {
    await Promise.all([
      db.accounts.clear(),
      db.transactions.clear(),
      db.recurring.clear(),
      db.budgets.clear(),
      db.goals.clear(),
    ])
    await db.accounts.bulkAdd(accounts)
    await db.transactions.bulkAdd(transactions)
    await db.recurring.bulkAdd(recurring)
    await db.budgets.bulkAdd(budgets)
    await db.goals.bulkAdd(goals)
  })
}
