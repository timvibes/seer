import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { KitPage } from './kit/KitPage.tsx'

// ?kit opens the redesign's test page (DECISIONS D27, stage 1) — no sign-in, no game.
const kit = new URLSearchParams(location.search).has('kit')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {kit ? <KitPage /> : <App />}
  </StrictMode>,
)
