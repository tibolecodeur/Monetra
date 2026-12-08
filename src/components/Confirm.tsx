import { useCallback, useState, type ReactNode } from 'react'
import { ConfirmContext, type ConfirmOptions } from '../lib/confirm'
import {
  createConfirm,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from './liquid-glass/glass-dialog'

/**
 * Confirmation en verre (GlassDialog « alert » de Liquid Glass), à la place de window.confirm :
 * la page s'assombrit, un volet de verre monte au centre. Un clic dehors ne ferme pas, le focus
 * commence sur « Annuler » (la réponse qui ne perd rien), Échap annule.
 * Une seule boîte pour toute l'app : useConfirm()({ title, message, confirmLabel }).
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [ask] = useState(() => createConfirm())
  const [question, setQuestion] = useState<ConfirmOptions | null>(null)

  const confirm = useCallback(
    (options: ConfirmOptions) => {
      setQuestion(options)
      return ask()
    },
    [ask],
  )

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <GlassDialog alert controller={ask.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>{question?.title}</GlassDialogTitle>
          {question?.message && <GlassDialogDescription>{question.message}</GlassDialogDescription>}
          <GlassDialogFooter>
            <GlassDialogClose>Annuler</GlassDialogClose>
            <GlassDialogClose
              variant={question?.destructive ? 'destructive' : 'solid'}
              // L'action principale dans le violet de l'app plutôt que le bleu système du kit.
              className={question?.destructive ? '' : 'bg-(--color-accent)! text-(--color-on-accent)!'}
              value="confirm"
            >
              {question?.confirmLabel}
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </ConfirmContext.Provider>
  )
}
