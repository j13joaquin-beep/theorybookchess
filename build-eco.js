// Builds assets/eco.js from the Lichess opening list (data-src/*.tsv, CC0) plus our own lines.
// Run: node build-eco.js
const fs = require('fs'), path = require('path');
const C = require('./assets/engine.js');
const ops = require('./openings.json');

const names = [];          // [eco, name]
const fin = {};            // position key -> index into names (the opening this position *is*)
const next = {};           // position key -> { san: weight }  (known continuations)
let bad = 0;

function addLine(sans, nameIdx, weight) {
  let s = C.start();
  for (const san of sans) {
    const k = C.key(s);
    const m = C.find(s, san);
    if (!m) { bad++; return; }
    const tidy = C.san(s, m).replace(/[+#]/g, '');
    (next[k] = next[k] || {})[tidy] = (next[k][tidy] || 0) + weight;
    s = C.play(s, m);
  }
  if (nameIdx !== null) {
    const k = C.key(s);
    // keep the shortest (most general) name for a position reached by several move orders
    if (fin[k] === undefined || names[fin[k]][1].length > names[nameIdx][1].length) fin[k] = nameIdx;
  }
}

for (const f of 'abcde') {
  const rows = fs.readFileSync(path.join(__dirname, 'data-src', f + '.tsv'), 'utf8').trim().split('\n').slice(1);
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t');
    const sans = pgn.trim().split(/\s+/).filter(t => !/^\d+\.+$/.test(t));
    names.push([eco, name]);
    addLine(sans, names.length - 1, 1);
  }
}
// Our own course lines are main lines: weight them so the coach prefers them.
for (const o of ops) for (const l of o.lines) addLine(l.moves.map(m => m[0]), null, 25);

const compactNext = {};
for (const k in next) compactNext[k] = Object.entries(next[k]).sort((a, b) => b[1] - a[1]).map(([s, w]) => s + ':' + w).join(',');
const out = 'window.ECO = ' + JSON.stringify({ names, fin, next: compactNext }) + ';\n';
fs.writeFileSync(path.join(__dirname, 'assets', 'eco.js'), out);
console.log('names', names.length, 'positions', Object.keys(compactNext).length, 'bad lines', bad, 'bytes', out.length);
