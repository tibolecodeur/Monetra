import { MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/instrument-serif/400.css'
import App from './App.tsx'
import { ContextMenuProvider } from './components/ContextMenu'
import { ToastProvider } from './components/Toast'
import './tailwind.css'
import './index.css'
import { watchSystemTheme } from './lib/prefs'
import { requestPersistence } from './lib/safety'
import { ConfirmProvider } from './components/Confirm'

// iOS n'applique :active au toucher que si un écouteur touchstart existe : tout le retour
// au toucher de l'app est en CSS (:active), sans JavaScript.
document.addEventListener('touchstart', () => {}, { passive: true })
watchSystemTheme()
// Données 100 % locales : on demande au navigateur de ne jamais les effacer de lui-même.
void requestPersistence()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* « user » : les animations de transformation sont coupées si le système demande moins de mouvement. */}
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <ConfirmProvider>
          <ContextMenuProvider>
            <App />
          </ContextMenuProvider>
        </ConfirmProvider>
      </ToastProvider>
    </MotionConfig>
  </StrictMode>,
)
