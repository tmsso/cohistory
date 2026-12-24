import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.tsx'
import { CrashScreen } from './components/CrashScreen'
import { initPwa } from './lib/pwa'

if (import.meta.env.MODE === 'e2e') await import('./testHook')

initPwa()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </StrictMode>,
)
