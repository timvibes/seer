// Round 0 (the map) and Round 1 (the kit) in the Grimm skin.
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'project');

const P = { pitch: '#0A0908', soot: '#16130F', raised: '#1F1A15', thorn: '#2E2924', dim: '#5D564D', bone: '#E4E2DA', frost: '#C9C6BC', ash: '#9F9A8F', blood: '#C2342B' };
const H = "'Pirata One', serif", S = "'Alegreya', serif", U = "'Alegreya Sans', sans-serif";
const BG = `radial-gradient(120% 70% at 50% 30%, #13110E 0%, ${P.pitch} 70%)`;

function wrap(title, w, h, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=Pirata+One&amp;family=Alegreya:ital,wght@0,500;1,500&amp;family=Alegreya+Sans:wght@400;500;700&amp;display=swap" rel="stylesheet">
<style>
body{margin:0}
summary{list-style:none}summary::-webkit-details-marker{display:none}
</style>
</helmet>
${body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${w},"height":${h}}}'>
class Component extends DCLogic {
  renderVals() { return {} }
}
</script>
</body>
</html>
`;
}

const label = (t, c = P.ash) => `<span style="font-family: ${U}; font-size: 13px; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; color: ${c}">${t}</span>`;
const primary = (t, bg = P.bone, fg = P.pitch) => `<button type="button" style="width: 100%; height: 58px; border: 0; border-radius: 4px; background: ${bg}; color: ${fg}; font-family: ${U}; font-weight: 700; font-size: 19px; letter-spacing: 0.02em">${t}</button>`;
const quiet = (t) => `<button type="button" style="width: 100%; height: 44px; border: 0; background: transparent; color: ${P.ash}; font-family: ${U}; font-size: 16px">${t}</button>`;
const menuBtn = `<button type="button" aria-label="Menu" style="width: 44px; height: 44px; flex: none; border-radius: 4px; border: 1px solid ${P.thorn}; background: transparent; color: ${P.frost}; font-size: 22px; line-height: 1">⋯</button>`;
const say = (t, size = 25) => `<div style="display: flex; flex-direction: column; gap: 5px">${label('Say')}<p style="margin: 0; font-family: ${S}; font-style: italic; font-weight: 500; font-size: ${size}px; line-height: 1.26; color: ${P.bone}">${t}</p></div>`;
const doo = (t) => `<div style="display: flex; flex-direction: column; gap: 5px">${label('Do')}<p style="margin: 0; font-family: ${U}; font-size: 17px; line-height: 1.4; color: ${P.frost}">${t}</p></div>`;
const why = (q, a, open) => `<details${open ? ' open' : ''} style="padding: 11px 14px; border-radius: 4px; border: 1px solid ${P.thorn}; background: ${P.soot}"><summary style="font-family: ${U}; font-size: 16px; font-weight: 700; cursor: pointer; color: ${P.frost}; min-height: 22px">Why? · ${q}</summary><p style="margin: 8px 0 0; font-family: ${U}; font-size: 15px; line-height: 1.45; color: ${P.frost}">${a}</p></details>`;
const hatch = (id, c, w = 1.4, s = 4) => `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><line x1="0" y1="0" x2="0" y2="${s}" stroke="${c}" stroke-width="${w}"></line></pattern>`;

// ---------- the top bar: three kinds of marks ----------
const NIGHT = ['Guardian', 'Wolves', 'Gargoyle', 'Seer', 'Gravekeeper', 'Witch: save', 'Witch: poison', 'Dawn'];
const DAY = ['Mayor', 'News', 'Speaking', 'Accusation', 'Vote'];
let uid = 0;
function marks(kind, n, cur, w = 350) {
  const gap = w / n, r = Math.min(11, gap / 2 - 5), cy = 17;
  let s = '', defs = '';
  for (let i = 0; i < n; i++) {
    const cx = gap * i + gap / 2;
    const done = i < cur, now = i === cur;
    const col = done ? P.frost : now ? P.bone : P.dim;
    if (kind === 'scratch') {
      s += `<path d="M${cx + 4} ${cy - 11} l-8 22" stroke="${now ? P.bone : col}" stroke-width="${now ? 4.5 : 3}" stroke-linecap="round"></path>`;
      if (now) s += `<path d="M${cx - 9} ${cy + 15} h18" stroke="${P.bone}" stroke-width="2"></path>`;
      continue;
    }
    const id = `m${++uid}`;
    // lit fraction: waxing grows towards full; the eclipse shrinks towards dark.
    const f = kind === 'moon' ? (i + 1) / n : 1 - (i + 1) / n;
    // the shadow disc slides off to the left as the moon waxes; for the eclipse it slides in from the right
    const sx = kind === 'moon' ? cx - 2 * r * f : cx + 2 * r * f;
    defs += `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"></circle></clipPath>`;
    s += `<g clip-path="url(#${id})"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}"></circle><circle cx="${sx}" cy="${cy}" r="${r}" fill="${P.pitch}"></circle></g>`;
    s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${col}" stroke-width="1.2"></circle>`;
    if (now) s += `<circle cx="${cx}" cy="${cy}" r="${r + 4.5}" fill="none" stroke="${P.bone}" stroke-width="1.6"></circle>`;
  }
  return `<svg width="${w}" height="36" viewBox="0 0 ${w} 36" role="img" aria-label="Step ${cur + 1} of ${n}"><defs>${defs}</defs>${s}</svg>`;
}
function topbar(kind, chapter, steps, cur, w = 350) {
  return `<div style="width: ${w}px; display: flex; flex-direction: column; gap: 8px">
    <div style="display: flex; align-items: center; justify-content: space-between">
      <span style="font-family: ${H}; font-size: 28px; line-height: 1; color: ${P.bone}">${chapter}</span>
      ${menuBtn}
    </div>
    ${marks(kind, steps.length, cur, w)}
    <div style="display: flex; justify-content: space-between; align-items: baseline; font-family: ${U}">
      <span style="font-size: 16px; font-weight: 700; color: ${P.bone}">${steps[cur]} <span style="font-weight: 400; color: ${P.ash}">· ${cur + 1} of ${steps.length}</span></span>
    </div>
  </div>`;
}

// ---------- the seat circle ----------
const NAMES = ['Anna', 'Ben', 'Cleo', 'Dan', 'Eva', 'Finn', 'Gus', 'Hana', 'Ivo', 'Jule', 'Kai', 'Lea'];
// cards left per seat, plus marks: holder (being called), chosen, mayor, speaker, spoken, voter
const SEATS8 = { 1: { c: 2 }, 2: { c: 1 }, 3: { c: 2, holder: 1 }, 4: { c: 2, mayor: 1 }, 5: { c: 2, chosen: 1 }, 6: { c: 1 }, 7: { c: 0 }, 8: { c: 2 } };
const SEATS12 = { 1: { c: 2 }, 2: { c: 1 }, 3: { c: 2, holder: 1 }, 4: { c: 2, mayor: 1 }, 5: { c: 2, chosen: 1 }, 6: { c: 1 }, 7: { c: 0 }, 8: { c: 2 }, 9: { c: 2 }, 10: { c: 0 }, 11: { c: 1 }, 12: { c: 2 } };

const crown = (x, y) => `<svg width="18" height="13" viewBox="0 0 18 13" aria-hidden="true" style="position: absolute; left: ${x - 9}px; top: ${y - 6}px"><path d="M1 12 L2 3 L6 7 L9 1 L12 7 L16 3 L17 12 Z" fill="${P.bone}" stroke="${P.pitch}" stroke-width="1"></path></svg>`;

function ring({ n = 8, D = 330, t = 54, seats = SEATS8, option = 'cards', center = '', names = false }) {
  const R = D / 2 - t / 2 - (option === 'cards' ? 16 : 6);
  const c = D / 2;
  let out = '';
  // the drawn table: two etched rings
  const tid = `t${++uid}`;
  out += `<svg width="${D}" height="${D}" viewBox="0 0 ${D} ${D}" aria-hidden="true" style="position: absolute; left: 0; top: 0"><defs>${hatch(tid, '#1D1915', 1.2, 5)}</defs><circle cx="${c}" cy="${c}" r="${R - t / 2 - 8}" fill="url(#${tid})" stroke="${P.thorn}" stroke-width="1.5"></circle><circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="${P.thorn}" stroke-width="1" stroke-dasharray="2 5"></circle></svg>`;
  if (center) out += `<div style="position: absolute; left: ${c - (R - t / 2 - 14)}px; top: ${c - (R - t / 2 - 14)}px; width: ${2 * (R - t / 2 - 14)}px; height: ${2 * (R - t / 2 - 14)}px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 2px">${center}</div>`;
  for (let i = 1; i <= n; i++) {
    const a = (-90 + (360 * (i - 1)) / n) * Math.PI / 180;
    out += seat(i, seats[i] || { c: 2 }, c + R * Math.cos(a), c + R * Math.sin(a), a, t, option, names);
  }
  return `<div style="position: relative; width: ${D}px; height: ${D}px; flex: none">${out}</div>`;
}

// One seat centred on (x, y); `a` is the outward direction, for the marks around it.
function seat(i, st, x, y, a, t, option, names) {
  let out = '';
  const dead = st.c === 0;
  const off = (d) => [x + d * Math.cos(a), y + d * Math.sin(a)];
  let border = `1.5px solid ${P.thorn}`, bg = P.soot, fg = P.bone;
  if (st.holder) { border = `2px dashed ${P.frost}`; bg = 'transparent'; fg = P.ash; }
  if (st.chosen || st.speaker) { border = `3px solid ${P.bone}`; bg = P.raised; }
  if (st.spoken) { fg = P.ash; }
  if (dead) { border = `1px solid #221E1A`; bg = 'transparent'; fg = '#4A443D'; }
  const ringBorder = option === 'rim' && !dead ? 'none' : border;
  const outline = option === 'rim' && !dead ? (st.holder ? `outline: 2px dashed ${P.frost}; outline-offset: 3px;` : (st.chosen || st.speaker) ? `outline: 3px solid ${P.bone}; outline-offset: 3px;` : '') : '';
  let inner = `<span style="font-family: ${U}; font-weight: 700; font-size: ${t >= 50 ? 21 : 17}px; line-height: 1; color: ${fg}">${i}</span>`;
  if (option === 'scratch') {
    const s1 = st.c >= 1 ? P.frost : P.blood, s2 = st.c >= 2 ? P.frost : P.blood;
    inner = `<span style="display: flex; flex-direction: column; align-items: center; gap: 3px"><span style="font-family: ${U}; font-weight: 700; font-size: ${t >= 50 ? 19 : 15}px; line-height: 1; color: ${fg}">${i}</span>${dead ? '' : `<svg width="16" height="9" viewBox="0 0 16 9" aria-hidden="true"><path d="M5 1 l-2 7" stroke="${s1}" stroke-width="2" stroke-linecap="round"></path><path d="M12 1 l-2 7" stroke="${s2}" stroke-width="2" stroke-linecap="round"></path>${st.c < 2 ? `<path d="M8 4.5 h6" stroke="${P.blood}" stroke-width="2" stroke-linecap="round"></path>` : ''}</svg>`}</span>`;
  }
  let rim = '';
  if (option === 'rim' && !dead) {
    const rr = t / 2 - 2, k = 2 * Math.PI * rr;
    const left = st.c >= 1 ? P.frost : '#3A342E', right = st.c >= 2 ? P.frost : '#3A342E';
    rim = `<svg width="${t}" height="${t}" viewBox="0 0 ${t} ${t}" aria-hidden="true" style="position: absolute; left: 0; top: 0; transform: rotate(-90deg)"><circle cx="${t / 2}" cy="${t / 2}" r="${rr}" fill="none" stroke="${right}" stroke-width="3" stroke-dasharray="${k / 2 - 6} ${k / 2 + 6}" stroke-dashoffset="-3"></circle><circle cx="${t / 2}" cy="${t / 2}" r="${rr}" fill="none" stroke="${left}" stroke-width="3" stroke-dasharray="${k / 2 - 6} ${k / 2 + 6}" stroke-dashoffset="${-k / 2 - 3}"></circle></svg>`;
    if (st.c < 2) rim += `<svg width="${t}" height="${t}" viewBox="0 0 ${t} ${t}" aria-hidden="true" style="position: absolute; left: 0; top: 0"><path d="M${t / 2 - rr - 5} ${t / 2 - 6} l10 12" stroke="${P.blood}" stroke-width="2.4" stroke-linecap="round"></path></svg>`;
  }
  const slash = dead ? `<svg width="${t}" height="${t}" viewBox="0 0 ${t} ${t}" aria-hidden="true" style="position: absolute; left: 0; top: 0"><path d="M${t * 0.22} ${t * 0.78} L${t * 0.78} ${t * 0.22}" stroke="${P.blood}" stroke-width="2.2" stroke-linecap="round" opacity="0.85"></path></svg>` : '';
  const nm = NAMES[i - 1];
  out += `<button type="button" aria-label="Seat ${i}, ${nm}${dead ? ', out' : `, ${st.c} card${st.c === 1 ? '' : 's'} left`}" style="position: absolute; left: ${x - t / 2}px; top: ${y - t / 2}px; width: ${t}px; height: ${t}px; padding: 0; border-radius: 50%; border: ${ringBorder}; ${outline} box-sizing: border-box; background: ${bg}; display: flex; align-items: center; justify-content: center">${inner}${rim}${slash}</button>`;
  // two little cards just outside the seat
  if (option === 'cards' && !dead) {
    const [ox, oy] = off(t / 2 + 11);
    const card = (dx, alive) => `<span style="position: absolute; left: ${ox + dx - 4.5}px; top: ${oy - 6.5}px; width: 9px; height: 13px; box-sizing: border-box; border-radius: 1.5px; ${alive ? `background: ${P.frost}` : `border: 1.2px solid ${P.dim}`}"></span>`;
    out += card(-6, st.c >= 1) + card(6, st.c >= 2);
    if (st.c < 2) out += `<svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true" style="position: absolute; left: ${ox + 6 - 7}px; top: ${oy - 8}px"><path d="M2 14 L12 2" stroke="${P.blood}" stroke-width="2" stroke-linecap="round"></path></svg>`;
  }
  if (st.mayor) {
    const [mx, my] = off(-(t / 2 + 3));
    out += crown(mx, my);
  }
  if (st.voter) {
    const [vx, vy] = off(t / 2 + 4);
    out += `<span style="position: absolute; left: ${vx - 10}px; top: ${vy - 10}px; width: 20px; height: 20px; border-radius: 50%; background: ${P.bone}; color: ${P.pitch}; font-family: ${U}; font-weight: 700; font-size: 13px; display: flex; align-items: center; justify-content: center">✓</span>`;
  }
  if (names) {
    const [nx, ny] = off(t / 2 + 30);
    out += `<span style="position: absolute; left: ${nx - 30}px; top: ${ny - 9}px; width: 60px; text-align: center; font-family: ${U}; font-size: 13px; color: ${dead ? '#4A443D' : P.ash}">${nm}</span>`;
  }
  return out;
}

// ---------- page chrome ----------
const sheet = (kicker, title, intro, w, h, inner) => `<div style="width: ${w}px; height: ${h}px; box-sizing: border-box; padding: 34px 40px; background: ${BG}; color: ${P.bone}; font-family: ${U}; display: flex; flex-direction: column; gap: 22px">
  <div style="display: flex; flex-direction: column; gap: 6px; max-width: 760px">
    ${label(kicker)}
    <h1 style="margin: 0; font-family: ${H}; font-weight: 400; font-size: 44px; line-height: 1">${title}</h1>
    <p style="margin: 0; font-size: 17px; line-height: 1.45; color: ${P.frost}">${intro}</p>
  </div>
  ${inner}
</div>`;
const opt = (n, name, body, w) => `<div style="width: ${w}px; flex: none; display: flex; flex-direction: column; gap: 12px">
  <div style="display: flex; align-items: baseline; gap: 10px"><span style="font-family: ${H}; font-size: 30px; line-height: 1">${n}</span><span style="font-size: 18px; font-weight: 700">${name}</span></div>
  ${body}
</div>`;
const notes = (items, w = 360) => `<div style="width: ${w}px; flex: none; display: flex; flex-direction: column; gap: 14px">${items.map(([h, t]) => `<div style="display: flex; flex-direction: column; gap: 4px; padding-left: 14px; border-left: 2px solid ${P.thorn}"><span style="font-size: 16px; font-weight: 700; color: ${P.bone}">${h}</span><span style="font-size: 15px; line-height: 1.45; color: ${P.frost}">${t}</span></div>`).join('')}</div>`;
const phone = (inner, h = 844) => `<div style="width: 390px; height: ${h}px; flex: none; box-sizing: border-box; padding: 20px 20px 22px; border-radius: 22px; border: 1px solid ${P.thorn}; background: ${BG}; display: flex; flex-direction: column; gap: 14px; overflow: hidden">${inner}</div>`;
const tag = (t) => `<span style="font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: ${P.pitch}; background: ${P.frost}; padding: 2px 7px; border-radius: 3px">${t}</span>`;
const callout = (n) => `<span style="flex: none; width: 24px; height: 24px; border-radius: 50%; background: ${P.bone}; color: ${P.pitch}; font-family: ${U}; font-size: 14px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center">${n}</span>`;

const files = {};

// ================= R0 · the map =================
const moment = (t, d, flags = []) => `<div style="padding: 10px 12px; border-radius: 4px; border: 1px solid ${P.thorn}; background: ${P.soot}; display: flex; flex-direction: column; gap: 4px">
  <span style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap"><span style="font-size: 15px; font-weight: 700; color: ${P.bone}">${t}</span>${flags.includes('new') ? tag('new') : ''}${flags.includes('moment') ? `<span style="font-size: 13px; color: ${P.ash}">◐ full screen</span>` : ''}</span>
  ${d ? `<span style="font-size: 14px; line-height: 1.4; color: ${P.frost}">${d}</span>` : ''}
</div>`;
const col = (num, name, round, items, w = 250) => `<div style="width: ${w}px; flex: none; display: flex; flex-direction: column; gap: 8px">
  <div style="display: flex; flex-direction: column; gap: 2px; padding-bottom: 6px; border-bottom: 2px solid ${P.thorn}"><span style="font-family: ${H}; font-size: 30px; line-height: 1">${num} · ${name}</span><span style="font-size: 13px; letter-spacing: 0.14em; text-transform: uppercase; color: ${P.ash}">${round}</span></div>
  ${items.join('\n')}
</div>`;
const arrow = `<span aria-hidden="true" style="flex: none; align-self: flex-start; margin-top: 18px; color: ${P.dim}; font-size: 22px">›</span>`;
files['R0-map'] = ['Round 0 · the map', 1980, 1040, sheet('Round 0 · the map', 'Every moment of a game', 'Everything the GM goes through, in order, from opening the app to the last card. Each column says which round draws it. <b>New</b> marks moments the app does not have today. Tell me if a moment is missing or in the wrong place.', 1980, 1040, `<div style="display: flex; gap: 10px; align-items: flex-start">
  ${col('I', 'Setup', 'GM · round 4', [
    moment('Create or join', 'One big choice on the first screen.'),
    moment('How many at the table?', 'Count everyone who plays. You, the GM, are not counted.'),
    moment('Which tale?', 'The scenarios that fit this count, each explained, one marked recommended.', ['new']),
    moment('The deck', 'The roles in play, each with one line on what it does. Recommended, changeable.', ['new']),
    moment('House rules', 'Discussion mode, timers, theme options. Folded away unless you want them.'),
    moment('Gather the players', 'Room code and QR; names appear as phones join.'),
    moment('Seat the table', 'Drag each name to the seat they really sit in.', ['new']),
    moment('Deal and check', 'Every hand on screen; Redeal or Begin.'),
    moment('Everyone picks their active card', 'GM sees “6 of 8 ready”.'),
  ])}
  ${arrow}
  ${col('II', 'Night', 'GM · round 2', [
    moment('Night falls', 'Close your eyes.', ['moment']),
    moment('Night 1 only: Double Villagers meet', 'If that option is on.'),
    moment('A real call', 'Who holds it, what to say, what to do, tap the seat.'),
    moment('An act-it-out call', 'The holder is out or has no power left; read it anyway, so the table hears nothing different.'),
    moment('A private answer', 'Signal it, show it on your screen, or send it to their phone.'),
    moment('Order in Gravewatch', 'Guardian, Wolves, Gargoyle, Seer, Gravekeeper, Witch: save, Witch: poison.'),
    moment('Dawn', 'The server works out the night.'),
  ])}
  ${arrow}
  ${col('III', 'Morning', 'GM · round 3', [
    moment('Day breaks', 'Open your eyes.', ['moment']),
    moment('Day 1 only: the Mayor election', 'Candidates step forward, 30 s each, the others vote. A tie: 30 s again and a second vote. Still tied: no Mayor.', ['new']),
    moment('The night’s news', 'Who lost a card and who is out. Never which card.'),
    moment('Owed shots', 'A Hunter killed in the night picks a target; chains play out in order.'),
  ])}
  ${arrow}
  ${col('IV', 'Day', 'GM · round 3', [
    moment('The speaking round', 'The Mayor names who starts; 60 s each around the circle, plus a timer for the whole round. Or free speech.', ['new']),
    moment('Free discussion', 'A short open talk.'),
    moment('Anytime until the vote', 'The Priest’s ability; a wolf’s sacrifice, which ends the day.'),
    moment('The Mayor’s accusation', 'Optional. The accused defends for 30 s; the Mayor says if it stands (worth 1.5).', ['new']),
    moment('The vote', 'Count the hands; the app shows the bar to clear and who goes.'),
    moment('Cast out', 'A card is lost; Recluse and Hunter effects follow.'),
    moment('Is the tale over?', 'Win check, then night falls again.'),
  ])}
  ${arrow}
  ${col('V', 'The end', 'Both · round 5', [
    moment('Who won, and why', '', ['moment']),
    moment('Every card revealed', 'By seat, both cards.'),
    moment('Play again', 'Same table, same seats, a new deal.', ['new']),
  ], 200)}
  <div style="width: 2px; align-self: stretch; background: ${P.thorn}; margin: 0 6px"></div>
  ${col('VI', 'Anytime', 'GM · round 1', [
    moment('Where am I?', 'The top bar: this night or day, and the step in it.'),
    moment('The seat circle', 'Who is alive, cards left, the Mayor.'),
    moment('The menu', 'Rewind, Players and cards, What does this role do?, Settings, End the game.'),
    moment('What does this role do?', 'A plain explanation of any role, mid-game.', ['new']),
  ], 220)}
  ${col('VII', 'A player’s phone', 'Player · round 5', [
    moment('Join', 'Code or QR, then a name.'),
    moment('Waiting', 'Until the GM deals.'),
    moment('Your two cards', 'Choose which is active.'),
    moment('Night', 'A dark, calm screen to lay face down.'),
    moment('A private answer', 'Shown for 5 s, then gone.'),
    moment('You lost a card', 'Your other card is now active.'),
    moment('You are out', 'Watch quietly.'),
  ], 220)}
</div>`)];

// ================= K1 · screen anatomy =================
const seerCenter = `<span style="font-size: 14px; color: ${P.frost}">Eva · seat 5 is</span><span style="font-family: ${H}; font-size: 46px; line-height: 1; color: ${P.blood}">Evil</span><span style="font-size: 13px; color: ${P.ash}">give the Seer your sign</span>`;
const anatomyPhone = phone(`
  ${topbar('moon', 'Night II', NIGHT, 3, 350)}
  <p style="margin: 0; font-size: 16px; color: ${P.frost}"><b style="color: ${P.bone}">Seat 3 · Cleo</b> holds the Seer</p>
  ${say('“Seer, open your eyes. Who do you want to inspect this night?”', 23)}
  ${doo('Tap the seat the Seer points at, then give the answer with your sign.')}
  <div style="display: flex; justify-content: center">${ring({ D: 330, t: 50, option: 'cards', center: seerCenter })}</div>
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 4px">${primary('Done · next: the Gravekeeper')}${quiet('Back to the Gargoyle')}</div>`);
const zone = (n, name, top, h) => `<div style="position: absolute; left: 0; top: ${top}px; width: 40px; height: ${h}px; display: flex; align-items: center; justify-content: center; border-right: 2px solid ${P.thorn}">${callout(n)}</div>`;
files['K1-anatomy'] = ['Round 1 · screen anatomy', 900, 1100, sheet('Round 1 · the kit · sheet 1', 'What is on a screen', 'Every GM screen is built from the same three zones. This is the rule for what earns a place. The example is the Seer’s call on Night II of a Gravewatch game.', 900, 1100, `<div style="display: flex; gap: 36px; align-items: flex-start">
  <div style="position: relative; padding-left: 52px">
    ${zone(1, 'top', 20, 110)}${zone(2, 'middle', 140, 520)}${zone(3, 'thumb', 690, 130)}
    ${anatomyPhone}
  </div>
  ${notes([
    ['① Top: where am I', 'Which night or day, the step in it, and the menu. What comes next is on the main button, so it is not repeated here. Always there, always in the same place. Never anything to tap except the menu.'],
    ['② Middle: what is happening', 'Who holds the role, the line to read, and the one thing to look at: the seat circle, an answer, a timer. Only what this step needs.'],
    ['③ Thumb: what to do next', 'One main button that names the action (“Protect seat 5”, “Done”), and a quiet Back. Under your thumb, so you can run the night one-handed.'],
    ['Always on screen', 'Where you are · the line to say · the one main button · Back.'],
    ['Only when it matters', 'The answer to signal · a timer · the Do and Why coaching (see sheet 4) · a warning that a shot is owed.'],
    ['Never on screen, one tap away in the menu', 'Every player’s cards · the full history · settings · role explanations. The GM screen can be glimpsed by a neighbour, so roles are only shown when the step needs them.'],
  ], 380)}
</div>`)];

// ================= K2 · top bar =================
const barBlock = (kind, n, name, desc) => opt(n, name, `
  <div style="padding: 16px; border-radius: 6px; border: 1px solid ${P.thorn}; background: ${P.pitch}; display: flex; flex-direction: column; gap: 18px">
    ${topbar(kind, 'Night II', NIGHT, 3, 330)}
    <div style="height: 1px; background: ${P.thorn}"></div>
    ${topbar(kind, 'Day II', DAY, 2, 330)}
  </div>
  <p style="margin: 0; font-size: 15px; line-height: 1.45; color: ${P.frost}">${desc}</p>`, 362);
files['K2-topbar'] = ['Round 1 · top bar', 1240, 700, sheet('Round 1 · the kit · sheet 2', 'The top bar', 'Three ways to show where you are in the night and the day. Same parts in each: the chapter, one mark per step, the current step named, and the menu. What comes next lives on the main button, not here. With eight calls the marks are too small to label, so only the current step is spelled out.', 1240, 700, `<div style="display: flex; gap: 32px">
  ${barBlock('moon', 1, 'Waxing moons', 'From Silver Vigil. The moon grows with each call and is full at dawn. Calm, and it reads at a glance as “how far into the night”.')}
  ${barBlock('eclipse', 2, 'Eclipse', 'From Blood Moon Rite. The moon is swallowed call by call, dark at dawn. More menace; the night feels like it is closing in.')}
  ${barBlock('scratch', 3, 'Scratches', 'From Grimm. Marks scratched on the wall, one per call. The most Grimm, the least decorative, and easy to count.')}
</div>
<p style="margin: 0; font-size: 15px; color: ${P.ash}">By day the marks are the day’s steps: Mayor (Day 1 only), News, Speaking, Accusation, Vote. Each skin could bring its own marks later; the place and the parts stay the same.</p>`)];

// ================= K3 · seat circle =================
const legend = (option) => {
  const row = (seat, text) => `<div style="display: flex; align-items: center; gap: 12px">${seat}<span style="font-size: 15px; line-height: 1.35; color: ${P.frost}">${text}</span></div>`;
  // a single seat, drawn with the same rules; its cards point up
  const mini = (st) => `<div style="width: 70px; height: ${option === 'cards' ? 78 : 56}px; flex: none; position: relative">${seat(5, st, 35, option === 'cards' ? 52 : 28, -Math.PI / 2, 48, option, false)}</div>`;
  return `<div style="display: flex; flex-direction: column; gap: 8px">
    ${row(mini({ c: 2 }), 'Both cards in play')}
    ${row(mini({ c: 1 }), 'One card lost: still playing, on their last card')}
    ${row(mini({ c: 0 }), 'Out: both cards gone')}
  </div>`;
};
const circleOpt = (option, n, name, desc) => opt(n, name, `
  ${ring({ D: 360, t: 52, option, names: false })}
  <p style="margin: 0; font-size: 15px; line-height: 1.45; color: ${P.frost}">${desc}</p>
  ${legend(option)}
  <div style="display: flex; flex-direction: column; gap: 8px; margin-top: 6px">${label('At 12 players')}${ring({ n: 12, D: 330, t: 40, seats: SEATS12, option })}</div>`, 370);
files['K3-circle'] = ['Round 1 · seat circle', 1300, 1420, sheet('Round 1 · the kit · sheet 3', 'The seat circle', 'The table, as it really sits: seat 1 at the top, then clockwise. Three ways to show how many cards each player has left. In every option the Mayor wears a crown, a dashed seat is the role holder being called, a bright ring is the seat you tapped, and red appears only where a card has died.', 1300, 1420, `<div style="display: flex; gap: 40px">
  ${circleOpt('cards', 1, 'Two little cards', 'Two card shapes sit outside each seat. A lost card turns to an outline with a red slash. The most literal: you see “cards”.')}
  ${circleOpt('rim', 2, 'A split rim', 'Each seat’s rim is two halves, one per card. A lost card breaks its half and leaves a red nick. Compact; scales best to big tables.')}
  ${circleOpt('scratch', 3, 'Two scratches', 'Two scratches under the seat number. A lost card is crossed out in red. Matches the Grimm marks, but the numbers get smaller.')}
</div>
<p style="margin: 0; font-size: 15px; color: ${P.ash}">This is the GM’s screen only; no phone ever receives it. It shows how many cards are left, never which roles. Names are left off the circle to keep it calm; tap and hold a seat to see the name.</p>`)];

// ================= K4 · Say / Do / Why =================
const blockFrame = (inner) => `<div style="padding: 18px; border-radius: 6px; border: 1px solid ${P.thorn}; background: ${P.pitch}; display: flex; flex-direction: column; gap: 14px">${inner}</div>`;
const holder = (t) => `<p style="margin: 0; font-size: 16px; color: ${P.frost}">${t}</p>`;
const eye = `<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" style="flex: none"><path d="M5 17 Q17 4 29 17 Q17 30 5 17 Z" fill="none" stroke="${P.frost}" stroke-width="1.8"></path><path d="M7 19 Q17 27 27 19" fill="none" stroke="${P.frost}" stroke-width="1.8"></path></svg>`;

// Small signs: a closed eye (act it out), a question mark (why), a tap (do), a quote (say).
const shut = (c = P.frost, w = 22) => `<svg width="${w}" height="${w}" viewBox="0 0 22 22" aria-hidden="true" style="flex: none"><path d="M3 10 Q11 18 19 10" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"></path><path d="M6 13.5 l-1.5 3 M11 15 v3.2 M16 13.5 l1.5 3" stroke="${c}" stroke-width="1.6" stroke-linecap="round"></path></svg>`;
const qmark = (c = P.ash) => `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" style="flex: none"><circle cx="10" cy="10" r="8.5" fill="none" stroke="${c}" stroke-width="1.5"></circle><text x="10" y="14.4" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="13" font-weight="700" fill="${c}">?</text></svg>`;
const tap = (c = P.frost) => `<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" style="flex: none"><circle cx="11" cy="11" r="9" fill="none" stroke="${c}" stroke-width="1.5"></circle><circle cx="11" cy="11" r="3.5" fill="${c}"></circle></svg>`;
const quoteSign = (c = P.bone) => `<span aria-hidden="true" style="font-family: ${S}; font-size: 46px; line-height: 0.8; color: ${c}; height: 24px">“</span>`;
const B_BODY = `font-size: 17px; line-height: 1.4`;
const B_SAY = `font-family: ${S}; font-weight: 500; font-size: 23px; line-height: 1.3`;

// B is the default: two sizes, the spoken line upright and larger; no labels, no italic.
// B·1 and B·2 keep those two sizes and play with how the parts are marked.
const STY = {
  B: {
    holder: (name, rest) => `<p style="margin: 0; ${B_BODY}; color: ${P.frost}"><b style="color: ${P.bone}">${name}</b> ${rest}</p>`,
    say: (t) => `<p style="margin: 0; padding-left: 14px; border-left: 3px solid ${P.bone}; ${B_SAY}; color: ${P.bone}">${t}</p>`,
    doo: (t) => `<p style="margin: 0; ${B_BODY}; color: ${P.frost}">${t}</p>`,
    why: (q, a) => `<details style="${B_BODY}; color: ${P.ash}"><summary style="cursor: pointer; min-height: 24px; display: flex; align-items: center; gap: 8px">${qmark()}<span>${q}</span></summary><p style="margin: 6px 0 0 28px; color: ${P.frost}">${a}</p></details>`,
    act: () => `<p style="margin: 0; display: flex; gap: 10px; align-items: flex-start; ${B_BODY}; color: ${P.frost}">${shut()}<span><b style="color: ${P.bone}">Act it out.</b> Read it the same way, wait as if someone were choosing. Nothing to tap.</span></p>`,
  },
  B1: {
    holder: (name, rest) => `<p style="margin: 0; ${B_BODY}; color: ${P.frost}"><b style="color: ${P.bone}">${name}</b> ${rest}</p>`,
    say: (t, acted) => acted
      ? `<div style="padding: 14px 16px; border-radius: 6px; border: 1.5px solid ${P.dim}; display: flex; flex-direction: column; gap: 10px"><p style="margin: 0; ${B_SAY}; color: ${P.frost}">${t}</p><p style="margin: 0; display: flex; gap: 8px; align-items: center; ${B_BODY}; color: ${P.frost}">${shut()}<span><b style="color: ${P.bone}">Act it out.</b> Nothing to tap.</span></p></div>`
      : `<p style="margin: 0; padding: 14px 16px; border-radius: 6px; background: ${P.raised}; ${B_SAY}; color: ${P.bone}">${t}</p>`,
    doo: (t) => `<p style="margin: 0; ${B_BODY}; color: ${P.frost}">${t}</p>`,
    why: (q, a) => `<details style="padding-top: 12px; border-top: 1px solid ${P.thorn}; ${B_BODY}; color: ${P.ash}"><summary style="cursor: pointer; min-height: 24px">${q} <span aria-hidden="true">›</span></summary><p style="margin: 6px 0 0; color: ${P.frost}">${a}</p></details>`,
    act: () => `<p style="margin: 0; ${B_BODY}; color: ${P.frost}">Read it the same way, and wait as if someone were choosing.</p>`,
  },
  B2: (() => {
    const row = (sign, body) => `<div style="display: grid; grid-template-columns: 28px 1fr; gap: 10px; align-items: start">${`<span style="display: flex; justify-content: center; padding-top: 3px">${sign}</span>`}${body}</div>`;
    return {
      holder: (name, rest) => row('', `<p style="margin: 0; ${B_BODY}; color: ${P.frost}"><b style="color: ${P.bone}">${name}</b> ${rest}</p>`),
      say: (t, acted) => row(quoteSign(acted ? P.dim : P.bone), `<p style="margin: 0; ${B_SAY}; color: ${acted ? P.frost : P.bone}">${t.replace(/^“/, '').replace(/”$/, '')}</p>`),
      doo: (t) => row(tap(), `<p style="margin: 0; ${B_BODY}; color: ${P.frost}">${t}</p>`),
      why: (q, a) => `<details style="${B_BODY}; color: ${P.ash}"><summary style="cursor: pointer; min-height: 24px; display: grid; grid-template-columns: 28px 1fr; gap: 10px; align-items: center"><span style="display: flex; justify-content: center">${qmark()}</span><span>${q}</span></summary><p style="margin: 6px 0 0 38px; color: ${P.frost}">${a}</p></details>`,
      act: () => row(shut(), `<p style="margin: 0; ${B_BODY}; color: ${P.frost}"><b style="color: ${P.bone}">Act it out.</b> Read it the same way, wait as if someone were choosing. Nothing to tap.</p>`),
    };
  })(),
};
const seerLine = '“Seer, open your eyes. Who do you want to inspect this night?”';
const guardLine = '“Guardian, open your eyes. Who do you want to protect this night?”';
const situations = (s) => [
  blockFrame(`${s.holder('Seat 3 · Cleo', 'holds the Seer')}${s.say(seerLine)}${s.doo('Watch where the Seer points and tap that seat. Then give the answer with your sign.')}${s.why('Why might a wolf look good?', 'The Seer only sees the active card. A wolf hiding under a Villager reads as good.')}`),
  blockFrame(`${s.holder('No one', 'can use the Guardian tonight')}${s.say(guardLine, true)}${s.act()}${s.why('Why call a role no one can use?', 'If you skipped it, the sleeping table would hear that the Guardian is gone.')}`),
  blockFrame(`${s.holder('Seat 3 · Cleo', '· Seer')}${s.say(seerLine)}`),
];
const styleRow = (key, mark, name, desc) => `<div style="display: flex; flex-direction: column; gap: 12px">
  <div style="display: flex; align-items: baseline; gap: 12px"><span style="font-family: ${H}; font-size: 34px; line-height: 1">${mark}</span><span style="font-size: 19px; font-weight: 700">${name}</span><span style="font-size: 16px; color: ${P.ash}">${desc}</span></div>
  <div style="display: flex; gap: 32px; align-items: flex-start">${situations(STY[key]).map((b) => `<div style="width: 380px; flex: none">${b}</div>`).join('')}</div>
</div>`;
const colHead = (n, t, d) => `<div style="width: 380px; flex: none; display: flex; flex-direction: column; gap: 4px"><span style="display: flex; align-items: baseline; gap: 10px"><span style="font-family: ${H}; font-size: 26px; line-height: 1">${n}</span><span style="font-size: 18px; font-weight: 700">${t}</span></span><span style="font-size: 15px; line-height: 1.4; color: ${P.frost}">${d}</span></div>`;
files['K4-say-do-why'] = ['Round 1 · Say Do Why', 1300, 1300, sheet('Round 1 · the kit · sheet 4', 'Say, Do, and Why', 'Style B is the new default: two text sizes, the spoken line upright and larger, no labels, no italic. The act-it-out box and the doubled “Why? Why…” are gone. Below it, two variations on B, each in the same three situations.', 1300, 1300, `<div style="display: flex; gap: 32px">
  ${colHead(1, 'A real call, guided', 'For your first games. Every step tells you what to do.')}
  ${colHead(2, 'An act-it-out call', 'Not an error: a calm, deliberate “act it out”.')}
  ${colHead(3, 'Guide me: off', 'For a GM who knows the game. Only the line to read.')}
</div>
${styleRow('B', 'B', 'The default', 'A bar marks the line to read. Act it out is one quiet line with a closed eye; Why is just the question.')}
${styleRow('B1', 'B·1', 'Filled panel', 'The line to read sits on a filled panel. On an act-it-out call the panel turns hollow: the state shows in the panel itself.')}
${styleRow('B2', 'B·2', 'Margin signs', 'A small sign in the margin says what each line is: a quote to say, a tap to do, a closed eye to act out, a question mark to wonder.')}`)];

// ================= K5 · buttons, back, menu =================
const menuSheet = `<div style="width: 350px; padding: 8px 0; border-radius: 8px; border: 1px solid ${P.thorn}; background: ${P.soot}; display: flex; flex-direction: column">
  ${[['Rewind', 'Go back to an earlier step'], ['Players and cards', 'Every hand, for your eyes only'], ['What does this role do?', 'Any role, explained'], ['Guide me', 'On: Say, Do and Why · Off: Say only'], ['Settings', 'Timers and house rules'], ['End the game', '']].map(([a, b], i) => `<button type="button" style="min-height: 56px; padding: 8px 18px; border: 0; ${i ? `border-top: 1px solid ${P.thorn};` : ''} background: transparent; text-align: left; display: flex; flex-direction: column; justify-content: center; gap: 2px; font-family: ${U}"><span style="font-size: 17px; font-weight: 700; color: ${a === 'End the game' ? P.frost : P.bone}">${a}</span>${b ? `<span style="font-size: 14px; color: ${P.ash}">${b}</span>` : ''}</button>`).join('')}
</div>`;
const spec = (name, el, note) => `<div style="display: flex; flex-direction: column; gap: 8px">${label(name)}${el}<span style="font-size: 15px; line-height: 1.4; color: ${P.frost}">${note}</span></div>`;
files['K5-buttons'] = ['Round 1 · buttons and menu', 1300, 720, sheet('Round 1 · the kit · sheet 5', 'Buttons, Back, and the menu', 'One main button per screen, always at the bottom, always naming what it does. Everything else is quieter, or in the menu.', 1300, 720, `<div style="display: flex; gap: 40px; align-items: flex-start">
  <div style="width: 360px; display: flex; flex-direction: column; gap: 26px">
    ${spec('Main action', primary('Protect seat 5'), 'Bone white. Names the action and the seat, and changes as you tap.')}
    ${spec('An action that kills', primary('Cast out Eva', P.blood, '#FFFFFF'), 'The only red buttons in the game: when pressing it ends a card. You feel the weight before you press.')}
    ${spec('Back', `<div style="border: 1px solid ${P.thorn}; border-radius: 4px">${quiet('Back to the Gargoyle')}</div>`, 'Quiet, under the main button. Says where it goes. Safe: a night step can always be redone.')}
  </div>
  <div style="width: 360px; display: flex; flex-direction: column; gap: 26px">
    ${spec('Something you cannot undo', `<div style="display: flex; flex-direction: column; gap: 8px">${primary('Rewind to the start of Night II', P.soot, P.bone).replace('border: 0', `border: 1px solid ${P.frost}`)}${primary('Tap again: this erases 4 steps', P.bone)}</div>`, 'Two taps. The first one arms it and says exactly what will be lost; the second does it. No pop-up dialogs.')}
    ${spec('Seats as buttons', `<div style="display: flex; gap: 10px">${[1, 2, 3, 4, 5].map((i) => `<button type="button" style="width: 54px; height: 54px; border-radius: 50%; border: ${i === 5 ? `3px solid ${P.bone}` : `1.5px solid ${P.thorn}`}; background: ${i === 5 ? P.raised : P.soot}; color: ${P.bone}; font-family: ${U}; font-weight: 700; font-size: 21px">${i}</button>`).join('')}</div>`, 'Every seat is at least 44 px, big enough for a thumb in the dark. Tap again to un-choose.')}
  </div>
  <div style="width: 360px; display: flex; flex-direction: column; gap: 10px">
    ${label('The menu (⋯ in the top bar)')}
    ${menuSheet}
    <span style="font-size: 15px; line-height: 1.4; color: ${P.frost}">Opens from the bottom, closes with a tap outside. Everything you need now and then, nothing you need every step.</span>
  </div>
</div>`)];

// ================= K6 · timers =================
const SPEAK = { 1: { c: 2, spoken: 1 }, 2: { c: 1, spoken: 1 }, 3: { c: 2, spoken: 1 }, 4: { c: 2, mayor: 1, spoken: 1 }, 5: { c: 2, speaker: 1 }, 6: { c: 1 }, 7: { c: 0 }, 8: { c: 2 } };
const drain = (D, f) => {
  const r = D / 2 - 4, k = 2 * Math.PI * r;
  return `<svg width="${D}" height="${D}" viewBox="0 0 ${D} ${D}" aria-hidden="true" style="position: absolute; left: 0; top: 0; transform: rotate(-90deg)"><circle cx="${D / 2}" cy="${D / 2}" r="${r}" fill="none" stroke="${P.thorn}" stroke-width="4"></circle><circle cx="${D / 2}" cy="${D / 2}" r="${r}" fill="none" stroke="${P.bone}" stroke-width="4" stroke-dasharray="${k * f} ${k}" stroke-linecap="round"></circle></svg>`;
};
const speakCenter = `<div style="position: relative; width: 150px; height: 150px; display: flex; flex-direction: column; align-items: center; justify-content: center">${drain(150, 0.7)}<span style="font-size: 14px; color: ${P.frost}">Eva · seat 5</span><span style="font-family: ${U}; font-weight: 700; font-size: 44px; line-height: 1">0:42</span><span style="font-size: 13px; color: ${P.ash}">next: seat 6</span></div>`;
const candle = (f, label2, over) => `<div style="display: flex; flex-direction: column; gap: 8px">
  <div style="display: flex; justify-content: space-between; align-items: baseline"><span style="font-size: 16px; font-weight: 700">${label2}</span><span style="font-family: ${U}; font-weight: 700; font-size: 34px; line-height: 1; color: ${P.bone}">${over || '0:18'}</span></div>
  <div style="height: 10px; border-radius: 5px; background: ${P.thorn}; overflow: hidden"><div style="width: ${f * 100}%; height: 100%; background: ${over ? P.frost : P.bone}"></div></div>
</div>`;
files['K6-timers'] = ['Round 1 · timers', 1300, 1110, sheet('Round 1 · the kit · sheet 6', 'Timers', 'The speaking round runs around the real circle, so the timer lives in the middle of it. Short timers (30 s speeches, the defence) are a single bar. Timers never decide anything: when one runs out, you choose what happens.', 1300, 1110, `<div style="display: flex; gap: 40px; align-items: flex-start">
  ${opt(1, 'The speaking round', `${phone(`
    ${topbar('moon', 'Day II', DAY, 2, 350)}
    ${say('“Eva, you have the floor.”', 23)}
    <div style="display: flex; justify-content: center">${ring({ D: 330, t: 50, seats: SPEAK, option: 'cards', center: speakCenter })}</div>
    <p style="margin: 0; text-align: center; font-size: 15px; color: ${P.ash}">Whole round: 4:10 left · 4 of 7 have spoken</p>
    <div role="group" aria-label="Speaking order" style="display: flex; border: 1px solid ${P.thorn}; border-radius: 4px; overflow: hidden">${[['↻ Clockwise', true], ['↺ Counter-clockwise', false]].map(([t, on]) => `<button type="button" aria-pressed="${on}" style="flex: 1; height: 44px; border: 0; background: ${on ? P.raised : 'transparent'}; color: ${on ? P.bone : P.ash}; font-family: ${U}; font-weight: ${on ? 700 : 500}; font-size: 15px">${t}</button>`).join('')}</div>
    <div style="margin-top: auto; display: flex; flex-direction: column; gap: 4px">${primary('Next speaker: seat 6')}${quiet('Pause')}</div>`, 844)}`, 390)}
  <div style="width: 380px; display: flex; flex-direction: column; gap: 28px">
    ${opt(2, 'A 30-second speech or defence', blockFrame(`${say('“Eva, defend yourself.”', 22)}${candle(0.6, 'Defence')}`), 380)}
    ${opt(3, 'Time is up', blockFrame(`${candle(1, 'Defence', '+0:08')}<p style="margin: 0; font-size: 15px; line-height: 1.4; color: ${P.frost}">Counts on past zero instead of cutting anyone off. Not red: running long is not a death. The phone gives one short buzz at zero, so you can keep your eyes on the table.</p>`), 380)}
  </div>
  ${notes([
    ['The circle is the order', 'Spoken seats dim, the speaker is ringed, and the next seat is named. The Mayor chooses who starts and which way round; the switch under the circle sets clockwise or counter-clockwise, and “next” follows it.'],
    ['Two clocks, one big', 'The speaker’s time is big in the middle; the whole round is one small line underneath.'],
    ['Skip or pause', 'Next speaker moves on early; Pause stops both clocks for a question at the table.'],
    ['Free speech mode', 'The circle stays, no speaker ring; one round timer only.'],
  ], 380)}
</div>`)];

for (const [name, [title, w, h, body]] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT, `${name}.dc.html`), wrap(`Grimm · ${title}`, w, h, body));
}
console.log(Object.keys(files).join('\n'));
