export type AccountType = 'courant' | 'livret' | 'pel' | 'per' | 'assurance-vie' | 'parts-sociales'

/** Ce qui entre ou sort de vos comptes. */
export type FlowType = 'revenu' | 'depense'

/** Un virement passe d'un de vos comptes à un autre : le total ne bouge pas. */
export type TransactionType = FlowType | 'virement'

export type CategoryId =
  | 'logement'
  | 'courses'
  | 'resto'
  | 'abonnements'
  | 'loisirs'
  | 'epargne'
  | 'divers'
  | 'revenu'
  | 'virement'

export interface Account {
  id: string
  nom: string
  type: AccountType
  banque: string
  /** Solde courant, mis à jour à chaque transaction. */
  solde: number
}

export interface Transaction {
  id: string
  /** Date locale au format YYYY-MM-DD. */
  date: string
  /** Montant positif ; le sens est donné par `type`. */
  montant: number
  type: TransactionType
  /** Pour un virement : « epargne » (compte courant → épargne) ou « virement » (tous les autres). */
  categorie: CategoryId
  /** Compte concerné ; pour un virement, celui de départ. */
  compteId: string
  /** Virement seulement : compte d'arrivée. */
  versCompteId?: string
  note: string
  recurringId?: string
  /** Instant ISO de la saisie : ordonne les opérations d'un même jour (absent des plus anciennes). */
  creeLe?: string
}

export interface Recurring {
  id: string
  libelle: string
  montant: number
  type: TransactionType
  /** 1 à 31 ; ramené au dernier jour pour les mois plus courts. */
  jourDuMois: number
  categorie: CategoryId
  compteId: string
  /** Virement seulement : compte d'arrivée. */
  versCompteId?: string
  /** Premier jour du mois de départ (YYYY-MM-DD). */
  dateDebut: string
  dateFin?: string
  /** Dernier mois (YYYY-MM) pour lequel l'occurrence a été générée. */
  derniereGeneration?: string
}

export interface Budget {
  categorie: CategoryId
  plafondMensuel: number
}

export interface Goal {
  id: string
  nom: string
  montantCible: number
  echeance: string
  montantActuel: number
}

/** Contenu d'une sauvegarde (export JSON, copie de sécurité). */
export interface BackupData {
  accounts: Account[]
  transactions: Transaction[]
  recurring: Recurring[]
  budgets: Budget[]
  goals: Goal[]
}

/** Copie de sécurité gardée sur l'appareil (effacée avec l'app). */
export interface Snapshot {
  id: string
  /** Instant ISO. */
  createdAt: string
  /** auto : copie du jour ; import / restore : prise juste avant de remplacer les données. */
  reason: 'auto' | 'import' | 'restore'
  data: BackupData
}
