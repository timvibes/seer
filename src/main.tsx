import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

// ?kit opens the redesign's test page (DECISIONS D27, stage 1) — no sign-in, no game.
// Each is loaded only when needed, so the kit page never touches the database
// connection (and still opens where no Supabase settings exist).
const kit = new URLSearchParams(location.search).has('kit')
// ?testers=ROOMCODE: several player phones side by side, each its own login (D32).
const testers = new URLSearchParams(location.search).has('testers')
const App = lazy(() => import('./App.tsx'))
const KitPage = lazy(() => import('./kit/KitPage.tsx').then((m) => ({ default: m.KitPage })))
const TestersPage = lazy(() => import('./testers/TestersPage.tsx').then((m) => ({ default: m.TestersPage })))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense>{kit ? <KitPage /> : testers ? <TestersPage /> : <App />}</Suspense>
  </StrictMode>,
)
