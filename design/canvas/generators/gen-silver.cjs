// Generates the "A · Silver Vigil" boards.
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'dw-canvas', 'project');

const C = {
  abyss: '#070A12', ink: '#0E1424', raised: '#141B30', line: '#283350',
  pewter: '#8A96B2', silver: '#C3CBDC', moon: '#F2F4FA', frost: '#7FA6C9', dead: '#3A4566',
};
const SERIF = "'Bodoni Moda', serif";
const SANS = "'Jost', sans-serif";
const FONTS = 'https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,400;0,6..96,500;1,6..96,400;1,6..96,500&amp;family=Jost:wght@400;500;600&amp;display=swap';

function page(title, w, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Silver Vigil · ${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="${FONTS}" rel="stylesheet">
<style>
body{margin:0}
a{color:${C.silver}}a:hover{color:${C.moon}}
</style>
</helmet>
${body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${w},"height":844}}'>
class Component extends DCLogic {
  renderVals() { return {} }
}
</script>
</body>
</html>
`;
}

// Deterministic sparse star field behind a frame.
function stars(w, h, seed, n, maxY = h) {
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  let dots = '';
  for (let i = 0; i < n; i++) {
    const x = (rnd() * w).toFixed(1), y = (rnd() * maxY).toFixed(1);
    const r = (0.5 + rnd() * 0.8).toFixed(2), o = (0.2 + rnd() * 0.4).toFixed(2);
    dots += `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.silver}" opacity="${o}"></circle>`;
  }
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" style="position: absolute; left: 0; top: 0; pointer-events: none">${dots}</svg>`;
}

// A waxing moon: k = lit fraction from the right (0..1).
function phase(size, k, lit, dark, rim) {
  const r = size / 2 - 1.5, c = size / 2;
  const top = `${c} ${(c - r).toFixed(2)}`, bot = `${c} ${(c + r).toFixed(2)}`;
  const rx = (r * Math.abs(1 - 2 * k)).toFixed(2);
  const sweep = k < 0.5 ? 0 : 1;
  const litPath = k >= 1
    ? `<circle cx="${c}" cy="${c}" r="${r.toFixed(2)}" fill="${lit}"></circle>`
    : `<path d="M${top} A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${bot} A${rx} ${r.toFixed(2)} 0 0 ${sweep} ${top} Z" fill="${lit}"></path>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r.toFixed(2)}" fill="${dark}" stroke="${rim}" stroke-width="1"></circle>${litPath}</svg>`;
}

const CALLS = [['Guardian', 0.12], ['Wolves', 0.28], ['Seer', 0.5], ['Witch', 0.68], ['Poison', 0.85], ['Dawn', 1]];
function rail(current, label) {
  const items = CALLS.map(([name, k], i) => {
    const done = i < current, now = i === current;
    const icon = now ? phase(26, k, C.moon, C.ink, C.moon)
      : done ? phase(20, k, C.silver, C.ink, C.pewter)
      : phase(20, k, C.line, C.abyss, C.line);
    const col = now ? C.moon : done ? C.silver : C.pewter;
    return `<span style="display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 5px; flex: 1; height: 50px">${icon}<span style="font-size: 11px; letter-spacing: 0.04em; ${now ? 'font-weight: 600; ' : ''}color: ${col}">${name}</span></span>`;
  }).join('\n    ');
  return `<div style="position: relative; display: flex; align-items: flex-end; gap: 2px" aria-label="${label}">
    <span aria-hidden="true" style="position: absolute; left: 24px; right: 24px; top: 22px; height: 1px; background: ${C.line}"></span>
    ${items}
  </div>`;
}

function header(left) {
  return `<div style="display: flex; align-items: center; justify-content: space-between">
    <span style="font-size: 13px; letter-spacing: 0.22em; text-transform: uppercase; color: ${C.pewter}">${left}</span>
    <button type="button" aria-label="Menu" style="width: 44px; height: 44px; border-radius: 50%; border: 1px solid ${C.line}; background: transparent; color: ${C.silver}; font-size: 20px">⋯</button>
  </div>`;
}

// A hairline scale with degree ticks, used as a divider.
function scale(w) {
  let ticks = '';
  for (let x = 0; x <= w; x += 6) {
    const h = x % 60 === 0 ? 7 : x % 30 === 0 ? 5 : 3;
    ticks += `M${x + 0.5} 8 v-${h} `;
  }
  return `<svg width="${w}" height="9" viewBox="0 0 ${w + 1} 9" aria-hidden="true"><path d="M0 8.5 H${w + 1}" stroke="${C.line}" stroke-width="1"></path><path d="${ticks}" stroke="${C.line}" stroke-width="1"></path></svg>`;
}

// The astrolabe: 346 x 330, centre (173,165), seats on radius 128.
const CX = 173, CY = 165, R = 128;
const NAMES = ['Anna', 'Ben', 'Cleo', 'Dan', 'Eva', 'Finn', 'Gus', 'Hana'];
const seatXY = (n) => {
  const a = (-90 + (n - 1) * 45) * Math.PI / 180;
  return [CX + R * Math.cos(a), CY + R * Math.sin(a)];
};
function chart({ lines = '', over = '' }) {
  let ticks = '';
  for (let d = 0; d < 360; d += 5) {
    const a = d * Math.PI / 180;
    const r1 = d % 45 === 0 ? 146 : d % 15 === 0 ? 150 : 153, r2 = 156;
    ticks += `M${(CX + r1 * Math.cos(a)).toFixed(1)} ${(CY + r1 * Math.sin(a)).toFixed(1)} L${(CX + r2 * Math.cos(a)).toFixed(1)} ${(CY + r2 * Math.sin(a)).toFixed(1)} `;
  }
  return `<svg width="346" height="330" viewBox="0 0 346 330" aria-hidden="true" style="position: absolute; left: 0; top: 0; overflow: visible">
      <circle cx="${CX}" cy="${CY}" r="156" fill="none" stroke="${C.line}" stroke-width="1"></circle>
      <path d="${ticks}" stroke="${C.line}" stroke-width="1"></path>
      <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${C.line}" stroke-width="1" stroke-dasharray="1 5"></circle>
      ${lines}
      <circle cx="${CX}" cy="${CY}" r="98" fill="${C.ink}" fill-opacity="0.8" stroke="${C.line}" stroke-width="1"></circle>
      <circle cx="${CX}" cy="${CY}" r="92" fill="none" stroke="${C.line}" stroke-width="0.6"></circle>
      <path d="M${CX} ${CY - 92} V${CY - 84} M${CX} ${CY + 84} V${CY + 92} M${CX - 92} ${CY} H${CX - 84} M${CX + 84} ${CY} H${CX + 92}" stroke="${C.pewter}" stroke-width="1"></path>
      ${over}
    </svg>`;
}
const seg = (a, b, stroke, width, dash = '') => {
  const [x1, y1] = seatXY(a), [x2, y2] = seatXY(b);
  return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}></path>`;
};
// Constellation joining living seats around the ring (seat 7 is out).
const constellation = [[8, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]].map(([a, b]) => seg(a, b, C.line, 0.8)).join('');

function seat(n, state) {
  const [x, y] = seatXY(n);
  const pos = `position: absolute; left: ${(x - 26).toFixed(0)}px; top: ${(y - 26).toFixed(0)}px; width: 52px; height: 52px; border-radius: 50%; box-sizing: border-box`;
  const font = `font-family: ${SANS}; font-weight: 500; font-size: 19px; font-variant-numeric: tabular-nums`;
  const name = NAMES[n - 1];
  if (state === 'dead') return `<span aria-label="Seat ${n}, ${name}, out" style="${pos}; border: 1px solid #1a2238; background: ${C.abyss}; display: flex; align-items: center; justify-content: center; color: ${C.dead}; ${font}; text-decoration: line-through">${n}</span>`;
  const styles = {
    idle: `border: 1px solid ${C.line}; background: ${C.ink}; color: ${C.moon}`,
    actor: `border: 1px dashed ${C.silver}; background: ${C.abyss}; color: ${C.pewter}`,
    chosen: `border: 0; background: ${C.moon}; color: ${C.abyss}; font-weight: 600`,
    marked: `border: 1.5px solid ${C.silver}; background: ${C.raised}; color: ${C.moon}`,
  };
  const label = { idle: '', actor: ', the Seer', chosen: ', chosen', marked: ', voted for 5' }[state];
  return `<button type="button"${state === 'chosen' ? ' aria-pressed="true"' : ''} aria-label="Seat ${n}, ${name}${label}" style="${pos}; ${styles[state]}; ${font}">${n}</button>`;
}

const primary = (text) => `<button type="button" style="height: 58px; border: 0; border-radius: 29px; background: ${C.moon}; color: ${C.abyss}; font-family: ${SANS}; font-weight: 600; font-size: 18px; letter-spacing: 0.02em">${text}</button>`;
const quiet = (text) => `<button type="button" style="height: 44px; border: 0; background: transparent; color: ${C.pewter}; font-family: ${SANS}; font-size: 15px">${text}</button>`;
const frame = (bg, pad, inner, w = 390) => `<div style="position: relative; width: ${w}px; height: 844px; box-sizing: border-box; padding: ${pad}; background: ${bg}; color: ${C.moon}; font-family: ${SANS}; overflow: hidden">
  ${stars(w, 844, w * 7 + pad.length, 34, 300)}
  <div style="position: relative; height: 100%; display: flex; flex-direction: column; gap: 14px">
  ${inner}
  </div>
</div>`;
const BG = `linear-gradient(180deg, #0c1222 0%, ${C.abyss} 46%)`;

const files = {};

// 1 · concept
const swatch = (hex, label, border) => `<div style="display: flex; flex-direction: column; gap: 6px"><div style="height: 46px; border-radius: 23px; background: ${hex};${border ? ` border: 1px solid ${C.line};` : ''}"></div><span style="font-size: 13px; line-height: 1.3; color: ${C.silver}">${label}</span></div>`;
files['A-silver-1-concept'] = page('concept', 480, frame(BG, '40px 36px', `
  <div style="display: flex; flex-direction: column; gap: 10px">
    <p style="margin: 0; font-size: 13px; letter-spacing: 0.22em; text-transform: uppercase; color: ${C.pewter}">Direction A · variant</p>
    <h1 style="margin: 0; font-family: ${SERIF}; font-weight: 400; font-size: 54px; line-height: 1; letter-spacing: 0.01em">Silver Vigil</h1>
    <p style="margin: 0; font-size: 16px; line-height: 1.5; color: ${C.silver}">Moon Rite turned cold and quiet. The GM keeps watch like an astronomer over an old star chart: blue-black sky, silver hairlines, and moonlight as the only thing you press.</p>
  </div>
  ${scale(408)}
  <div style="display: flex; flex-direction: column; gap: 10px">
    <p style="margin: 0; font-size: 13px; letter-spacing: 0.18em; text-transform: uppercase; color: ${C.pewter}">Palette</p>
    <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px">
      ${swatch(C.abyss, 'Abyss #070A12', true)}
      ${swatch(C.ink, 'Ink #0E1424', true)}
      ${swatch(C.line, 'Chart line #283350')}
      ${swatch(C.pewter, 'Pewter #8A96B2')}
      ${swatch(C.silver, 'Silver #C3CBDC')}
      ${swatch(C.moon, 'Moonlight #F2F4FA, the one action')}
    </div>
    <span style="font-size: 13px; color: ${C.silver}"><span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: ${C.frost}; margin-right: 6px"></span>Frost #7FA6C9, a rare cold accent for sight lines</span>
  </div>
  <div style="display: flex; flex-direction: column; gap: 8px">
    <p style="margin: 0; font-size: 13px; letter-spacing: 0.18em; text-transform: uppercase; color: ${C.pewter}">Type</p>
    <p style="margin: 0; font-family: ${SERIF}; font-style: italic; font-size: 30px; line-height: 1.2">“Seer, open your eyes.”</p>
    <p style="margin: 0; font-size: 15px; color: ${C.silver}">Bodoni Moda for lines read aloud · Jost for what you tap</p>
  </div>
  <div style="display: flex; flex-direction: column; gap: 10px">
    <p style="margin: 0; font-size: 13px; letter-spacing: 0.18em; text-transform: uppercase; color: ${C.pewter}">The ideas</p>
    <div style="display: flex; gap: 12px; align-items: center">${phase(22, 0.3, C.silver, C.ink, C.pewter)}<p style="margin: 0; font-size: 15px; line-height: 1.4">The rail waxes: each call is a moon phase, full at dawn.</p></div>
    <div style="display: flex; gap: 12px; align-items: center"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="10" fill="none" stroke="${C.silver}"></circle><circle cx="11" cy="11" r="6" fill="none" stroke="${C.pewter}"></circle><path d="M11 1 v3 M11 18 v3 M1 11 h3 M18 11 h3" stroke="${C.silver}"></path></svg><p style="margin: 0; font-size: 15px; line-height: 1.4">The seat ring is an astrolabe, with degree ticks and the living joined as a constellation.</p></div>
    <div style="display: flex; gap: 12px; align-items: center"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="3" cy="17" r="2.5" fill="${C.silver}"></circle><circle cx="19" cy="5" r="2.5" fill="${C.moon}"></circle><path d="M3 17 L19 5" stroke="${C.frost}" stroke-dasharray="2 2"></path></svg><p style="margin: 0; font-size: 15px; line-height: 1.4">Sight lines: who looked at whom is drawn across the chart.</p></div>
  </div>
  <div style="margin-top: auto; display: flex; gap: 12px; align-items: center">
    <button type="button" style="flex: 1; height: 56px; border: 0; border-radius: 28px; background: ${C.moon}; color: ${C.abyss}; font-family: ${SANS}; font-weight: 600; font-size: 18px">Inspect Player 5</button>
    <button type="button" aria-label="Seat 5" style="width: 56px; height: 56px; border-radius: 50%; border: 1px solid ${C.silver}; background: ${C.ink}; color: ${C.moon}; font-family: ${SANS}; font-weight: 500; font-size: 20px">5</button>
  </div>`, 480));

// 2 · setup
const stepPhases = [0.2, 0.4, 0.6, 0.8, 1].map((k, i) => i < 1 ? phase(14, k, C.silver, C.ink, C.pewter) : i === 1 ? phase(20, k, C.moon, C.ink, C.moon) : phase(14, k, C.line, C.abyss, C.line)).join('');
const scenario = (sel, icon, name, desc, foot, tag) => `<button type="button" aria-pressed="${sel}" style="text-align: left; padding: 16px; border-radius: 4px; border: ${sel ? `1.5px solid ${C.moon}` : `1px solid ${C.line}`}; background: ${sel ? C.raised : C.ink}; color: ${C.moon}; font-family: ${SANS}; display: flex; gap: 14px; align-items: flex-start">
      ${icon}
      <span style="display: flex; flex-direction: column; gap: 4px; flex: 1">
        <span style="display: flex; justify-content: space-between; align-items: baseline"><span style="font-family: ${SERIF}; font-weight: 500; font-size: 24px">${name}</span>${tag ? `<span style="font-size: 11px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; color: ${C.moon}; border: 1px solid ${C.silver}; padding: 3px 8px; border-radius: 999px">${tag}</span>` : ''}</span>
        <span style="font-size: 14px; line-height: 1.4; color: ${C.silver}">${desc}</span>
        <span style="font-size: 13px; color: ${C.pewter}">${foot}</span>
      </span>
    </button>`;
files['A-silver-2-setup'] = page('setup', 390, frame(BG, '28px 22px 24px', `
  <div style="display: flex; align-items: center; justify-content: space-between">
    <button type="button" aria-label="Back" style="width: 44px; height: 44px; border-radius: 50%; border: 1px solid ${C.line}; background: transparent; color: ${C.silver}; font-size: 18px">‹</button>
    <div style="display: flex; gap: 10px; align-items: center" aria-label="Step 2 of 5">${stepPhases}</div>
    <span style="font-size: 14px; color: ${C.pewter}; width: 44px; text-align: right">2 / 5</span>
  </div>
  <div style="display: flex; flex-direction: column; gap: 8px">
    <p style="margin: 0; font-size: 13px; letter-spacing: 0.2em; text-transform: uppercase; color: ${C.pewter}">8 players at the table</p>
    <h1 style="margin: 0; font-family: ${SERIF}; font-weight: 400; font-size: 36px; line-height: 1.05">Which tale tonight?</h1>
    <p style="margin: 0; font-size: 15px; line-height: 1.45; color: ${C.silver}">Each scenario is a ready deck for 8. You can change single cards on the next step.</p>
  </div>
  <div style="display: flex; flex-direction: column; gap: 10px">
    ${scenario(true, `<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="${C.moon}"></circle><circle cx="15" cy="16" r="3" fill="none" stroke="${C.silver}" stroke-width="1"></circle><circle cx="24" cy="25" r="4" fill="none" stroke="${C.silver}" stroke-width="1"></circle></svg>`, 'Standard', 'The classic deck. Seer, Witch, Guardian Angel, Hunter, Priest and Recluse against three wolves.', 'Best first game', 'Recommended')}
    ${scenario(false, `<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="${C.silver}" stroke-width="1" stroke-dasharray="2 2.6"></circle><circle cx="20" cy="20" r="13" fill="${C.abyss}" stroke="${C.silver}" stroke-width="1.5"></circle></svg>`, 'Blood Moon', 'A wolf whose sacrifice seals the night, and a Demon Hunter who gambles every night.', 'Best at 8 · for groups who know the basics')}
    ${scenario(false, `<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="none" stroke="${C.silver}" stroke-width="1.5"></circle><path d="M20 5 A15 15 0 0 1 20 35 Z" fill="${C.silver}"></path></svg>`, 'Gravewatch', 'A lone Gargoyle who reads exact roles, and a Gravekeeper who learns what the vote killed.', 'Any size · more secrets in play')}
  </div>
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 6px">
    ${primary('Continue with Standard')}
    <a href="#" style="text-align: center; font-size: 15px; color: ${C.pewter}; padding: 8px">What's the difference?</a>
  </div>`));

// 3 · night, the Seer
const seerSight = seg(3, 5, C.frost, 1.2, '3 4');
files['A-silver-3-night'] = page('the Seer', 390, frame(BG, '22px 22px 24px', `
  ${header('Night 2')}
  ${rail(2, 'Call 3 of 6: the Seer')}
  <div style="display: flex; flex-direction: column; gap: 6px; text-align: center; padding-top: 4px">
    <p style="margin: 0; font-size: 14px; color: ${C.pewter}">Player 3 · Cleo</p>
    <h1 style="margin: 0; font-family: ${SERIF}; font-weight: 400; font-size: 32px; letter-spacing: 0.12em; text-transform: uppercase">The Seer</h1>
    <p style="margin: 0; font-family: ${SERIF}; font-style: italic; font-size: 24px; line-height: 1.28">“Seer, open your eyes. Whom do you wish to inspect tonight?”</p>
  </div>
  <div style="position: relative; width: 346px; height: 330px; margin-top: 8px" aria-label="The table">
    ${chart({ lines: constellation, over: seerSight })}
    <div style="position: absolute; left: 83px; top: 75px; width: 180px; height: 180px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; text-align: center">
      <span style="font-size: 13px; color: ${C.pewter}">Player 5 · Eva is</span>
      <span style="font-family: ${SERIF}; font-weight: 500; font-size: 42px; line-height: 1.05; letter-spacing: 0.16em; padding-left: 0.16em">EVIL</span>
      <span style="font-size: 13px; color: ${C.pewter}">signal it to the Seer</span>
    </div>
    ${seat(1, 'idle')}${seat(2, 'idle')}${seat(3, 'actor')}${seat(4, 'idle')}${seat(5, 'chosen')}${seat(6, 'idle')}${seat(7, 'dead')}${seat(8, 'idle')}
  </div>
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 4px">
    ${primary('Done · next: the Witch')}
    ${quiet('Back to the Wolves')}
  </div>`));

// 4 · theatre call
let veilTicks = '';
for (let d = 0; d < 360; d += 10) {
  const a = d * Math.PI / 180, r1 = d % 90 === 0 ? 50 : 54;
  veilTicks += `M${(70 + r1 * Math.cos(a)).toFixed(1)} ${(70 + r1 * Math.sin(a)).toFixed(1)} L${(70 + 58 * Math.cos(a)).toFixed(1)} ${(70 + 58 * Math.sin(a)).toFixed(1)} `;
}
files['A-silver-4-theatre'] = page('a theatre call', 390, frame(BG, '22px 22px 24px', `
  ${header('Night 2')}
  ${rail(0, 'Call 1 of 6: the Guardian Angel')}
  <div style="display: flex; flex-direction: column; gap: 6px; text-align: center; padding-top: 4px">
    <p style="margin: 0; font-size: 14px; color: ${C.pewter}">No one holds this role tonight</p>
    <h1 style="margin: 0; font-family: ${SERIF}; font-weight: 400; font-size: 30px; line-height: 1.1; letter-spacing: 0.1em; text-transform: uppercase">The Guardian Angel</h1>
    <p style="margin: 0; font-family: ${SERIF}; font-style: italic; font-size: 24px; line-height: 1.28">“Guardian, open your eyes. Whom will you protect tonight?”</p>
  </div>
  <div style="display: flex; flex-direction: column; align-items: center; gap: 14px; margin-top: 10px">
    <svg width="140" height="140" viewBox="0 0 140 140" aria-hidden="true">
      <circle cx="70" cy="70" r="58" fill="none" stroke="${C.line}" stroke-width="1"></circle>
      <path d="${veilTicks}" stroke="${C.line}" stroke-width="1"></path>
      <circle cx="70" cy="70" r="38" fill="${C.abyss}" stroke="${C.silver}" stroke-width="1" stroke-dasharray="3 5"></circle>
      <circle cx="70" cy="70" r="30" fill="none" stroke="${C.line}" stroke-width="0.8"></circle>
    </svg>
    <div style="display: flex; gap: 18px; align-items: center" aria-label="Wait three breaths">
      <span style="font-size: 13px; letter-spacing: 0.18em; text-transform: uppercase; color: ${C.silver}">breathe</span><span style="width: 4px; height: 4px; border-radius: 50%; background: ${C.pewter}"></span>
      <span style="font-size: 13px; letter-spacing: 0.18em; text-transform: uppercase; color: ${C.silver}">breathe</span><span style="width: 4px; height: 4px; border-radius: 50%; background: ${C.pewter}"></span>
      <span style="font-size: 13px; letter-spacing: 0.18em; text-transform: uppercase; color: ${C.silver}">breathe</span>
    </div>
  </div>
  <div style="padding: 16px 18px; border-top: 1px solid ${C.line}; border-bottom: 1px solid ${C.line}; display: flex; flex-direction: column; gap: 6px; text-align: center">
    <p style="margin: 0; font-size: 13px; letter-spacing: 0.2em; text-transform: uppercase; color: ${C.pewter}">A theatre call</p>
    <p style="margin: 0; font-size: 15px; line-height: 1.45; color: ${C.silver}">The Guardian Angel is gone. Read the line anyway, wait three breaths as if someone chose, then continue. The sleeping table must not hear the difference.</p>
  </div>
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 4px">
    ${primary('Continue · next: the Wolves')}
    ${quiet('Why is it called?')}
  </div>`));

// 5 · day vote
const voteLines = [1, 2, 4, 8].map((n) => seg(n, 5, C.silver, 1)).join('');
files['A-silver-5-vote'] = page('the vote', 390, frame(`linear-gradient(180deg, #18202f 0%, #0d1220 55%)`, '22px 22px 24px', `
  ${header('Day 2 · The vote')}
  <div style="display: flex; flex-direction: column; gap: 6px">
    <h1 style="margin: 0; font-family: ${SERIF}; font-weight: 400; font-size: 32px; line-height: 1.1">Who stands accused?</h1>
    <p style="margin: 0; font-size: 15px; line-height: 1.45; color: ${C.silver}">Tap the accused, then everyone who raised a hand against them. Each vote is drawn as a line.</p>
  </div>
  <div style="position: relative; width: 346px; height: 330px; margin-top: 10px" aria-label="Votes around the table">
    ${chart({ lines: constellation + voteLines })}
    <div style="position: absolute; left: 103px; top: 95px; width: 140px; height: 140px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; text-align: center">
      <span style="font-size: 13px; color: ${C.pewter}">against Eva</span>
      <span style="font-family: ${SERIF}; font-weight: 500; font-size: 60px; line-height: 1; font-variant-numeric: tabular-nums">4</span>
      <span style="font-size: 13px; color: ${C.pewter}">3 needed</span>
    </div>
    ${seat(1, 'marked')}${seat(2, 'marked')}${seat(3, 'idle')}${seat(4, 'marked')}${seat(5, 'chosen').replace(', chosen', ', accused')}${seat(6, 'idle')}${seat(7, 'dead')}${seat(8, 'marked')}
  </div>
  <div style="padding: 14px 16px; border-left: 2px solid ${C.moon}; background: ${C.ink}; display: flex; flex-direction: column; gap: 4px">
    <span style="font-size: 16px; font-weight: 600">Eva is voted out</span>
    <span style="font-size: 14px; line-height: 1.4; color: ${C.silver}">Most votes and above the threshold of 3 (one third of the 7 living).</span>
  </div>
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 4px">
    ${primary('Confirm the vote')}
    ${quiet('Someone else got votes too')}
  </div>`));

// 6 · night falls
let fallTicks = '';
for (let d = 0; d < 360; d += 5) {
  const a = d * Math.PI / 180, r1 = d % 45 === 0 ? 96 : d % 15 === 0 ? 100 : 103;
  fallTicks += `M${(110 + r1 * Math.cos(a)).toFixed(1)} ${(110 + r1 * Math.sin(a)).toFixed(1)} L${(110 + 106 * Math.cos(a)).toFixed(1)} ${(110 + 106 * Math.sin(a)).toFixed(1)} `;
}
files['A-silver-6-fall'] = page('night falls', 390, `<button type="button" style="position: relative; width: 390px; height: 844px; box-sizing: border-box; padding: 40px 28px 36px; border: 0; background: ${C.abyss}; color: ${C.moon}; font-family: ${SANS}; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 22px; overflow: hidden">
  ${stars(390, 844, 1234, 60)}
  <span style="flex: 1"></span>
  <svg width="220" height="220" viewBox="0 0 220 220" aria-hidden="true" style="position: relative">
    <circle cx="110" cy="110" r="106" fill="none" stroke="${C.line}" stroke-width="1"></circle>
    <path d="${fallTicks}" stroke="${C.line}" stroke-width="1"></path>
    <circle cx="110" cy="110" r="88" fill="none" stroke="${C.line}" stroke-width="0.6" stroke-dasharray="1 4"></circle>
    <circle cx="110" cy="110" r="70" fill="${C.moon}"></circle>
    <circle cx="88" cy="90" r="11" fill="none" stroke="${C.silver}" stroke-width="1"></circle>
    <circle cx="128" cy="124" r="15" fill="none" stroke="${C.silver}" stroke-width="1"></circle>
    <circle cx="122" cy="80" r="6" fill="none" stroke="${C.silver}" stroke-width="1"></circle>
    <circle cx="92" cy="134" r="4" fill="none" stroke="${C.silver}" stroke-width="1"></circle>
  </svg>
  <span style="position: relative; display: flex; flex-direction: column; gap: 10px">
    <span style="font-family: ${SERIF}; font-weight: 400; font-size: 64px; line-height: 1; letter-spacing: 0.04em">Night 2</span>
    <span style="font-family: ${SERIF}; font-style: italic; font-size: 26px; color: ${C.silver}">“Everyone, close your eyes.”</span>
  </span>
  <span style="position: relative; font-size: 15px; color: ${C.pewter}">6 calls tonight · 7 players still in</span>
  <span style="flex: 1"></span>
  <span style="position: relative; font-size: 14px; letter-spacing: 0.18em; text-transform: uppercase; color: ${C.pewter}">Tap when the table is dark</span>
</button>`);

// 7 · player cards
const card = (blob, name, w, h, x, y, rot, front) => `<div style="position: absolute; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; box-sizing: border-box; padding: 6px; border-radius: 6px; border: 1px solid ${front ? C.moon : C.pewter}; background: ${C.abyss}; transform: rotate(${rot}deg)">
      <div style="position: relative; width: 100%; height: 100%; border: 1px solid ${C.line}; border-radius: 3px; overflow: hidden">
        <img src="${blob}" alt="" style="width: 100%; height: 100%; object-fit: cover${front ? '' : '; opacity: 0.75'}">
        <span style="position: absolute; left: 0; right: 0; bottom: 0; padding: ${front ? 12 : 9}px; text-align: center; background: ${C.abyss}; border-top: 1px solid ${C.line}; font-family: ${SERIF}; font-weight: 400; font-size: ${front ? 22 : 17}px; letter-spacing: 0.16em; text-transform: uppercase; color: ${front ? C.moon : C.silver}">${name}</span>
      </div>
    </div>`;
files['A-silver-7-player'] = page('your cards', 390, frame(`radial-gradient(120% 55% at 50% 20%, #111a30 0%, #05070d 70%)`, '26px 24px 28px', `
  <div style="display: flex; align-items: center; justify-content: space-between">
    <span style="display: flex; align-items: center; gap: 10px"><span style="width: 36px; height: 36px; border-radius: 50%; border: 1px solid ${C.silver}; display: flex; align-items: center; justify-content: center; font-weight: 500; font-variant-numeric: tabular-nums">5</span><span style="font-size: 17px; font-weight: 500">Eva</span></span>
    <span style="display: flex; align-items: center; gap: 8px; font-size: 13px; letter-spacing: 0.2em; text-transform: uppercase; color: ${C.pewter}">${phase(16, 0.5, C.silver, C.ink, C.pewter)}Night 2</span>
  </div>
  <div style="position: relative; height: 520px; margin-top: 8px">
    ${card('/_blob/3294ec8159f4f32a22fe534513c06bc7', 'Villager', 220, 320, 102, 0, 6, false)}
    ${card('/_blob/efa797c6824c67d77d38a7ba06c0cdaa', 'The Seer', 258, 380, 26, 116, -3, true)}
  </div>
  <div style="display: flex; flex-direction: column; gap: 8px; align-items: center; text-align: center">
    ${scale(200)}
    <p style="margin: 0; font-family: ${SERIF}; font-style: italic; font-size: 24px">You are the Seer.</p>
    <p style="margin: 0; font-size: 14px; line-height: 1.45; color: ${C.silver}">Each night you learn whether one player is good or evil. Your Villager waits behind.</p>
  </div>
  <p style="margin: auto 0 0; text-align: center; font-size: 13px; color: ${C.pewter}">Keep your phone face down at night</p>`));

for (const [name, html] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT, name + '.dc.html'), html);
  console.log(name, html.length);
}
