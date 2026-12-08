import { createContext, useContext } from 'react'

export interface ConfirmOptions {
  /** Ce qui va se passer, en une phrase qui finit par « ? ». */
  title: string
  /** Seulement ce que le titre ne dit pas. */
  message?: string
  /** Le verbe de l'action (« Supprimer », « Importer »), jamais « Oui » ni « OK ». */
  confirmLabel: string
  /** Rouge : pour une action qui détruit ce que l'utilisateur n'a pas choisi de détruire. */
  destructive?: boolean
}

/** Pose une question avant une action irréversible ; résout `true` seulement si l'utilisateur confirme. */
export const ConfirmContext = createContext<(options: ConfirmOptions) => Promise<boolean>>(async () => false)

export function useConfirm() {
  return useContext(ConfirmContext)
}
