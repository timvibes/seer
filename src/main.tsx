import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

// ?kit opens the redesign's test page (DECISIONS D27, stage 1) — no sign-in, no game.
// Each is loaded only when needed, so the kit page never touches the database
// connection (and still opens where no Supabase settings exist).
const kit = new URLSearchParams(location.search).has('kit')
const App = lazy(() => import('./App.tsx'))
const KitPage = lazy(() => import('./kit/KitPage.tsx').then((m) => ({ default: m.KitPage })))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense>{kit ? <KitPage /> : <App />}</Suspense>
  </StrictMode>,
)
