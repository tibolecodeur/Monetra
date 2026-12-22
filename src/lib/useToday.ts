import { useEffect, useState } from 'react'
import { today } from './dates'

/** Date du jour (YYYY-MM-DD), tenue à jour : à minuit app ouverte, et au retour au premier plan. */
export function useToday(): string {
  const [day, setDay] = useState(today)
  useEffect(() => {
    const refresh = () => setDay(today())
    const id = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return day
}
