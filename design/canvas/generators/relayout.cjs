const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, 'dw-canvas', 'project', 'canvas.json');
const c = JSON.parse(fs.readFileSync(file, 'utf8'));

const xs = [0, 560, 1030, 1500, 1970, 2440, 2910];
const screens = ['Setup: scenario', 'Night: the Seer', 'Night: theatre call', 'Day: the vote', 'Night falls', 'Player: your cards'];
const slugs = ['setup', 'night', 'theatre', 'vote', 'fall', 'player'];

const rows = [
  { key: 'A', files: ['Main.dc.html', 'A2-setup.dc.html', 'A3-night.dc.html', 'A4-theatre.dc.html', 'A5-vote.dc.html', 'A6-fall.dc.html', 'A7-player.dc.html'],
    label: 'A · Moon Rite', title: 'A · Moon Rite (original): the night as a ritual; the table as a circle' },
  { prefix: 'A-blood', label: 'A2 · Blood Moon Rite', title: 'A2 · Blood Moon Rite: Moon Rite pushed into horror; an eclipse through the night' },
  { prefix: 'A-silver', label: 'A3 · Silver Vigil', title: 'A3 · Silver Vigil: Moon Rite cold and quiet; a star chart of the table' },
  { key: 'C', files: ['C1-concept.dc.html', 'C2-setup.dc.html', 'C3-night.dc.html', 'C4-theatre.dc.html', 'C5-vote.dc.html', 'C6-fall.dc.html', 'C7-player.dc.html'],
    label: 'C · Folk Tale', title: 'C · Folk Tale (original): a storyteller coach for the first-time GM' },
  { prefix: 'C-grimm', label: 'C2 · Grimm', title: 'C2 · Grimm: Folk Tale in the dark forest; etched, thorned, more blood' },
  { prefix: 'C-book', label: 'C3 · Illuminated Book', title: 'C3 · Illuminated Book: Folk Tale as a candlelit book of tales' },
  { key: 'B', files: ['B1-concept.dc.html', 'B2-setup.dc.html', 'B3-night.dc.html', 'B4-theatre.dc.html', 'B5-vote.dc.html', 'B6-fall.dc.html', 'B7-player.dc.html'],
    label: 'B · Ember Console', title: 'B · Ember Console (not picked): an instrument; say it, tap a seat number' },
];

c.boards = {};
c.order = [];
c.notes = {};
rows.forEach((row, r) => {
  const y = 300 + r * 1300;
  const files = row.files || [`${row.prefix}-1-concept.dc.html`, ...slugs.map((s, i) => `${row.prefix}-${i + 2}-${s}.dc.html`)];
  files.forEach((f, i) => {
    c.boards[f] = { x: xs[i], y, w: i === 0 ? 480 : 390, h: 844, title: `${row.label} · ${i === 0 ? 'concept' : screens[i - 1]}` };
    c.order.push(f);
  });
  c.notes[`title${r}`] = { x: 0, y: y - 280, text: row.title, kind: 'title1', maxW: 3300 };
});
c.title = 'Double Werewolf — redesign directions';
fs.writeFileSync(file, JSON.stringify(c, null, 2) + '\n');
console.log(c.order.length, 'boards');
