// Read-only look at one game, by room code, for debugging a playtest (DECISIONS D35).
// Run from GitHub ("Inspect game" workflow) with PROJECT_REF and SUPABASE_ACCESS_TOKEN.
// Prints the players (seat, name), their cards (role, on top at deal, on top now, dead)
// and the game's event log. Only SELECTs: it never changes anything.
const code = (process.argv[2] ?? '').toUpperCase()
if (!/^[A-Z0-9]{4,8}$/.test(code)) throw new Error('Give a room code')
const { PROJECT_REF, SUPABASE_ACCESS_TOKEN } = process.env

async function q(sql) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql, read_only: true }),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`)
  return res.json()
}

const games = await q(`select id, status, scenario, phase_kind, phase_number, committed_seq, created_at from games where code = '${code}'`)
if (games.length === 0) {
  console.log(`No game ${code} on ${PROJECT_REF}`)
  process.exit(0)
}
const g = games[0]
console.log('GAME', JSON.stringify(g))
const rows = await q(`
  select p.seat, p.display_name, c.role, c.base_active, c.is_active, c.killed
  from players p left join cards c on c.player_id = p.id
  where p.game_id = '${g.id}' order by p.seat, c.base_active desc`)
console.log('\nSEAT  NAME          ROLE                  TOP@DEAL  TOP-NOW  DEAD')
for (const r of rows)
  console.log(
    `${String(r.seat ?? '-').padEnd(6)}${String(r.display_name).padEnd(14)}${String(r.role).padEnd(22)}${String(r.base_active).padEnd(10)}${String(r.is_active).padEnd(9)}${r.killed}`,
  )
const seatOf = Object.fromEntries((await q(`select id, seat from players where game_id = '${g.id}'`)).map((p) => [p.id, `seat ${p.seat}`]))
const ev = await q(`select seq, type, payload from game_events where game_id = '${g.id}' order by seq`)
console.log('\nEVENTS (player ids shown as seats)')
for (const e of ev) {
  const text = JSON.stringify(e.payload ?? {}).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, (id) => seatOf[id] ?? id)
  console.log(`${String(e.seq).padStart(4)} ${e.type.padEnd(18)} ${e.seq > g.committed_seq ? '(undone) ' : ''}${text}`)
}
