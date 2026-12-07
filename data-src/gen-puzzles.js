/* Puzzle generator (development tool, not part of the site).
   Runs in the browser on play.html (needs engine.js and eco.js). Mines the final positions of the
   Lichess opening list for positions where the side to move has one clearly winning move. */
(function () {
  const C = window.Chess, E = window.ECO;
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const PN = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const side = c => c === 'w' ? 'White' : 'Black';

  function makeWorker(path) {
    const w = new Worker(path), L = [];
    w.onmessage = e => L.slice().forEach(f => f(String(e.data)));
    const send = c => w.postMessage(c);
    const wait = tok => new Promise(r => { const f = l => { if (l.startsWith(tok)) { L.splice(L.indexOf(f), 1); r(l); } }; L.push(f); });
    let q = Promise.resolve();
    const ready = (async () => { send('uci'); await wait('uciok'); send('isready'); await wait('readyok'); })();
    function search(fen, go, mpv) {
      const job = async () => {
        await ready;
        send('setoption name MultiPV value ' + mpv); send('isready'); await wait('readyok');
        const lines = {};
        const f = l => {
          if (l.startsWith('info') && l.includes(' pv ')) {
            const mp = +((l.match(/ multipv (\d+)/) || [0, 1])[1]); const sc = l.match(/score (cp|mate) (-?\d+)/);
            if (sc) { const n = +sc[2]; lines[mp] = { score: sc[1] === 'cp' ? n : (n > 0 ? 100000 - n : -100000 - n), mate: sc[1] === 'mate' ? n : null, pv: l.split(' pv ')[1].trim().split(' ') }; }
          }
        };
        L.push(f); send('position fen ' + fen); send('go ' + go);
        const b = await wait('bestmove'); L.splice(L.indexOf(f), 1);
        return { best: b.split(' ')[1], lines };
      };
      const p = q.then(job); q = p.catch(() => {}); return p;
    }
    return { search, kill: () => w.terminate() };
  }

  const material = s => s.b.reduce((a, p) => a + (p ? (p.c === 'w' ? 1 : -1) * VAL[p.t] : 0), 0);

  async function parseLines() {
    const out = [], seen = new Set();
    for (const f of 'abcde') {
      const txt = await (await fetch('/data-src/' + f + '.tsv')).text();
      for (const row of txt.trim().split('\n').slice(1)) {
        const [eco, name, pgn] = row.split('\t');
        const sans = pgn.trim().split(/\s+/).filter(t => !/^\d+\.+$/.test(t));
        if (sans.length < 3 || sans.length > 24) continue;
        let s = C.start(); const hist = [s]; let ok = true;
        for (const x of sans) { const m = C.find(s, x); if (!m) { ok = false; break; } s = C.play(s, m); hist.push(s); }
        if (!ok || !C.moves(s).length) continue;
        const k = C.key(s); if (seen.has(k)) continue; seen.add(k);
        out.push({ eco, name, sans, s, parent: hist[hist.length - 2] });
      }
    }
    return out;
  }

  /* Stage A: quick screen. Stage B: deep check, build the solution, rate it. */
  async function run(log) {
    const R = window.__gen = { stage: 'parse', done: 0, total: 0, kept: [], puzzles: [] };
    const cands = await parseLines();
    R.stage = 'screen'; R.total = cands.length;
    const ws = [0, 1, 2].map(() => makeWorker('/assets/stockfish/stockfish-19-lite-single.js'));
    const jobs = cands.slice();
    await Promise.all(ws.map(async w => {
      while (jobs.length) {
        const c = jobs.shift();
        const r = await w.search(C.fen(c.s), 'depth 11', 2);
        R.done++;
        const l1 = r.lines[1], l2 = r.lines[2];
        if (!l1) continue;
        const best = l1.score, second = l2 ? l2.score : -100000;
        const mateWin = l1.mate !== null && l1.mate > 0 && l1.mate <= 4;
        if (mateWin || (best >= 220 && best - second >= 180)) R.kept.push(c);
      }
    }));
    ws.forEach(w => w.kill());
    R.stage = 'verify'; R.done = 0; R.total = R.kept.length;
    const deep = [0, 1, 2].map(() => makeWorker('/assets/stockfish/stockfish-19-single.js'));
    const rater = [0, 1, 2].map(() => makeWorker('/assets/stockfish/stockfish-19-lite-single.js'));
    const jobs2 = R.kept.slice();
    await Promise.all(deep.map(async (w, wi) => {
      while (jobs2.length) {
        const c = jobs2.shift();
        try { const p = await build(c, w, rater[wi]); if (p) R.puzzles.push(p); } catch (e) { console.warn(e); }
        R.done++;
      }
    }));
    deep.concat(rater).forEach(w => w.kill());
    R.stage = 'done';
  }

  async function build(c, w, rater) {
    const me = c.s.turn;
    // the opponent's last move must have created the chance: the parent position was fine for them
    const par = await w.search(C.fen(c.parent), 'depth 16 movetime 2500', 1);
    if (!par.lines[1] || par.lines[1].score < -120) return null;
    let s = c.s; const sol = []; let mateIn = null;
    for (let step = 0; step < 4; step++) {
      const r = await w.search(C.fen(s), 'depth 18 movetime 4000', 2);
      const l1 = r.lines[1], l2 = r.lines[2];
      if (!l1) break;
      const isMate = l1.mate !== null && l1.mate > 0;
      const unique = isMate ? !(l2 && l2.mate !== null && l2.mate > 0 && l2.mate <= l1.mate + 1) : (l1.score >= 200 && (!l2 || l1.score - l2.score >= 150));
      if (!unique) break;
      if (step === 0) { if (isMate && l1.mate > 4) return null; mateIn = isMate ? l1.mate : null; }
      const m = C.fromUci(s, r.best); if (!m) break;
      sol.push(C.san(s, m)); s = C.play(s, m);
      if (!C.moves(s).length) break;                   // checkmate delivered
      if (!isMate && step >= 1) break;                 // material puzzles: at most two of your moves
      const reply = r.lines[1].pv[1] ? C.fromUci(s, r.lines[1].pv[1]) : null;
      if (!reply) break;
      sol.push(C.san(s, reply)); s = C.play(s, reply);
    }
    if (!sol.length) return null;
    while (sol.length % 2 === 0) sol.pop();            // always end on your move
    // what does it win?
    let end = c.s; for (const x of sol) end = C.play(end, C.find(end, x));
    const after = C.moves(end).length === 0 && C.inCheck(end);
    const deepEnd = await w.search(C.fen(end), 'depth 14 movetime 1500', 1);
    const gain = (material(end) - material(c.s)) * (me === 'w' ? 1 : -1);
    const finalEval = deepEnd.lines[1] ? -deepEnd.lines[1].score : 0;
    if (!after && finalEval < 180) return null;
    // difficulty: how deep a small engine must look to find the first move
    const first = C.find(c.s, sol[0]);
    let found = 15;
    for (let d = 1; d <= 14; d++) { const r = await rater.search(C.fen(c.s), 'depth ' + d, 1); if (r.best === C.uci(first)) { found = d; break; } }
    const cap = !!c.s.b[first.to], check = C.inCheck(C.play(c.s, first));
    const quiet = !cap && !check;
    const mover = c.s.b[first.to] ? null : null;
    const userMoves = Math.ceil(sol.length / 2);
    let rating = 450 + found * 95 + (userMoves - 1) * 160 + (quiet ? 140 : 0) - (check && userMoves === 1 ? 40 : 0);
    rating = Math.max(400, Math.min(2400, Math.round(rating / 10) * 10));
    const goal = after ? `${side(me)} to play and checkmate${userMoves > 1 ? ` in ${userMoves}` : ' in one'}.`
      : gain >= 8 ? `${side(me)} to play and win the queen.`
      : gain >= 5 ? `${side(me)} to play and win a rook.`
      : gain >= 2 ? `${side(me)} to play and win a piece.`
      : gain >= 1 ? `${side(me)} to play and win material.`
      : `${side(me)} to play and gain a winning advantage.`;
    const last = c.sans[c.sans.length - 1];
    const firstAfter = C.play(c.s, first);
    // a fork: the moved piece attacks two valuable targets
    const targets = []; for (let i = 0; i < 64; i++) { const p = firstAfter.b[i]; if (p && p.c !== me && (VAL[p.t] >= 3 || p.t === 'k')) { const t = { ...firstAfter, turn: me }; if (C.moves(t).some(m => m.from === first.to && m.to === i)) targets.push(PN[p.t]); } }
    const how = after ? 'Every escape square is covered.'
      : targets.length >= 2 ? `${sol[0]} attacks the ${targets.slice(0, 2).join(' and the ')} at once.`
      : check ? `${sol[0]} comes with check, so ${side(me === 'w' ? 'b' : 'w')} has no time to save everything.`
      : `${sol[0]} exploits the weakness ${last} created.`;
    return { id: 'z' + C.key(c.s), name: c.name, eco: c.eco, rating, setup: c.sans, solution: sol, goal,
      explain: `From the ${c.name}. After ${side(me === 'w' ? 'b' : 'w')}'s ${last}, ${how}` };
  }

  /* Version 2: natural mistakes inside the opening book, punished by the other side. */
  async function bookPositions() {
    const out = [], seen = new Set();
    for (const f of 'abcde') {
      const txt = await (await fetch('/data-src/' + f + '.tsv')).text();
      for (const row of txt.trim().split('\n').slice(1)) {
        const [eco, name, pgn] = row.split('\t');
        const sans = pgn.trim().split(/\s+/).filter(t => !/^\d+\.+$/.test(t));
        let s = C.start();
        for (let i = 0; i < sans.length && i < 16; i++) {
          const m = C.find(s, sans[i]); if (!m) break; s = C.play(s, m);
          const k = C.key(s); if (seen.has(k) || i < 2) continue; seen.add(k);
          out.push({ sans: sans.slice(0, i + 1), s });
        }
      }
    }
    return out;
  }
  function natural(s, m, ply) {
    const p = s.b[m.from];
    if (s.b[m.to] || m.castle) return true;
    if ((p.t === 'n' || p.t === 'b') && ((p.c === 'w' && m.from >= 56) || (p.c === 'b' && m.from < 8))) return true;
    if (p.t === 'p' && 'cdef'.includes(C.name(m.from)[0])) return true;
    if (p.t === 'q' && ply < 14) return true;
    if ((p.t === 'n' || p.t === 'b') && ply < 16) return true;
    return false;
  }
  function deepestName(sans) {
    let s = C.start(), name = null;
    for (const x of sans) { s = C.play(s, C.find(s, x)); const i = E.fin[C.key(s)]; if (i !== undefined) name = { eco: E.names[i][0], name: E.names[i][1] }; }
    return name;
  }
  async function runBlunders(limit = 900) {
    const R = window.__gen = { stage: 'positions', done: 0, total: 0, kept: [], puzzles: [] };
    const base = await bookPositions();
    R.stage = 'screen'; R.total = base.length;
    const ws = [0, 1, 2].map(() => makeWorker('/assets/stockfish/stockfish-19-lite-single.js'));
    const jobs = base.slice().sort(() => Math.random() - .5);
    await Promise.all(ws.map(async w => {
      while (jobs.length && R.kept.length < limit) {
        const b = jobs.shift();
        const r = await w.search(C.fen(b.s), 'depth 8', 60);
        R.done++;
        const lines = Object.values(r.lines); if (lines.length < 3) continue;
        const top = Math.max(...lines.map(l => l.score));
        const bad = lines.filter(l => top - l.score >= 260 && top - l.score <= 1200 && l.score > -1500 && l.pv[0]).map(l => ({ l, m: C.fromUci(b.s, l.pv[0]) }))
          .filter(x => x.m && natural(b.s, x.m, b.sans.length));
        if (!bad.length) continue;
        bad.sort((a, c) => (top - a.l.score) - (top - c.l.score));      // the mildest-looking big mistake
        const x = bad[0];
        const sans = b.sans.concat(C.san(b.s, x.m)).map(t => t.replace(/[+#]/g, ''));
        const s = C.play(b.s, x.m);
        const nm = deepestName(sans) || { eco: '', name: 'Opening' };
        R.kept.push({ eco: nm.eco, name: nm.name, sans, s, parent: b.s });
      }
    }));
    ws.forEach(w => w.kill());
    R.stage = 'verify'; R.done = 0; R.total = R.kept.length;
    const deep = [0, 1, 2].map(() => makeWorker('/assets/stockfish/stockfish-19-single.js'));
    const rater = [0, 1, 2].map(() => makeWorker('/assets/stockfish/stockfish-19-lite-single.js'));
    const jobs2 = R.kept.slice();
    await Promise.all(deep.map(async (w, wi) => {
      while (jobs2.length) {
        const c = jobs2.shift();
        try { const p = await build(c, w, rater[wi]); if (p) R.puzzles.push(p); } catch (e) { console.warn(e); }
        R.done++;
      }
    }));
    deep.concat(rater).forEach(w => w.kill());
    R.stage = 'done';
  }
  window.__runBlunders = runBlunders;

  /* Version 3: only mistakes whose punishment is a real tactic, not just taking the piece that moved. */
  async function runTactics(limit = 260) {
    const R = window.__gen = { stage: 'positions', done: 0, total: 0, kept: [], puzzles: [] };
    const base = await bookPositions();
    R.stage = 'screen'; R.total = base.length;
    const ws = [0, 1, 2].map(() => makeWorker('/assets/stockfish/stockfish-19-lite-single.js'));
    const jobs = base.slice().sort(() => Math.random() - .5);
    await Promise.all(ws.map(async w => {
      while (jobs.length && R.kept.length < limit) {
        const b = jobs.shift();
        const r = await w.search(C.fen(b.s), 'depth 9', 60);
        R.done++;
        const lines = Object.values(r.lines); if (lines.length < 3) continue;
        const top = Math.max(...lines.map(l => l.score));
        const cands = [];
        for (const l of lines) {
          const drop = top - l.score;
          if (drop < 250 || drop > 1500 || !l.pv[0] || !l.pv[1]) continue;
          const m = C.fromUci(b.s, l.pv[0]); if (!m || !natural(b.s, m, b.sans.length)) continue;
          const s1 = C.play(b.s, m), ref = C.fromUci(s1, l.pv[1]); if (!ref) continue;
          const takesMover = ref.to === m.to;                       // just taking the piece that moved
          const takesHanging = !!s1.b[ref.to] && !takesMover;
          const check = C.inCheck(C.play(s1, ref));
          if (takesMover) continue;
          if (takesHanging && !check) {                              // a plain capture elsewhere: keep only if the piece was defended
            const t = { ...s1, turn: s1.turn === 'w' ? 'b' : 'w' };
            if (!C.attacked(s1, ref.to, s1.turn === 'w' ? 'b' : 'w')) continue;
          }
          cands.push({ l, m, drop });
        }
        if (!cands.length) continue;
        cands.sort((a, c) => a.drop - c.drop);
        const x = cands[0];
        const sans = b.sans.concat(C.san(b.s, x.m));
        const s = C.play(b.s, x.m);
        const nm = deepestName(sans) || { eco: '', name: 'Opening' };
        R.kept.push({ eco: nm.eco, name: nm.name, sans, s, parent: b.s });
      }
    }));
    ws.forEach(w => w.kill());
    R.stage = 'verify'; R.done = 0; R.total = R.kept.length;
    const deep = [0, 1, 2].map(() => makeWorker('/assets/stockfish/stockfish-19-single.js'));
    const rater = [0, 1, 2].map(() => makeWorker('/assets/stockfish/stockfish-19-lite-single.js'));
    const jobs2 = R.kept.slice();
    await Promise.all(deep.map(async (w, wi) => {
      while (jobs2.length) {
        const c = jobs2.shift();
        try { const p = await build(c, w, rater[wi]); if (p) R.puzzles.push(p); } catch (e) { console.warn(e); }
        R.done++;
      }
    }));
    deep.concat(rater).forEach(w => w.kill());
    R.stage = 'done';
  }
  /* Difficulty features for any puzzle: how deep a small engine must search to find each of your moves. */
  async function features(list) {
    const w = makeWorker('/assets/stockfish/stockfish-19-lite-single.js');
    for (const p of list) {
      let s = C.start(); for (const x of p.setup) s = C.play(s, C.find(s, x));
      let worst = 0, quiet = 0;
      for (let i = 0; i < p.solution.length; i += 2) {
        const m = C.find(s, p.solution[i]);
        let found = 16;
        for (let d = 1; d <= 15; d++) { const r = await w.search(C.fen(s), 'depth ' + d, 1); if (r.best === C.uci(m)) { found = d; break; } }
        worst = Math.max(worst, found);
        if (i === 0) quiet = !s.b[m.to] && !C.inCheck(C.play(s, m)) ? 1 : 0;
        s = C.play(s, m); if (p.solution[i + 1]) s = C.play(s, C.find(s, p.solution[i + 1]));
      }
      let s0 = C.start(); const hist = []; for (const x of p.setup) { const m = C.find(s0, x); hist.push(m); s0 = C.play(s0, m); }
      const first = C.find(s0, p.solution[0]);
      p.f = { found: worst, quiet, moves: Math.ceil(p.solution.length / 2), takesMover: first.to === hist[hist.length - 1].to ? 1 : 0, mate: /#$/.test(p.solution[p.solution.length - 1]) ? 1 : 0 };
    }
    w.kill();
    return list;
  }
  window.__runTactics = runTactics; window.__features = features;
  window.__runGen = run;
})();
