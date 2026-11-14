// Generates the "A · Blood Moon Rite" boards.
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'dw-canvas', 'project');

const C = {
  abyss: '#0E0A0A', clot: '#1A1112', vein: '#24171A', line: '#3D2628',
  moon: '#B83A2C', moonHi: '#D4503F', copper: '#C27A4E',
  bone: '#E8DCC8', ash: '#A8968A', dim: '#6E5D57', text: '#F2EADF',
};
const SANS = "'Hanken Grotesk', sans-serif";
const DISP = "'Cinzel', serif";
const SPOKEN = "'Spectral', serif";
const FONTS = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&amp;family=Spectral:ital,wght@0,500;1,400;1,500&amp;family=Hanken+Grotesk:wght@400;500;600&amp;display=swap';

function page(title, w, body) {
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
<link href="${FONTS}" rel="stylesheet">
<style>
body{margin:0}
a{color:${C.bone}}a:hover{color:#ffffff}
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

const bg = (deg = 0) => `radial-gradient(120% 48% at 50% ${deg}%, #2a1212 0%, ${C.abyss} 62%)`;
const primary = (label) => `<button type="button" style="height: 58px; border: 0; border-radius: 4px; background: ${C.bone}; color: ${C.abyss}; font-family: ${SANS}; font-weight: 600; font-size: 18px">${label}</button>`;
const quiet = (label) => `<button type="button" style="height: 44px; border: 0; background: transparent; color: ${C.ash}; font-family: ${SANS}; font-size: 15px">${label}</button>`;
const menuBtn = `<button type="button" aria-label="Menu" style="width: 44px; height: 44px; border-radius: 50%; border: 1px solid ${C.line}; background: transparent; color: ${C.ash}; font-size: 20px">⋯</button>`;
const label = (t) => `<span style="font-family: ${DISP}; font-size: 13px; font-weight: 600; letter-spacing: 0.22em; text-transform: uppercase; color: ${C.ash}">${t}</span>`;

// One eclipse moon: stage 0 = full blood moon, stage 5 = swallowed.
function moon(stage, size, state) {
  const r = size / 2 - 1;
  const cx = size / 2;
  const off = (1 - stage / 5) * size * 1.05; // shadow slides over the moon
  const op = state === 'past' ? 0.4 : state === 'next' ? 0.7 : 1;
  const ring = `<circle cx="${cx}" cy="${cx}" r="${state === 'now' ? r : r - 0.5}" fill="none" stroke="${state === 'now' ? C.bone : C.copper}" stroke-width="${state === 'now' ? 2 : 1}"></circle>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true" style="opacity: ${op}"><clipPath id="m${stage}${size}"><circle cx="${cx}" cy="${cx}" r="${r}"></circle></clipPath><circle cx="${cx}" cy="${cx}" r="${r}" fill="${C.moon}"></circle><circle cx="${cx + off}" cy="${cx}" r="${r}" fill="${C.abyss}" clip-path="url(#m${stage}${size})"></circle>${ring}</svg>`;
}

const CALLS = ['Guardian', 'Wolves', 'Seer', 'Witch', 'Poison', 'Dawn'];
function rail(current) {
  const items = CALLS.map((n, i) => {
    const state = i < current ? 'past' : i === current ? 'now' : 'next';
    const size = i === current ? 26 : 20;
    const col = i === current ? C.text : C.ash;
    const w = i === current ? 600 : 400;
    return `    <span style="display: flex; flex-direction: column; align-items: center; gap: 5px; flex: 1"><span style="height: 26px; display: flex; align-items: center">${moon(i, size, state)}</span><span style="font-size: 11px; font-weight: ${w}; color: ${col}">${n}</span></span>`;
  }).join('\n');
  return `  <div style="display: flex; align-items: flex-end; gap: 4px" aria-label="Call ${current + 1} of 6: the ${CALLS[current]}">\n${items}\n  </div>`;
}

// The ritual circle behind the seat ring (346×330 box, centre 173,160).
function ritualCircle() {
  const cx = 173, cy = 160;
  let ticks = '';
  for (let a = 0; a < 360; a += 7.5) {
    const rad = (a * Math.PI) / 180;
    const long = a % 45 === 22.5;
    const r1 = 150, r2 = long ? 160 : 155;
    ticks += `<line x1="${(cx + r1 * Math.sin(rad)).toFixed(1)}" y1="${(cy - r1 * Math.cos(rad)).toFixed(1)}" x2="${(cx + r2 * Math.sin(rad)).toFixed(1)}" y2="${(cy - r2 * Math.cos(rad)).toFixed(1)}"></line>`;
  }
  // small sigils between the seats
  let sigils = '';
  for (let k = 0; k < 8; k++) {
    const rad = ((k * 45 + 22.5) * Math.PI) / 180;
    const x = cx + 128 * Math.sin(rad), y = cy - 128 * Math.cos(rad);
    sigils += `<path d="M${(x).toFixed(1)} ${(y - 5).toFixed(1)} L${(x + 4.5).toFixed(1)} ${(y + 3.5).toFixed(1)} L${(x - 4.5).toFixed(1)} ${(y + 3.5).toFixed(1)} Z M${(x).toFixed(1)} ${(y - 5).toFixed(1)} V${(y + 6).toFixed(1)}"></path>`;
  }
  return `<svg width="346" height="330" viewBox="0 0 346 330" aria-hidden="true" style="position: absolute; left: 0; top: 0"><g fill="none" stroke="${C.line}" stroke-width="1"><circle cx="${cx}" cy="${cy}" r="150"></circle><circle cx="${cx}" cy="${cy}" r="104"></circle><circle cx="${cx}" cy="${cy}" r="98" stroke-dasharray="2 4"></circle>${ticks}</g><g fill="none" stroke="#6b3a34" stroke-width="1.2">${sigils}</g></svg>`;
}

const SEATS = [
  [1, 'Anna', 145, 4], [2, 'Ben', 235, 42], [3, 'Cleo', 273, 132], [4, 'Dan', 235, 222],
  [5, 'Eva', 145, 260], [6, 'Finn', 55, 222], [7, 'Gus', 17, 132], [8, 'Hana', 55, 42],
];
function seat(n, name, x, y, kind) {
  const base = `position: absolute; left: ${x}px; top: ${y}px; width: 56px; height: 56px; border-radius: 50%; box-sizing: border-box; font-family: ${SANS}; font-weight: 600; font-size: 20px`;
  if (kind === 'dead') return `    <span aria-label="Seat 7, Gus, out" style="${base}; border: 1px solid #2a1c1d; background: ${C.abyss}; display: flex; align-items: center; justify-content: center; color: #4f403c; text-decoration: line-through">7</span>`;
  if (kind === 'self') return `    <button type="button" aria-label="Seat ${n}, ${name}, the Seer" style="${base}; border: 1px dashed ${C.ash}; background: ${C.abyss}; color: ${C.ash}">${n}</button>`;
  if (kind === 'chosen') return `    <button type="button" aria-pressed="true" aria-label="Seat ${n}, ${name}, chosen" style="${base}; border: 3px solid ${C.bone}; background: #2c1a1a; color: ${C.text}">${n}</button>`;
  if (kind === 'accused') return `    <button type="button" aria-pressed="true" aria-label="Seat ${n}, ${name}, accused" style="${base}; border: 3px solid ${C.moonHi}; background: #2c1414; color: ${C.text}">${n}</button>`;
  if (kind === 'voted') return `    <button type="button" aria-label="Seat ${n}, ${name}, voted for 5" style="${base}; border: 2px solid ${C.bone}; background: #2a1d1c; color: ${C.text}">${n}</button>\n    <span aria-hidden="true" style="position: absolute; left: ${x + 44}px; top: ${y - 4}px; font-size: 11px; font-weight: 600; color: ${C.abyss}; background: ${C.bone}; border-radius: 999px; padding: 2px 6px">→5</span>`;
  return `    <button type="button" aria-label="Seat ${n}, ${name}" style="${base}; border: 1px solid ${C.line}; background: ${C.clot}; color: ${C.text}">${n}</button>`;
}
function ring(kinds, centre, ariaLabel) {
  const seats = SEATS.map(([n, name, x, y]) => seat(n, name, x, y, kinds[n] || 'open')).join('\n');
  return `  <div style="position: relative; width: 346px; height: 330px; margin-top: 4px" aria-label="${ariaLabel}">
    ${ritualCircle()}
    <div style="position: absolute; left: 75px; top: 62px; width: 196px; height: 196px; border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; text-align: center">
${centre}
    </div>
${seats}
  </div>`;
}

const header = (left) => `  <div style="display: flex; align-items: center; justify-content: space-between">
    ${label(left)}
    ${menuBtn}
  </div>`;

const files = {};

// 1 · concept
const sw = (hex, name, border) => `<div style="display: flex; flex-direction: column; gap: 6px"><div style="height: 48px; border-radius: 4px; background: ${hex};${border ? ` border: 1px solid ${C.line};` : ''}"></div><span style="font-size: 13px; line-height: 1.3; color: ${C.ash}">${name}</span></div>`;
files['A-blood-1-concept'] = page('Blood Moon Rite · concept', 480, `<div style="width: 480px; height: 844px; box-sizing: border-box; padding: 40px 36px; background: ${bg(0)}; color: ${C.text}; font-family: ${SANS}; display: flex; flex-direction: column; gap: 24px">
  <div style="display: flex; flex-direction: column; gap: 10px">
    ${label('Direction A · variant')}
    <div style="display: flex; align-items: center; gap: 16px">
      ${moon(2, 54, 'next')}
      <h1 style="margin: 0; font-family: ${DISP}; font-weight: 600; font-size: 40px; line-height: 1.05; letter-spacing: 0.04em">Blood Moon Rite</h1>
    </div>
    <p style="margin: 0; font-size: 16px; line-height: 1.5; color: #d6c9b8">Moon Rite pushed into horror. The same ritual and the same seat ring, now drawn inside a summoning circle under a red moon that is swallowed, call by call, until dawn.</p>
  </div>
  <div style="display: flex; flex-direction: column; gap: 10px">
    ${label('Palette')}
    <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px">
      ${sw(C.abyss, 'Abyss #0E0A0A', true)}
      ${sw(C.clot, 'Clot #1A1112', true)}
      ${sw(C.line, 'Vein line #3D2628')}
      ${sw(C.bone, 'Bone #E8DCC8, the one action')}
      ${sw(C.moon, 'Blood moon #B83A2C, moon, wolves, danger')}
      ${sw(C.copper, 'Copper #C27A4E, the moon’s rim')}
    </div>
  </div>
  <div style="display: flex; flex-direction: column; gap: 8px">
    ${label('Type')}
    <p style="margin: 0; font-family: ${DISP}; font-weight: 600; font-size: 26px; letter-spacing: 0.06em">The Seer</p>
    <p style="margin: 0; font-family: ${SPOKEN}; font-style: italic; font-size: 25px; line-height: 1.25">“Seer, open your eyes.”</p>
    <p style="margin: 0; font-size: 15px; line-height: 1.45; color: ${C.ash}">Cinzel, carved capitals, for names and titles · Spectral italic for every line read aloud · Hanken Grotesk for everything you tap</p>
  </div>
  <div style="display: flex; flex-direction: column; gap: 10px">
    ${label('The ideas')}
    <p style="margin: 0; font-size: 15px; line-height: 1.45">The eclipse rail: each call of the night is a moon a little more swallowed. Dawn is the total eclipse.</p>
    <p style="margin: 0; font-size: 15px; line-height: 1.45">The ritual circle: the seat ring sits inside a drawn circle of ticks and small sigils. The answer appears in its heart.</p>
    <p style="margin: 0; font-size: 15px; line-height: 1.45">Red is reserved: the moon, the wolves and every death. Everything you press is pale bone.</p>
  </div>
  <div style="margin-top: auto; display: flex; gap: 12px; align-items: center">
    <button type="button" style="flex: 1; height: 56px; border: 0; border-radius: 4px; background: ${C.bone}; color: ${C.abyss}; font-family: ${SANS}; font-weight: 600; font-size: 18px">Inspect Player 5</button>
    <button type="button" aria-label="Seat 5" style="width: 56px; height: 56px; border-radius: 50%; border: 3px solid ${C.bone}; background: #2c1a1a; color: ${C.text}; font-family: ${SANS}; font-weight: 600; font-size: 20px">5</button>
  </div>
</div>`);

// 2 · setup
const scen = (on, icon, name, badge, desc, foot) => `    <button type="button" aria-pressed="${on}" style="text-align: left; padding: 16px; border-radius: 4px; border: ${on ? `2px solid ${C.bone}` : `1px solid ${C.line}`}; background: ${on ? C.vein : C.clot}; color: ${C.text}; font-family: ${SANS}; display: flex; gap: 14px; align-items: flex-start">
      ${icon}
      <span style="display: flex; flex-direction: column; gap: 4px; flex: 1">
        <span style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px"><span style="font-family: ${DISP}; font-weight: 600; font-size: 20px; letter-spacing: 0.04em">${name}</span>${badge ? `<span style="font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: ${C.abyss}; background: ${C.bone}; padding: 3px 8px; border-radius: 999px">${badge}</span>` : ''}</span>
        <span style="font-size: 14px; line-height: 1.4; color: #d6c9b8">${desc}</span>
        <span style="font-size: 13px; color: ${C.ash}">${foot}</span>
      </span>
    </button>`;
const iconStd = `<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="${C.bone}"></circle></svg>`;
const iconBlood = `<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="${C.moon}"></circle><circle cx="20" cy="20" r="16" fill="none" stroke="${C.copper}" stroke-width="1.5"></circle></svg>`;
const iconGrave = `<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><path d="M10 36 V16 A10 10 0 0 1 30 16 V36 Z" fill="none" stroke="${C.ash}" stroke-width="2"></path><path d="M20 18 V30 M15 22 H25" stroke="${C.ash}" stroke-width="2"></path></svg>`;
files['A-blood-2-setup'] = page('Blood Moon Rite · setup', 390, `<div style="width: 390px; height: 844px; box-sizing: border-box; padding: 28px 22px 24px; background: ${bg(0)}; color: ${C.text}; font-family: ${SANS}; display: flex; flex-direction: column; gap: 18px">
  <div style="display: flex; align-items: center; justify-content: space-between">
    <button type="button" aria-label="Back" style="width: 44px; height: 44px; border-radius: 50%; border: 1px solid ${C.line}; background: transparent; color: ${C.ash}; font-size: 18px">‹</button>
    <div style="display: flex; gap: 8px; align-items: center" aria-label="Step 2 of 5">
      ${moon(5, 12, 'past')}${moon(1, 18, 'now')}${moon(0, 12, 'next')}${moon(0, 12, 'next')}${moon(0, 12, 'next')}
    </div>
    <span style="font-size: 14px; color: ${C.ash}; width: 44px; text-align: right">2 / 5</span>
  </div>
  <div style="display: flex; flex-direction: column; gap: 6px">
    ${label('8 players at the table')}
    <h1 style="margin: 0; font-family: ${DISP}; font-weight: 600; font-size: 30px; line-height: 1.1; letter-spacing: 0.03em">Which tale tonight?</h1>
    <p style="margin: 0; font-size: 15px; line-height: 1.45; color: #d6c9b8">Each scenario is a ready deck for 8. You can change single cards on the next step.</p>
  </div>
  <div style="display: flex; flex-direction: column; gap: 12px">
${scen(true, iconStd, 'Standard', 'Recommended', 'The classic deck. Seer, Witch, Guardian Angel, Hunter, Priest and Recluse against three wolves.', 'Best first game')}
${scen(false, iconBlood, 'Blood Moon', '', 'A wolf whose sacrifice seals the night, and a Demon Hunter who gambles every night.', 'Plays best at 8 · for groups who know the basics')}
${scen(false, iconGrave, 'Gravewatch', '', 'A lone Gargoyle who reads exact roles, and a Gravekeeper who learns what the vote killed.', 'Any size · more secrets in play')}
  </div>
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 8px">
    ${primary('Continue with Standard')}
    ${quiet('What’s the difference?')}
  </div>
</div>`);

// 3 · Seer
files['A-blood-3-night'] = page('Blood Moon Rite · the Seer', 390, `<div style="width: 390px; height: 844px; box-sizing: border-box; padding: 22px 22px 24px; background: ${bg(0)}; color: ${C.text}; font-family: ${SANS}; display: flex; flex-direction: column; gap: 14px">
${header('Night 2')}
${rail(2)}
  <div style="display: flex; flex-direction: column; gap: 6px; text-align: center; padding-top: 4px">
    <p style="margin: 0; font-size: 14px; color: ${C.ash}">Player 3 · Cleo</p>
    <h1 style="margin: 0; font-family: ${DISP}; font-weight: 600; font-size: 30px; letter-spacing: 0.08em">The Seer</h1>
    <p style="margin: 0; font-family: ${SPOKEN}; font-style: italic; font-size: 24px; line-height: 1.25">“Seer, open your eyes. Whom do you wish to inspect tonight?”</p>
  </div>
${ring({ 3: 'self', 5: 'chosen', 7: 'dead' }, `      <span style="font-size: 13px; color: ${C.ash}">Player 5 · Eva is</span>
      <span style="font-family: ${DISP}; font-weight: 700; font-size: 40px; letter-spacing: 0.16em; color: ${C.moonHi}">EVIL</span>
      <span style="font-size: 13px; color: ${C.ash}">signal it to the Seer</span>`, 'The table')}
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 6px">
    ${primary('Done · next: the Witch')}
    ${quiet('Back to the Wolves')}
  </div>
</div>`);

// 4 · theatre
files['A-blood-4-theatre'] = page('Blood Moon Rite · theatre call', 390, `<div style="width: 390px; height: 844px; box-sizing: border-box; padding: 22px 22px 24px; background: ${bg(0)}; color: ${C.text}; font-family: ${SANS}; display: flex; flex-direction: column; gap: 14px">
${header('Night 2')}
${rail(0)}
  <div style="display: flex; flex-direction: column; gap: 6px; text-align: center; padding-top: 4px">
    <p style="margin: 0; font-size: 14px; color: ${C.ash}">No one holds this role tonight</p>
    <h1 style="margin: 0; font-family: ${DISP}; font-weight: 600; font-size: 28px; letter-spacing: 0.06em">The Guardian Angel</h1>
    <p style="margin: 0; font-family: ${SPOKEN}; font-style: italic; font-size: 24px; line-height: 1.25">“Guardian, open your eyes. Whom will you protect tonight?”</p>
  </div>
  <div style="margin-top: 10px; padding: 18px; border-radius: 4px; border: 1px dashed ${C.line}; display: flex; flex-direction: column; gap: 10px; align-items: center; text-align: center">
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="${C.ash}" stroke-width="1.5"><circle cx="32" cy="32" r="28" stroke-dasharray="3 5"></circle><circle cx="32" cy="32" r="18"></circle><path d="M32 18 L44 39 H20 Z" stroke="#6b3a34"></path></g></svg>
    <p style="margin: 0; font-family: ${DISP}; font-size: 18px; font-weight: 600; letter-spacing: 0.08em">An empty call</p>
    <p style="margin: 0; font-size: 15px; line-height: 1.45; color: #d6c9b8">The Guardian Angel is gone. Read the line anyway, wait a few breaths as if someone chose, then continue. The sleeping table must not hear the difference.</p>
  </div>
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 6px">
    ${primary('Continue · next: the Wolves')}
    ${quiet('Why is it called?')}
  </div>
</div>`);

// 5 · vote
files['A-blood-5-vote'] = page('Blood Moon Rite · the vote', 390, `<div style="width: 390px; height: 844px; box-sizing: border-box; padding: 22px 22px 24px; background: linear-gradient(180deg, #23161a 0%, ${C.abyss} 55%); color: ${C.text}; font-family: ${SANS}; display: flex; flex-direction: column; gap: 14px">
${header('Day 2 · The vote')}
  <div style="display: flex; flex-direction: column; gap: 6px">
    <h1 style="margin: 0; font-family: ${DISP}; font-weight: 600; font-size: 28px; line-height: 1.15; letter-spacing: 0.03em">Who stands accused?</h1>
    <p style="margin: 0; font-size: 15px; line-height: 1.45; color: #d6c9b8">Tap the accused, then everyone who raised a hand against them.</p>
  </div>
${ring({ 1: 'voted', 2: 'voted', 4: 'voted', 8: 'voted', 5: 'accused', 7: 'dead' }, `      <span style="font-size: 13px; color: ${C.ash}">against Player 5 · Eva</span>
      <span style="font-family: ${DISP}; font-weight: 600; font-size: 60px; line-height: 1; font-variant-numeric: tabular-nums">4</span>
      <span style="font-size: 13px; color: ${C.ash}">votes · 3 needed</span>`, 'Votes around the table')}
  <div style="padding: 14px 16px; border-radius: 4px; border-left: 3px solid ${C.moon}; background: ${C.clot}; display: flex; flex-direction: column; gap: 4px">
    <span style="font-size: 16px; font-weight: 600">Eva is voted out</span>
    <span style="font-size: 14px; line-height: 1.4; color: #d6c9b8">Most votes and above the threshold of 3 (one third of the 7 living).</span>
  </div>
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 6px">
    ${primary('Confirm the vote')}
    ${quiet('Someone else got votes too')}
  </div>
</div>`);

// 6 · night falls
files['A-blood-6-fall'] = page('Blood Moon Rite · night falls', 390, `<button type="button" style="width: 390px; height: 844px; box-sizing: border-box; padding: 40px 28px 36px; border: 0; background: radial-gradient(90% 40% at 50% 30%, #2e1210 0%, ${C.abyss} 70%); color: ${C.text}; font-family: ${SANS}; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 22px">
  <span style="flex: 1"></span>
  <svg width="200" height="200" viewBox="0 0 200 200" aria-hidden="true">
    <g fill="none" stroke="${C.line}" stroke-width="1"><circle cx="100" cy="100" r="96"></circle><circle cx="100" cy="100" r="88" stroke-dasharray="2 5"></circle></g>
    <clipPath id="fallmoon"><circle cx="100" cy="100" r="72"></circle></clipPath>
    <circle cx="100" cy="100" r="72" fill="${C.moon}"></circle>
    <circle cx="78" cy="80" r="12" fill="#a33326"></circle><circle cx="118" cy="116" r="16" fill="#a33326"></circle><circle cx="112" cy="70" r="6" fill="#a33326"></circle>
    <circle cx="186" cy="92" r="72" fill="${C.abyss}" clip-path="url(#fallmoon)"></circle>
    <circle cx="100" cy="100" r="72" fill="none" stroke="${C.copper}" stroke-width="1.5"></circle>
  </svg>
  <span style="display: flex; flex-direction: column; gap: 10px">
    <span style="font-family: ${DISP}; font-weight: 600; font-size: 54px; line-height: 1; letter-spacing: 0.06em">Night <span style="color: ${C.moonHi}; font-variant-numeric: tabular-nums">2</span></span>
    <span style="font-family: ${SPOKEN}; font-style: italic; font-size: 25px; color: #d6c9b8">“Everyone, close your eyes.”</span>
  </span>
  <span style="font-size: 15px; color: ${C.ash}">6 calls tonight · 7 players still in</span>
  <span style="flex: 1"></span>
  <span style="font-family: ${DISP}; font-size: 13px; font-weight: 600; letter-spacing: 0.2em; text-transform: uppercase; color: ${C.ash}">Tap when the table is dark</span>
</button>`);

// 7 · player
const card = (blob, name, x, y, w, h, rot, extra) => `    <div style="position: absolute; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; border-radius: 6px; overflow: hidden; border: ${extra ? `2px solid ${C.bone}` : `1px solid ${C.line}`}; transform: rotate(${rot}deg);${extra ? '' : ' opacity: 0.8;'}">
      <img src="/_blob/${blob}" alt="" style="width: 100%; height: 100%; object-fit: cover">
      <span style="position: absolute; left: 0; right: 0; top: 0; padding: ${extra ? 14 : 12}px; text-align: center; font-family: ${DISP}; font-weight: 600; font-size: ${extra ? 26 : 20}px; letter-spacing: 0.1em; color: ${C.text}; background: linear-gradient(180deg, rgba(14,10,10,0.92), rgba(14,10,10,0))">${name}</span>${extra ? `
      <span style="position: absolute; left: 0; right: 0; bottom: 0; padding: 14px; text-align: center; font-size: 13px; letter-spacing: 0.18em; text-transform: uppercase; color: ${C.text}; background: linear-gradient(0deg, rgba(14,10,10,0.92), rgba(14,10,10,0))">Active</span>` : ''}
    </div>`;
files['A-blood-7-player'] = page('Blood Moon Rite · your cards', 390, `<div style="width: 390px; height: 844px; box-sizing: border-box; padding: 26px 24px 28px; background: radial-gradient(120% 55% at 50% 22%, #2a1212 0%, #080606 70%); color: ${C.text}; font-family: ${SANS}; display: flex; flex-direction: column; gap: 18px">
  <div style="display: flex; align-items: center; justify-content: space-between">
    <span style="display: flex; align-items: center; gap: 10px"><span style="width: 36px; height: 36px; border-radius: 50%; border: 1px solid ${C.bone}; display: flex; align-items: center; justify-content: center; font-weight: 600; font-variant-numeric: tabular-nums">5</span><span style="font-size: 17px; font-weight: 600">Eva</span></span>
    <span style="display: flex; align-items: center; gap: 8px">${moon(2, 16, 'next')}${label('Night 2')}</span>
  </div>
  <div style="position: relative; height: 520px; margin-top: 10px">
${card('3294ec8159f4f32a22fe534513c06bc7', 'Villager', 92, 0, 230, 330, 6, false)}
${card('efa797c6824c67d77d38a7ba06c0cdaa', 'Seer', 30, 110, 260, 380, -3, true)}
  </div>
  <div style="display: flex; flex-direction: column; gap: 6px; text-align: center">
    <p style="margin: 0; font-family: ${SPOKEN}; font-style: italic; font-size: 22px">You are the Seer.</p>
    <p style="margin: 0; font-size: 14px; line-height: 1.45; color: ${C.ash}">Each night you learn whether one player is good or evil. Your Villager waits behind.</p>
  </div>
  <p style="margin: auto 0 0; text-align: center; font-size: 13px; color: ${C.dim}">Keep your phone face down at night</p>
</div>`);

for (const [name, html] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT, `${name}.dc.html`), html);
  console.log(name, html.length);
}
