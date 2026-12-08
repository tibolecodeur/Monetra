import { useCallback, type ReactNode } from 'react'
import { ToastContext, type ToastOptions } from '../lib/toast'
import { GlassToaster, toast } from './liquid-glass/glass-toast'

/**
 * Toasts en verre (GlassToaster de Liquid Glass) : la page se penche vers l'endroit où le toast
 * va se poser, il en sort, puis une onde repart. En haut de l'écran, comme une notification ;
 * il se balaie pour le fermer. File, minuteurs, balayage et annonces : UI SDK.
 * L'API de l'app ne change pas : useToast()({ message, action }).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const show = useCallback((options: ToastOptions) => {
    const { message, action } = options
    toast.success(message, {
      // Avec une action (Annuler), on laisse le temps de la lire et d'y revenir.
      duration: action ? 5000 : 3000,
      action: action && { label: action.label, onAction: () => action.onAction() },
    })
  }, [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <GlassToaster
        side="top"
        align="center"
        title="Notifications"
        aria-label="Notifications"
        labels={{ less: 'Réduire', clear: 'Effacer' }}
      />
    </ToastContext.Provider>
  )
}
