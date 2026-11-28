import { useState } from 'react'
import { testersAllowed } from '../lib/tester'

// Test players in one tab (DECISIONS D32): open `?testers=ROOMCODE` (optionally `&n=6`)
// and every player phone sits side by side, each its own login, joined to the room as
// A, B, C…. Click and hold in any of them as on a phone. For testing the player screens
// on a laptop; never on the live site (lib/tester.ts).

const W = 390 // a phone's width and visible height, as in the automated tests
const H = 664
const ZOOMS = [0.5, 0.65, 0.8, 1]
const NAMES = 'ABCDEFGHIJKL'.split('')

export function TestersPage() {
  const params = new URLSearchParams(location.search)
  const code = (params.get('testers') ?? '').trim().toUpperCase()
  const n = Math.min(NAMES.length, Math.max(1, Number(params.get('n')) || 8))
  const [zoom, setZoom] = useState(() => {
    try {
      return Number(localStorage.getItem('seer.testers.zoom')) || 0.65
    } catch {
      return 0.65
    }
  })
  const [reloads, setReloads] = useState<Record<string, number>>({})
  const [form, setForm] = useState({ code: '', n: '8' })

  const page = 'min-h-screen bg-[#16181d] p-4 text-[#e8e6e1] font-sans'
  const btn = 'rounded border border-[#4a4f5a] px-3 py-1.5 text-sm font-bold'

  if (!testersAllowed)
    return <main className={page}>Test players only work on preview links and local test runs, not on the live site.</main>

  if (!code)
    return (
      <main className={page}>
        <form
          className="flex max-w-sm flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (form.code.trim()) location.search = `?testers=${form.code.trim().toUpperCase()}&n=${form.n}`
          }}
        >
          <h1 className="m-0 text-xl font-bold">Test players</h1>
          <p className="m-0 text-sm text-[#a5a8b0]">Create a game on your phone, then enter its room code here. Each player joins with its own login.</p>
          <input
            aria-label="Room code"
            placeholder="Room code"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            className="rounded border border-[#4a4f5a] bg-transparent px-3 py-2 uppercase tracking-widest"
          />
          <label className="flex items-center gap-2 text-sm">
            Players
            <input
              type="number"
              min={1}
              max={NAMES.length}
              value={form.n}
              onChange={(e) => setForm({ ...form, n: e.target.value })}
              className="w-16 rounded border border-[#4a4f5a] bg-transparent px-2 py-1"
            />
          </label>
          <button type="submit" className={btn}>
            Open the players
          </button>
        </form>
      </main>
    )

  return (
    <main className={page}>
      <header className="mb-3 flex flex-wrap items-center gap-3">
        <b>
          Room {code} · {n} test players
        </b>
        <span className="flex gap-1" role="group" aria-label="Zoom">
          {ZOOMS.map((z) => (
            <button
              key={z}
              type="button"
              aria-pressed={z === zoom}
              onClick={() => {
                setZoom(z)
                try {
                  localStorage.setItem('seer.testers.zoom', String(z))
                } catch {
                  // storage blocked: the zoom resets on reload
                }
              }}
              className={`${btn} ${z === zoom ? 'bg-[#e8e6e1] text-[#16181d]' : ''}`}
            >
              {Math.round(z * 100)}%
            </button>
          ))}
        </span>
        <span className="text-sm text-[#a5a8b0]">Each phone is its own player. Click and hold as you would tap.</span>
      </header>
      <div className="flex flex-wrap gap-4">
        {NAMES.slice(0, n).map((name) => (
          <section key={name} className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-sm">
              <b>{name}</b>
              <button type="button" className="text-[#a5a8b0] underline" onClick={() => setReloads({ ...reloads, [name]: (reloads[name] ?? 0) + 1 })}>
                Reload
              </button>
            </div>
            <div className="overflow-hidden rounded-lg border border-[#4a4f5a]" style={{ width: W * zoom, height: H * zoom }}>
              <iframe
                key={reloads[name] ?? 0}
                title={`Player ${name}`}
                data-testid="tester-phone"
                src={`/?code=${code}&as=${name}`}
                width={W}
                height={H}
                className="origin-top-left border-0"
                style={{ transform: `scale(${zoom})` }}
              />
            </div>
          </section>
        ))}
      </div>
    </main>
  )
}
