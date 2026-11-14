// Generates the C · Grimm variant boards.
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'dw-canvas', 'project');

const P = { pitch: '#0A0908', soot: '#16130F', thorn: '#2E2924', bone: '#E4E2DA', frost: '#C9C6BC', ash: '#9F9A8F', blood: '#C2342B' };
const H = "'Pirata One', serif", S = "'Alegreya', serif", U = "'Alegreya Sans', sans-serif";
const BG = `radial-gradient(120% 70% at 50% 30%, #13110E 0%, ${P.pitch} 70%)`;

function wrap(title, w, h, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Grimm · ${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=Pirata+One&amp;family=Alegreya:ital,wght@0,500;1,500&amp;family=Alegreya+Sans:wght@400;500;700&amp;display=swap" rel="stylesheet">
<style>
body{margin:0}
a{color:${P.bone}}a:hover{color:#ffffff}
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

const label = (t) => `<span style="font-family: ${U}; font-size: 13px; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; color: ${P.ash}">${t}</span>`;

// A thorn branch divider.
function thorns(w, id) {
  let spikes = '';
  for (let x = 14; x < w - 10; x += 26) {
    const up = (x / 26) % 2 < 1;
    spikes += up ? `<path d="M${x} 12 l5 -9 l3 9" fill="${P.frost}"></path>` : `<path d="M${x} 13 l5 9 l3 -9" fill="${P.frost}"></path>`;
  }
  return `<svg width="${w}" height="26" viewBox="0 0 ${w} 26" aria-hidden="true"><path d="M0 13 C ${w * 0.25} 9, ${w * 0.5} 17, ${w * 0.75} 12 S ${w - 10} 14, ${w} 13" fill="none" stroke="${P.frost}" stroke-width="2"></path>${spikes}</svg>`;
}

// Cross-hatched pine forest silhouette.
function forest(w, h, id, eyes) {
  const trees = [];
  let x = -10, i = 0;
  while (x < w + 20) {
    const tw = 34 + ((i * 17) % 22), th = h * (0.55 + ((i * 37) % 40) / 100);
    trees.push(`<path d="M${x} ${h} L${x + tw / 2} ${h - th} L${x + tw} ${h} Z M${x + tw * 0.2} ${h - th * 0.45} L${x + tw / 2} ${h - th * 0.8} L${x + tw * 0.8} ${h - th * 0.45} Z"></path>`);
    x += tw * 0.62; i++;
  }
  const eyePair = eyes ? `<g transform="translate(${eyes[0]} ${eyes[1]})"><path d="M0 6 Q9 -2 18 6 Q9 10 0 6 Z" fill="${P.blood}"></path><path d="M9 1.5 v8" stroke="${P.pitch}" stroke-width="2.2"></path><path d="M30 6 Q39 -2 48 6 Q39 10 30 6 Z" fill="${P.blood}"></path><path d="M39 1.5 v8" stroke="${P.pitch}" stroke-width="2.2"></path></g>` : '';
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="5" stroke="${P.thorn}" stroke-width="1.6"></line></pattern></defs><g fill="url(#${id})" stroke="${P.ash}" stroke-width="1.2">${trees.join('')}</g><rect x="0" y="${h - 6}" width="${w}" height="6" fill="${P.pitch}"></rect>${eyePair}</svg>`;
}

// Three claw marks.
function claws(w, h) {
  return `<svg width="${w}" height="${h}" viewBox="0 0 60 80" aria-hidden="true"><path d="M10 4 Q4 40 14 76 Q12 40 16 6 Z M28 2 Q22 40 32 78 Q30 40 34 4 Z M46 6 Q40 40 50 74 Q48 40 52 8 Z" fill="${P.blood}"></path></svg>`;
}

const primary = (t, bg = P.bone, fg = P.pitch) => `<button type="button" style="height: 58px; border: 0; border-radius: 4px; background: ${bg}; color: ${fg}; font-family: ${U}; font-weight: 700; font-size: 19px; letter-spacing: 0.02em">${t}</button>`;
const quiet = (t) => `<button type="button" style="height: 44px; border: 0; background: transparent; color: ${P.ash}; font-family: ${U}; font-size: 16px">${t}</button>`;
const why = (q, a) => `<details style="padding: 12px 14px; border-radius: 4px; border: 1px solid ${P.thorn}; background: ${P.soot}"><summary style="font-family: ${U}; font-size: 16px; font-weight: 700; cursor: pointer; color: ${P.frost}; min-height: 22px">Why? · ${q}</summary><p style="margin: 8px 0 0; font-family: ${U}; font-size: 15px; line-height: 1.45; color: ${P.frost}">${a}</p></details>`;
const say = (t, size = 26) => `<div style="display: flex; flex-direction: column; gap: 6px">${label('Say')}<p style="margin: 0; font-family: ${S}; font-style: italic; font-weight: 500; font-size: ${size}px; line-height: 1.28; color: ${P.bone}">${t}</p></div>`;
const doo = (t) => `<div style="display: flex; flex-direction: column; gap: 6px">${label('Do')}<p style="margin: 0; font-family: ${U}; font-size: 17px; line-height: 1.45; color: ${P.frost}">${t}</p></div>`;
const chapter = (night, turn, step) => `<div style="display: flex; justify-content: space-between; align-items: baseline"><span style="display: flex; align-items: baseline; gap: 10px"><span style="font-family: ${H}; font-size: 30px; line-height: 1; color: ${P.bone}">${night}</span><span style="font-family: ${S}; font-style: italic; font-size: 20px; color: ${P.frost}">${turn}</span></span>${step ? `<span style="font-family: ${U}; font-size: 14px; color: ${P.ash}">${step}</span>` : ''}</div>`;
const screen = (inner, pad = '22px 20px', gap = 14) => `<div style="width: 390px; height: 844px; box-sizing: border-box; padding: ${pad}; background: ${BG}; color: ${P.bone}; font-family: ${U}; display: flex; flex-direction: column; gap: ${gap}px">
${inner}
</div>`;

// Night progress: six scratches, done ones in bone, current in blood.
function scratches(done, current, total) {
  let s = '';
  for (let i = 0; i < total; i++) {
    const c = i < done ? P.frost : i === current ? P.blood : P.thorn;
    s += `<path d="M${8 + i * 22} 4 l-4 16" stroke="${c}" stroke-width="${i === current ? 4 : 3}" stroke-linecap="round"></path>`;
  }
  return `<svg width="${total * 22}" height="24" viewBox="0 0 ${total * 22} 24" role="img" aria-label="Call ${current + 1} of ${total}">${s}</svg>`;
}

const files = {};

// 1 · concept
const sw = (hex, name, border) => `<div style="display: flex; flex-direction: column; gap: 6px"><div style="height: 30px; border-radius: 3px; background: ${hex};${border ? ` border: 1px solid ${P.thorn};` : ''}"></div><span style="font-size: 13px; line-height: 1.3; color: ${P.frost}">${name}</span></div>`;
files['C-grimm-1-concept'] = ['concept', 480, `<div style="width: 480px; height: 844px; box-sizing: border-box; padding: 28px 36px 30px; background: ${BG}; color: ${P.bone}; font-family: ${U}; display: flex; flex-direction: column; gap: 14px">
  <div style="display: flex; flex-direction: column; gap: 8px">
    <p style="margin: 0; font-size: 13px; letter-spacing: 0.2em; text-transform: uppercase; color: ${P.ash}">Direction C · variant</p>
    <h1 style="margin: 0; font-family: ${H}; font-weight: 400; font-size: 58px; line-height: 1">Grimm</h1>
    <p style="margin: 0; font-size: 17px; line-height: 1.5; color: ${P.frost}">The Folk Tale taken into the forest. Still the storyteller at your shoulder with Say, Do and Why, but the woodcuts turn to etchings; red means something has bled.</p>
  </div>
  <div style="flex: none; height: 70px">${forest(408, 70, 'hc1', [250, 40])}</div>
  <div style="display: flex; flex-direction: column; gap: 10px">
    <p style="margin: 0; font-size: 13px; letter-spacing: 0.14em; text-transform: uppercase; color: ${P.ash}">Palette</p>
    <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px">
      ${sw(P.pitch, 'Pitch #0A0908', true)}
      ${sw(P.soot, 'Soot #16130F', true)}
      ${sw(P.thorn, 'Thorn #2E2924')}
      ${sw(P.bone, 'Cold bone #E4E2DA, the action')}
      ${sw(P.ash, 'Lichen #9F9A8F')}
      ${sw(P.blood, 'Blood #C2342B, wolves, death, the kill')}
    </div>
  </div>
  <div style="display: flex; flex-direction: column; gap: 6px">
    <p style="margin: 0; font-size: 13px; letter-spacing: 0.14em; text-transform: uppercase; color: ${P.ash}">Type</p>
    <p style="margin: 0; font-family: ${H}; font-size: 34px; line-height: 1">Night falls</p>
    <p style="margin: 0; font-family: ${S}; font-style: italic; font-weight: 500; font-size: 22px; line-height: 1.25">“The village sleeps. Close your eyes.”</p>
    <p style="margin: 0; font-size: 15px; color: ${P.frost}">Pirata One for chapter titles only · Alegreya italic for the spoken tale · Alegreya Sans for every tap</p>
  </div>
  <div style="display: flex; flex-direction: column; gap: 8px">
    <p style="margin: 0; font-size: 13px; letter-spacing: 0.14em; text-transform: uppercase; color: ${P.ash}">The ideas</p>
    <p style="margin: 0; font-size: 15px; line-height: 1.45">Etched, cross-hatched forest and thorns frame the quiet screens; tap areas stay plain.</p>
    <p style="margin: 0; font-size: 15px; line-height: 1.45">Red is earned: wolf eyes, claw marks on an Evil reading, and the button that kills.</p>
    <p style="margin: 0; font-size: 15px; line-height: 1.45">The night is counted in scratches on the wall; votes are tallies gouged in wood.</p>
  </div>
  <button type="button" style="margin-top: auto; height: 58px; border: 0; border-radius: 4px; background: ${P.bone}; color: ${P.pitch}; font-family: ${U}; font-weight: 700; font-size: 19px">Enter the wood</button>
</div>`];

// 2 · setup
const opt = (on, icon, name, desc, good) => `<button type="button" aria-pressed="${on}" style="text-align: left; padding: 14px; border-radius: 4px; border: ${on ? `2px solid ${P.bone}` : `1px solid ${P.thorn}`}; background: ${on ? '#1C1814' : P.soot}; color: ${P.bone}; display: flex; gap: 14px; align-items: flex-start; font-family: ${U}">
      ${icon}
      <span style="display: flex; flex-direction: column; gap: 3px">
        <span style="font-family: ${H}; font-size: 27px; line-height: 1.05">${name}</span>
        <span style="font-size: 15px; line-height: 1.4; color: ${P.frost}">${desc}</span>
        <span style="font-size: 14px; color: ${P.ash}">${good}</span>
      </span>
    </button>`;
const hatchDefs = (id, c) => `<defs><pattern id="${id}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4" stroke="${c}" stroke-width="1.4"></line></pattern></defs>`;
const iconStd = `<svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true" style="flex: none">${hatchDefs('hs1', P.frost)}<circle cx="23" cy="20" r="14" fill="url(#hs1)" stroke="${P.bone}" stroke-width="2"></circle><path d="M2 44 L10 30 L16 44 Z M12 44 L20 26 L28 44 Z M26 44 L34 30 L42 44 Z" fill="${P.pitch}" stroke="${P.bone}" stroke-width="1.5"></path></svg>`;
const iconBlood = `<svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true" style="flex: none"><circle cx="23" cy="20" r="14" fill="${P.blood}"></circle><path d="M17 33 q0 6 2 8 q2 -2 2 -8 Z M27 33 q0 4 1.5 6 q1.5 -2 1.5 -6 Z" fill="${P.blood}"></path><path d="M2 44 L10 32 L16 44 Z M30 44 L38 32 L44 44 Z" fill="${P.pitch}" stroke="${P.bone}" stroke-width="1.5"></path></svg>`;
const iconGrave = `<svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true" style="flex: none">${hatchDefs('hs3', P.ash)}<path d="M13 40 V18 a10 10 0 0 1 20 0 V40 Z" fill="url(#hs3)" stroke="${P.bone}" stroke-width="2"></path><path d="M23 19 v11 M18.5 23.5 h9" stroke="${P.bone}" stroke-width="2"></path><path d="M4 41 h38" stroke="${P.bone}" stroke-width="2"></path><path d="M6 41 l2 -5 M11 41 l1 -4 M36 41 l1 -5 M40 41 l2 -4" stroke="${P.ash}" stroke-width="1.4"></path></svg>`;
files['C-grimm-2-setup'] = ['setup', 390, screen(`  <div style="display: flex; justify-content: space-between; align-items: center">
    <button type="button" aria-label="Back" style="width: 44px; height: 44px; border-radius: 4px; border: 1px solid ${P.thorn}; background: transparent; color: ${P.frost}; font-size: 20px">‹</button>
    <span style="font-size: 13px; letter-spacing: 0.18em; text-transform: uppercase; color: ${P.ash}">Chapter 2 of 5 · The tale</span>
    <span style="width: 44px"></span>
  </div>
  <h1 style="margin: 0; font-family: ${H}; font-weight: 400; font-size: 38px; line-height: 1.05">Which tale will you tell tonight?</h1>
  <div style="padding: 12px 14px; border-radius: 4px; border-left: 3px solid ${P.frost}; background: ${P.soot}">
    <p style="margin: 0; font-size: 16px; line-height: 1.45; color: ${P.frost}">First time in the wood? Choose Standard. I'll explain every role as it wakes.</p>
  </div>
  <div style="display: flex; flex-direction: column; gap: 10px">
    ${opt(true, iconStd, 'Standard', 'The old tale: a Seer, a Witch, a Guardian Angel and three wolves among you.', 'Good for: first games, mixed groups')}
    ${opt(false, iconBlood, 'Blood Moon', 'One wolf can give its life to blind the village for a night. A Demon Hunter gambles each dark.', 'Good for: groups who know the basics · best at 8')}
    ${opt(false, iconGrave, 'Gravewatch', 'A stone Gargoyle watches alone; a Gravekeeper learns what the village buried.', 'Good for: players who like secrets · any size')}
  </div>
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 10px">
    ${thorns(350)}
    ${primary('Tell the Standard tale')}
  </div>`, '24px 20px', 16)];

// 3 · the Seer
files['C-grimm-3-night'] = ['the Seer', 390, screen(`  ${chapter('Night 2', "the Seer's turn", '3 of 6')}
  ${scratches(2, 2, 6)}
  <p style="margin: 0; font-size: 16px; color: ${P.ash}">Cleo, seat 3, holds the Seer</p>
  ${say('“Seer, open your eyes. Who do you want to inspect this night?”')}
  ${doo('Watch where the Seer points. Tap that player, then give the Seer the answer with your sign.')}
  <div style="position: relative; padding: 16px 18px; border-radius: 4px; border: 2px solid ${P.blood}; background: #1A0F0D; display: flex; align-items: center; justify-content: space-between; gap: 12px">
    <span style="display: flex; flex-direction: column; gap: 6px">
      <span style="font-size: 16px; color: ${P.frost}">Eva, seat 5, is</span>
      <span style="font-family: ${H}; font-size: 54px; line-height: 0.95; color: ${P.blood}">Evil</span>
      <span style="font-size: 15px; color: ${P.frost}">Give the Seer your “evil” sign.</span>
    </span>
    ${claws(60, 80)}
  </div>
  <button type="button" style="align-self: flex-start; height: 44px; padding: 0 14px; border-radius: 4px; border: 1px solid ${P.thorn}; background: transparent; color: ${P.bone}; font-family: ${U}; font-size: 16px">Change player</button>
  ${why('Can a wolf look good?', "The Seer only sees a player's active card. A wolf hiding a Villager on top, or holding two wolf cards, reads as good.")}
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 6px">
    ${primary('Next: the Witch')}
    ${quiet('Back to the wolves')}
  </div>`)];

// 4 · theatre call
files['C-grimm-4-theatre'] = ['a theatre call', 390, screen(`  ${chapter('Night 2', "the Guardian's turn", '1 of 6')}
  ${scratches(0, 0, 6)}
  <p style="margin: 0; font-size: 16px; color: ${P.ash}">No one holds the Guardian Angel any more</p>
  ${say('“Guardian, open your eyes. Who do you want to protect this night?”')}
  ${doo('Say it just as always. Count slowly to five, as if someone were choosing. Nothing to tap.')}
  <svg width="350" height="130" viewBox="0 0 350 130" aria-hidden="true">
    ${hatchDefs('ht4', P.thorn)}
    <path d="M95 64 Q175 8 255 64 Q175 112 95 64 Z" fill="url(#ht4)" stroke="${P.frost}" stroke-width="2"></path>
    <path d="M98 66 Q175 102 252 66" fill="none" stroke="${P.frost}" stroke-width="2.4"></path>
    <path d="M122 80 l-8 14 M146 89 l-4 15 M175 92 v15 M204 89 l4 15 M228 80 l8 14" stroke="${P.frost}" stroke-width="2"></path>
    <path d="M40 64 h40 M270 64 h40" stroke="${P.thorn}" stroke-width="2"></path>
    <path d="M52 64 l4 -7 l3 7 M70 64 l4 7 l3 -7 M282 64 l4 -7 l3 7 M300 64 l4 7 l3 -7" fill="${P.thorn}"></path>
  </svg>
  <p style="margin: -6px 0 0; text-align: center; font-family: ${S}; font-style: italic; font-size: 18px; color: ${P.ash}">one… two… three… four… five…</p>
  ${why("Call a role that's gone?", 'Every role in the deck is called every night. If you skipped the Guardian, the sleeping table would know the Guardian Angel is dead.')}
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 6px">
    ${primary('Next: the wolves')}
    ${quiet('Back')}
  </div>`)];

// 5 · the vote
const voter = (on, t) => `<button type="button" aria-pressed="${on}" style="height: 54px; padding: 0 14px; border-radius: 4px; border: 1px solid ${on ? P.bone : P.thorn}; background: ${on ? '#221E19' : P.soot}; color: ${on ? P.bone : P.frost}; display: flex; align-items: center; justify-content: space-between; font-family: ${U}; font-size: 17px"><span>${t}</span>${on ? `<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 10 l5 6 l9 -14" stroke="${P.bone}" stroke-width="2.4" stroke-linecap="round"></path></svg>` : '<span></span>'}</button>`;
files['C-grimm-5-vote'] = ['the vote', 390, screen(`  ${chapter('Day 2', 'the village decides')}
  ${say('“Hands up, all who would cast out Eva.”', 24)}
  <div style="padding: 14px 16px; border-radius: 4px; border: 2px solid ${P.bone}; background: #1C1814; display: flex; align-items: center; justify-content: space-between">
    <span style="display: flex; flex-direction: column; gap: 2px"><span style="font-family: ${H}; font-size: 30px; line-height: 1">Eva</span><span style="font-size: 15px; color: ${P.ash}">seat 5 · accused</span></span>
    <svg width="110" height="52" viewBox="0 0 110 52" role="img" aria-label="4 votes">
      <path d="M12 6 l-3 40 M27 5 l-2 41 M42 6 l-3 40 M57 5 l-2 41" stroke="${P.bone}" stroke-width="3.4" stroke-linecap="round"></path>
      <path d="M12 6 l2 6 M27 5 l2 6 M42 6 l2 6 M57 5 l2 6" stroke="${P.bone}" stroke-width="1.6" stroke-linecap="round"></path>
      <path d="M80 6 l-3 40" stroke="${P.thorn}" stroke-width="3.4" stroke-linecap="round"></path>
    </svg>
  </div>
  ${label('Do · tick every raised hand')}
  <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px">
    ${voter(true, '1 · Anna')}
    ${voter(true, '2 · Ben')}
    ${voter(false, '3 · Cleo')}
    ${voter(true, '4 · Dan')}
    ${voter(false, '6 · Finn')}
    ${voter(true, '8 · Hana')}
  </div>
  <p style="margin: 2px 0 0; font-size: 17px; line-height: 1.45; color: ${P.frost}"><b style="color: ${P.bone}">4 hands</b>, enough to cast out (3 needed of 7 living). <span style="color: ${P.ash}">No one else has more.</span></p>
  ${why('Why does the GM count?', 'You keep the tally so no one argues later. Eva can still speak before the village decides.')}
  <div style="margin-top: auto; display: flex; flex-direction: column; gap: 6px">
    ${primary('Cast out Eva', P.blood, '#FFF8F2')}
    ${quiet('Someone else was accused too')}
  </div>`, '22px 20px', 12)];

// 6 · night falls
files['C-grimm-6-fall'] = ['night falls', 390, `<button type="button" style="width: 390px; height: 844px; box-sizing: border-box; padding: 0 0 34px; border: 0; background: ${BG}; color: ${P.bone}; font-family: ${U}; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 18px">
  <svg width="390" height="420" viewBox="0 0 390 420" aria-hidden="true">
    ${hatchDefs('hm6', P.ash)}
    <circle cx="195" cy="150" r="70" fill="${P.bone}"></circle>
    <path d="M150 128 a70 70 0 0 1 72 -40" fill="none" stroke="${P.ash}" stroke-width="1.2"></path>
    <circle cx="225" cy="168" r="22" fill="url(#hm6)"></circle>
    <circle cx="170" cy="120" r="10" fill="url(#hm6)"></circle>
    <path d="M60 60 q8 -6 14 0 q6 -6 14 0 M290 90 q7 -5 12 0 q5 -5 12 0" fill="none" stroke="${P.ash}" stroke-width="2"></path>
  </svg>
  <div style="margin-top: -210px; width: 390px">${forest(390, 210, 'hf6', [214, 150])}</div>
  <span style="display: flex; flex-direction: column; gap: 6px">
    <span style="font-family: ${H}; font-size: 68px; line-height: 1">Night falls</span>
    <span style="font-family: ${S}; font-style: italic; font-size: 22px; color: ${P.frost}">the second night</span>
  </span>
  <span style="display: flex; flex-direction: column; gap: 6px; padding: 0 26px">
    ${label('Say')}
    <span style="font-family: ${S}; font-style: italic; font-weight: 500; font-size: 26px; line-height: 1.25">“The village sleeps. Close your eyes.”</span>
  </span>
  <span style="flex: 1"></span>
  <span style="font-size: 15px; letter-spacing: 0.14em; text-transform: uppercase; color: ${P.ash}">Tap when every eye is closed</span>
</button>`];

// 7 · player cards
const card = (blob, name, w, h, x, y, rot, frame, big) => `<div style="position: absolute; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; box-sizing: border-box; padding: ${big ? 10 : 8}px; background: ${frame}; border-radius: 3px; transform: rotate(${rot}deg)">
      <div style="width: 100%; height: 100%; border: 2px solid ${P.pitch}; overflow: hidden; position: relative; background: ${P.pitch}">
        <img src="${blob}" alt="" style="width: 100%; height: 100%; object-fit: cover;${big ? '' : ' opacity: 0.75;'}">
        <span style="position: absolute; left: 0; right: 0; bottom: 0; padding: ${big ? 10 : 8}px; background: ${frame}; color: ${P.pitch}; font-family: ${H}; font-size: ${big ? 32 : 22}px; line-height: 1; text-align: center">${name}</span>
      </div>
    </div>`;
files['C-grimm-7-player'] = ['your cards', 390, screen(`  <div style="display: flex; align-items: baseline; justify-content: space-between">
    <span style="font-family: ${H}; font-size: 32px; line-height: 1">Eva <span style="font-family: ${U}; font-size: 16px; color: ${P.ash}">· seat 5</span></span>
    <span style="font-family: ${S}; font-style: italic; font-size: 19px; color: ${P.frost}">the second night</span>
  </div>
  ${thorns(350)}
  <div style="position: relative; height: 520px">
    ${card('/_blob/3294ec8159f4f32a22fe534513c06bc7', 'Villager', 206, 296, 118, 6, 6, '#BDBAB0', false)}
    ${card('/_blob/efa797c6824c67d77d38a7ba06c0cdaa', 'The Seer', 258, 388, 16, 104, -3, P.bone, true)}
  </div>
  <p style="margin: 0; font-family: ${S}; font-style: italic; font-weight: 500; font-size: 21px; line-height: 1.3; text-align: center">Each night you may learn whether one soul is good or wicked.</p>
  <p style="margin: auto 0 0; text-align: center; font-size: 14px; color: ${P.ash}">Your Villager lies beneath · phone face down at night</p>`, '24px 20px 26px', 14)];

for (const [name, [title, w, body]] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT, name + '.dc.html'), wrap(title, w, 844, body));
  console.log('wrote', name);
}
