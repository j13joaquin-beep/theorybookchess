/* Turns engine-found puzzles into finished ones: checks every move, names the tactic,
   writes the explanation and gives each one a rating from how hard it is to see.
   node data-src/make-puzzles.js gen1.json [gen2.json ...]  → merges into puzzles.json */
const fs = require('fs'), path = require('path');
const C = require('../assets/engine.js');
const ROOT = path.join(__dirname, '..');
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const PN = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const SIDE = { w: 'White', b: 'Black' };

/* Deterministic "random" so rebuilding gives the same ratings. */
const hash = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
const jitter = (id, span) => (hash(id) % 1000 / 1000 - .5) * 2 * span;
const pick = (id, arr) => arr[hash(id + 'x') % arr.length];

function moveNo(i, san) { return Math.floor(i / 2) + 1 + (i % 2 ? '...' : '.') + san; }

/* Enemy pieces the piece on `sq` attacks (as if it were its turn). */
function attacks(s, sq) {
  const t = { ...s, turn: s.b[sq].c, ep: -1 };
  return [...new Set(C.moves(t).filter(m => m.from === sq && t.b[m.to]).map(m => m.to))];
}
const defended = (s, sq) => C.attacked(s, sq, s.b[sq].c);

function analyse(p) {
  let s = C.start(), last = null, lastSan = null;
  for (const x of p.setup) { const m = C.find(s, x); if (!m) throw new Error(p.id + ' bad setup ' + x); last = m; lastSan = x; s = C.play(s, m); }
  const me = s.turn, opp = me === 'w' ? 'b' : 'w';
  const s0 = s, line = [];
  let gain = 0;
  for (let i = 0; i < p.solution.length; i++) {
    const m = C.find(s, p.solution[i]);
    if (!m) throw new Error(p.id + ' bad solution ' + p.solution[i]);
    const cap = s.b[m.to];
    if (cap) gain += (s.turn === me ? 1 : -1) * VAL[cap.t];
    line.push({ m, s, cap, san: p.solution[i] });
    s = C.play(s, m);
  }
  const end = s;
  const mate = !C.moves(end).length && C.inCheck(end);
  const f = p.f || {};
  const m1 = line[0].m, s1 = C.play(s0, m1), mover = s0.b[m1.from];
  const check = C.inCheck(s1);
  const lastPiece = s0.b[last.to];
  const userMoves = Math.ceil(p.solution.length / 2);
  const userCaps = line.filter((x, i) => i % 2 === 0 && x.cap);
  const bigCap = userCaps.slice().sort((a, b) => VAL[b.cap.t] - VAL[a.cap.t])[0];

  /* What m1 attacks afterwards (worth more than the attacker, or loose). */
  const hits = [];
  if (!mate) for (const t of attacks(s1, m1.to)) {
    const v = s1.b[t];
    if (v.t === 'k' || VAL[v.t] > VAL[mover.t] || !defended(s1, t)) hits.push(t);
  }
  let motif;
  if (mate) motif = 'mate';
  else if (line[0].cap && m1.to === last.to) motif = 'mover';
  else if (line[0].cap && userMoves === 1) motif = 'loose';
  else if (hits.length >= 2) motif = 'fork';
  else if (check && userCaps.length) motif = 'check';
  else if (!line[0].cap && !check && hits.length === 1) {
    const t = hits[0], piece = s1.b[t];
    // trapped: every move of the attacked piece still loses it
    const t2 = { ...s1, turn: opp };
    const escapes = C.moves(t2).filter(m => m.from === t).filter(m => {
      const n = C.play(t2, m); return !C.attacked(n, m.to, me) || defendedBy(n, m.to);
    });
    motif = escapes.length ? 'threat' : 'trap';
  } else if (line[0].cap) motif = 'capture-first';
  else motif = 'quiet';
  return { s0, me, opp, last, lastSan, lastPiece, line, m1, mover, check, hits, motif, gain, userMoves, bigCap, f, mate };
}
const defendedBy = (s, sq) => C.attacked(s, sq, s.b[sq].c);

/* Enemy pieces `me` newly threatens in `after` (worth attacking: king, or worth more than / loose). */
function newThreats(before, after, me) {
  const all = st => {
    const out = new Map();
    for (let i = 0; i < 64; i++) { const x = st.b[i]; if (x && x.c === me) for (const t of attacks(st, i)) { const v = st.b[t]; if (v.t === 'k' || VAL[v.t] > VAL[x.t] || !defended(st, t)) if (!out.has(t)) out.set(t, i); } }
    return out;
  };
  const a = all(before), b = all(after), res = [];
  for (const [t, from] of b) if (!a.has(t) || before.b[t] !== after.b[t]) res.push({ t, from, piece: after.b[t] });
  return res.filter(x => x.piece && x.piece.t !== 'p' || res.length < 2);
}
const nm = (st, sq) => st.b[sq].t === 'k' ? 'the king' : `the ${PN[st.b[sq].t]} on ${C.name(sq)}`;
const both = arr => arr.length > 2 ? arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1] : arr.join(' and ');

function describe(p, a) {
  const O = SIDE[a.opp], mistake = moveNo(p.setup.length - 1, a.lastSan);
  const m1 = p.solution[0], sq = C.name;
  const lp = PN[a.lastPiece.t];
  const big = a.bigCap ? `${PN[a.bigCap.cap.t]} on ${sq(a.bigCap.m.to)}` : null;
  const s1 = C.play(a.s0, a.m1);
  /* the closing part: what the rest of the line does */
  let end = '';
  if (a.userMoves > 1) {
    const L = a.line.length, lastUser = a.line[L - 1], after = C.play(lastUser.s, lastUser.m);
    const th = newThreats(lastUser.s, after, a.me).filter(x => x.from === lastUser.m.to);
    const rest = p.solution.slice(1, -1).join(' ');
    if (!lastUser.cap && th.length >= 2) end = ` After ${rest}, ${lastUser.san} forks ${both(th.slice(0, 2).map(x => nm(after, x.t)))}.`;
    else if (lastUser.cap) end = ` After ${rest}, ${lastUser.san} collects the ${PN[lastUser.cap.t]}${a.gain >= 5 ? ' and you are far ahead' : a.gain >= 3 ? ' and you are a piece up' : a.gain > 0 ? ' and you are ahead' : ''}.`;
    else return null;
  }
  const loose = a.bigCap && !defended(a.bigCap.s, a.bigCap.m.to);
  switch (a.motif) {
    case 'mover':
      if (!loose) return `${mistake} put the ${lp} on ${sq(a.last.to)}, where your ${PN[a.mover.t]} can take it. Even if ${O} recaptures, ${m1} wins material.${end}`;
      return pick(p.id, [
        `${mistake} put the ${lp} on ${sq(a.last.to)}, where nothing protects it. ${m1} wins it.${end} Before every move, ask what your opponent's last move left loose.`,
        `${O}'s ${mistake} walks the ${lp} into a capture: nothing defends ${sq(a.last.to)}. Take it with ${m1}.${end}`,
        `After ${mistake}, the ${lp} on ${sq(a.last.to)} hangs. ${m1} picks it up for free.${end}`
      ]);
    case 'loose':
      if (!loose) return pick(p.id, [`${mistake} left the ${big} where your ${PN[a.mover.t]} can take it. Even if ${O} recaptures, ${m1} wins material.`, `After ${mistake}, the ${big} is worth more than the ${PN[a.mover.t]} attacking it. ${m1} cashes in.`]);
      return pick(p.id, [
        `${mistake} left the ${big} without protection. ${m1} takes it for free.`,
        `${O} played ${mistake} and forgot about the ${big}. ${m1} wins it for free.`
      ]);
    case 'fork': {
      const names = a.hits.slice(0, 2).map(h => nm(s1, h));
      return `${m1} attacks ${both(names)} at once, and ${O} can only deal with one.${end} The mistake was ${mistake}.`;
    }
    case 'check':
      if (!a.bigCap || VAL[a.bigCap.cap.t] < 3) return null;
      return `${m1} comes with check, so ${O} has no time to save the ${big}.${end} The mistake was ${mistake}.`;
    case 'trap': {
      const t = a.hits[0];
      return `${m1} attacks ${nm(s1, t)}, and it has no safe square left.${end} ${mistake} walked into the trap.`;
    }
    default: {
      const th = newThreats(a.s0, s1, a.me);
      const direct = th.filter(x => x.from === a.m1.to), disc = C.inCheck(a.s0) ? [] : th.filter(x => x.from !== a.m1.to);
      if (direct.length === 1 && direct[0].piece.t === 'k' && !disc.length) return null;
      const discWord = x => attacks(a.s0, x.from).includes(x.t) ? `takes away the defender of ${nm(s1, x.t)}` : `opens a line to ${nm(s1, x.t)}`;
      let what;
      if (a.line[0].cap && direct.length) what = `${m1} takes the ${PN[a.line[0].cap.t]} and hits ${both(direct.slice(0, 2).map(x => nm(s1, x.t)))}`;
      else if (direct.length && disc.length) what = `${m1} attacks ${nm(s1, direct[0].t)} and also ${discWord(disc[0])}`;
      else if (direct.length >= 2) what = `${m1} attacks ${both(direct.slice(0, 2).map(x => nm(s1, x.t)))}`;
      else if (direct.length) what = `${m1} attacks ${nm(s1, direct[0].t)}, and ${O} has no good way to save it`;
      else if (disc.length) what = `${m1} ${discWord(disc[0]).replace('opens a line to', 'uncovers an attack on')}`;
      else if (a.line[0].cap) what = `${m1} starts a sequence that wins material by force`;
      else return null;
      return `${what}.${end} The mistake was ${mistake}.`;
    }
  }
}

/* Difficulty: how hidden the idea is, how many moves you must find, and how deep an engine has to look. */
const BASE = { mover: 0, loose: 1.4, 'capture-first': 2.2, check: 2.4, fork: 2.8, threat: 3.6, trap: 4.2, quiet: 4.4, mate: 2 };
function rate(p, a) {
  let x = BASE[a.motif];
  x += (a.userMoves - 1) * 1.6;
  x += Math.min(6, Math.max(0, (a.f.found || 1) - 1)) * .55;
  if (a.f.quiet || (!a.line[0].cap && !a.check)) x += .6;
  if (a.gain < 3 && !a.mate) x += .5;               // small gains are harder to judge
  if (a.motif === 'mover' && a.bigCap && VAL[a.bigCap.cap.t] >= 5) x -= .3;
  const r = 450 + x * 235 + jitter(p.id, 70);
  return Math.max(400, Math.min(2350, Math.round(r / 10) * 10));
}
const level = r => r < 800 ? 'Beginner' : r < 1400 ? 'Intermediate' : r < 1900 ? 'Advanced' : 'Master';

function main() {
  const files = process.argv.slice(2);
  const raw = [].concat(...files.map(f => JSON.parse(fs.readFileSync(f, 'utf8'))));
  const hand = JSON.parse(fs.readFileSync(path.join(ROOT, 'puzzles.json'), 'utf8')).filter(p => !p.gen);
  const seen = new Set(hand.map(p => p.id)), seenPos = new Set();
  const out = [], counts = {}, family = {};
  // stronger motifs first so the cap on easy grabs keeps the most varied ones
  const items = raw.map(p => { try { return { p, a: analyse(p) }; } catch (e) { console.warn(e.message); return null; } }).filter(Boolean);
  items.sort((x, y) => (BASE[y.a.motif] - BASE[x.a.motif]) || (hash(x.p.id) - hash(y.p.id)));
  for (const { p, a } of items) {
    if (seen.has(p.id)) continue;
    const pos = C.key ? C.key(a.s0) : p.setup.join(' ');
    if (seenPos.has(pos)) continue;
    const fam = p.name.split(':')[0];
    if (a.motif === 'mover') {
      if ((counts.mover || 0) >= 45) continue;
      if ((family[fam] || 0) >= 2) continue;
      family[fam] = (family[fam] || 0) + 1;
    }
    seen.add(p.id); seenPos.add(pos);
    counts[a.motif] = (counts[a.motif] || 0) + 1;
    const explain = describe(p, a);
    if (!explain) { counts.vague = (counts.vague || 0) + 1; continue; }
    const rating = rate(p, a);
    out.push({
      id: p.id, name: p.name, level: level(rating), opening: null,
      setup: p.setup, solution: p.solution,
      goal: p.goal.replace(/win material\.$/, a.gain >= 3 ? 'win a piece.' : 'win material.'),
      explain, rating, gen: 1
    });
  }
  const ord = out.slice().sort((x, y) => x.rating - y.rating);
  ord.forEach((p, i) => {
    const q = ord.length > 1 ? i / (ord.length - 1) : 0;
    p.rating = Math.max(400, Math.min(2350, Math.round(((p.rating + 400 + q * 1900) / 2) / 10) * 10));
    p.level = level(p.rating);
  });
  const all = hand.concat(out).sort((a, b) => a.rating - b.rating);
  fs.writeFileSync(path.join(ROOT, 'puzzles.json'), JSON.stringify(all, null, 1));
  const buckets = {};
  for (const p of all) { const b = Math.floor(p.rating / 200) * 200; buckets[b] = (buckets[b] || 0) + 1; }
  console.log('motifs', counts, '\ntotal', all.length, '\nbuckets', buckets);
}
main();
