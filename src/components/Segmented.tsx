import { GlassTabs } from './liquid-glass'

interface Props<T extends string> {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  label: string
}

/**
 * Contrôle segmenté en verre (GlassTabs de Liquid Glass) : la sélection voyage d'une option à
 * l'autre comme une lentille qui courbe les libellés qu'elle traverse. Clavier (flèches, un seul
 * arrêt de tabulation) et ARIA viennent d'UI SDK. Toute la largeur, options de même largeur.
 */
export function Segmented<T extends string>({ value, options, onChange, label }: Props<T>) {
  return (
    <GlassTabs<T>
      aria-label={label}
      size="lg"
      value={value}
      onValueChange={onChange}
      options={options}
      highlightClassName="bg-white dark:bg-(--color-segment)"
      // Libellés non choisis : gris du kit assombri en thème clair, pour le contraste AA.
      className="[--color-neutral-500:#56535f] grid! w-full auto-cols-fr grid-flow-col"
    />
  )
}
