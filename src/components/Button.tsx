import type { ReactNode } from 'react'
import { GlassButton, type GlassButtonProps } from './liquid-glass'

/**
 * Bouton de l'app, en verre (Liquid Glass) : un seul endroit pour les variantes.
 * - primary : verre teinté violet, l'action principale d'un écran ou d'une feuille ;
 * - secondary : verre teinté de la surface, les actions d'appoint ;
 * - danger : verre teinté rouge doux, la suppression ;
 * - light : verre teinté blanc, sur les îlots sombres ;
 * - inverse : la couleur du texte en fond (blanc en sombre, encre en clair) ;
 * - clear : verre clair qui courbe ce qu'il y a derrière (sur l'îlot violet de l'accueil).
 * Les couleurs viennent des jetons de index.css : le verre suit le thème clair et sombre.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'light' | 'inverse' | 'clear'

const VARIANTS: Record<ButtonVariant, Pick<GlassButtonProps, 'material' | 'tint'> & { className: string }> = {
  primary: { material: 'tinted', className: 'bg-(--color-accent) text-(--color-on-accent)' },
  secondary: { material: 'tinted', className: 'border border-(--surface-edge) bg-(--surface-2) text-(--color-text)' },
  danger: { material: 'tinted', className: 'bg-(--color-danger-soft) text-(--color-danger)' },
  light: { material: 'tinted', className: 'bg-white text-[#0b0a10]' },
  inverse: { material: 'tinted', className: 'bg-(--color-text) text-(--color-bg)' },
  clear: { material: 'clear', tint: 0.18, className: 'text-white' },
}

type Props = Omit<GlassButtonProps, 'material' | 'tint' | 'children'> & {
  variant?: ButtonVariant
  /** Toute la largeur de son conteneur. */
  block?: boolean
  children: ReactNode
}

export function Button({ variant = 'primary', block = false, size = 'lg', className = '', ...rest }: Props) {
  const v = VARIANTS[variant]
  return (
    <GlassButton
      size={size}
      material={v.material}
      tint={v.tint}
      className={`${v.className}${block ? ' w-full' : ''} ${className}`}
      {...rest}
    />
  )
}
