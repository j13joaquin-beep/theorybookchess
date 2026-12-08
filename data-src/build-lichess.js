/* Builds the puzzle shards from the Lichess puzzle database (CC0, database.lichess.org).
   node data-src/build-lichess.js path/to/lichess_db_puzzle.csv.zst
   Keeps opening-phase puzzles that are well played and rated (popularity >= 50, >= 100 plays,
   rating deviation <= 110), and writes them into assets/pz/ as one small JSON file per
   50-point rating band and chunk, plus assets/pz/index.json. */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), readline = require('readline');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'assets', 'pz');
const MIN = 400, MAX = 3000, BAND = 50, CHUNK = 1500;
const KEEP = new Set(['mate', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5', 'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck',
  'hangingPiece', 'trappedPiece', 'sacrifice', 'deflection', 'attraction', 'clearance', 'interference', 'intermezzo', 'xRayAttack',
  'capturingDefender', 'exposedKing', 'kingsideAttack', 'queensideAttack', 'smotheredMate', 'backRankMate', 'anastasiaMate', 'arabianMate',
  'bodenMate', 'doubleBishopMate', 'dovetailMate', 'hookMate', 'crushing', 'advantage', 'quietMove', 'defensiveMove', 'promotion',
  'enPassant', 'castling', 'oneMove', 'short', 'long', 'veryLong', 'zugzwang', 'equality']);

/* Proper opening names (with apostrophes and accents) from the Lichess opening list. */
const strip = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const proper = {};
for (const f of 'abcde') {
  const p = path.join(__dirname, f + '.tsv');
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').split('\n').slice(1)) {
    const name = line.split('\t')[1]; if (!name) continue;
    const fam = name.split(':')[0];
    proper[strip(fam)] = fam;
    proper[strip(name.split(',')[0])] = name.split(',')[0];
  }
}
function openingName(tags) {
  const t = tags.split(' ').filter(Boolean);
  if (!t.length) return null;
  const fam = t[0], last = t[t.length - 1];
  const famName = proper[strip(fam)] || fam.replace(/_/g, ' ');
  if (last === fam || /^Other_variations$/i.test(last.slice(fam.length + 1))) return famName;
  const varPart = last.startsWith(fam + '_') ? last.slice(fam.length + 1) : last;
  const full = famName + ': ' + varPart.replace(/_/g, ' ');
  return proper[strip(full)] || full;
}
/* Link to a course, like build.py does for the site's own puzzles. */
const ops = JSON.parse(fs.readFileSync(path.join(ROOT, 'openings.json'), 'utf8'));
const norm = t => t.replace(/[’']s?(?=\s|$|:)/g, '').toLowerCase();
function course(name) {
  const n = norm(name);
  const m = ops.filter(o => n.includes(norm(o.name)) || (!o.name.includes(':') && n.startsWith(norm(o.name))));
  m.sort((a, b) => b.name.length - a.name.length || n.indexOf(norm(b.name)) - n.indexOf(norm(a.name)));
  return m.length ? m[0].slug : null;
}

async function main() {
  const src = process.argv[2];
  const rl = readline.createInterface({ input: fs.createReadStream(src).pipe(zlib.createZstdDecompress()), crlfDelay: Infinity });
  const bands = {}, names = [], nameIdx = new Map(), slugs = [];
  let header = true, kept = 0;
  for await (const line of rl) {
    if (header) { header = false; continue; }
    const [id, fen, moves, rating, rd, pop, plays, themes, , tags] = line.split(',');
    const r = +rating;
    if (r < MIN || r >= MAX + BAND) continue;
    const th = themes.split(' ');
    if (!th.includes('opening') || !tags || +pop < 50 || +plays < 100 || +rd > 110) continue;
    if (/[a-h][1-8][a-h][1-8][rbn]/.test(moves)) continue;   // the board always promotes to a queen
    const nm = openingName(tags); if (!nm) continue;
    if (!nameIdx.has(nm)) { nameIdx.set(nm, names.length); names.push(nm); slugs.push(course(nm)); }
    const b = Math.min(MAX, Math.floor(r / BAND) * BAND);
    (bands[b] = bands[b] || []).push([id, fen, moves, r, th.filter(x => KEEP.has(x)).join(' '), nameIdx.get(nm)]);
    kept++;
  }
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const index = { source: 'Lichess puzzle database (CC0), opening-phase puzzles', band: BAND, min: MIN, max: MAX, total: kept, bands: {}, names, slugs };
  for (const b of Object.keys(bands).map(Number).sort((x, y) => x - y)) {
    const list = bands[b];
    // shuffle deterministically so every chunk mixes the whole band
    let seed = b * 7919 + 1;
    for (let i = list.length - 1; i > 0; i--) { seed = (seed * 1103515245 + 12345) % 2147483648; const j = seed % (i + 1); [list[i], list[j]] = [list[j], list[i]]; }
    const chunks = Math.ceil(list.length / CHUNK);
    for (let c = 0; c < chunks; c++) fs.writeFileSync(path.join(OUT, `${b}-${c}.json`), JSON.stringify(list.slice(c * CHUNK, (c + 1) * CHUNK)));
    index.bands[b] = [list.length, chunks];
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
  console.log('kept', kept, 'bands', Object.keys(bands).length, 'openings', names.length, 'linked to a course', slugs.filter(Boolean).length);
}
main();
