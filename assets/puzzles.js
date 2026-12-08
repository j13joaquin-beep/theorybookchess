/* TheoryBookChess opening puzzles. Needs engine.js, openings.js, puzzles-data.js and app.js.
   Two sources: the site's own puzzles (puzzles-data.js, played from the start position) and the
   Lichess opening puzzles in assets/pz/, one small file per 50-point rating band, loaded on demand. */
(function () {
  const C = window.Chess, LOCAL = window.PUZZLES || [], OPS = window.OPENINGS;
  const PN = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
  const MIN = 400, MAX = 3000, STEP = 50;
  const KEY = 'tbc-puzzles', RANGE = 'tbc-pz-range', STREAK = 'tbc-pz-streak';
  const PZ = document.currentScript.src.replace(/puzzles\.js.*$/, 'pz/');
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const solved = () => load(KEY, {});
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = t => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const fmt = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const side = c => c === 'w' ? 'White' : 'Black';

  /* What a Lichess theme means, in one sentence. */
  const MOTIF = {
    fork: 'A fork: one piece attacks two targets at once.',
    pin: 'A pin: the piece in front can’t move without exposing something more valuable.',
    skewer: 'A skewer: the valuable piece in front must move and the one behind it falls.',
    discoveredAttack: 'A discovered attack: moving one piece unleashes another behind it.',
    doubleCheck: 'A double check: two pieces give check, so only the king can move.',
    hangingPiece: 'A loose piece: something was left undefended.',
    trappedPiece: 'A trapped piece: it has no safe square left.',
    sacrifice: 'A sacrifice: give material first to get more back.',
    deflection: 'A deflection: drag a defender away from its job.',
    attraction: 'An attraction: lure a piece, often the king, onto a bad square.',
    clearance: 'A clearance: get a piece out of the way so another can use its square or line.',
    interference: 'An interference: block the line between a piece and what it defends.',
    intermezzo: 'An in-between move: a stronger move before the expected recapture.',
    xRayAttack: 'An x-ray: a piece works through another one on the same line.',
    capturingDefender: 'Remove the defender: take the piece that guards the target.',
    exposedKing: 'An exposed king: the king’s cover is gone, so the attack lands.',
    smotheredMate: 'A smothered mate: the king is boxed in by its own pieces.',
    backRankMate: 'A back-rank mate: the king is trapped behind its own pawns.',
    quietMove: 'The key move is quiet: no check, no capture, but it can’t be answered.',
    defensiveMove: 'Find the only defence first.',
    promotion: 'Promotion decides it.',
    enPassant: 'En passant is the key.',
    zugzwang: 'Zugzwang: every reply makes things worse.'
  };
  const CODEWORD = m => (m.match(/mateIn(\d)/) || [])[1];

  document.addEventListener('DOMContentLoaded', async () => {
    const root = document.querySelector('[data-puzzles]');
    if (!root) return;
    const $ = s => root.querySelector(s);
    let Z = null, tick = null, IDX = { total: 0, bands: {}, names: [], slugs: [] };
    const chunks = {};

    const board = new window.TempoBoard($('#board'), {
      interactive: true, orient: 'w',
      canPick: p => Z && !Z.busy && !Z.done && p.c === Z.me && Z.s.turn === Z.me,
      onMove: (f, t) => tryMove(f, t)
    });

    /* ---------- puzzle sources ---------- */
    try { IDX = await (await fetch(PZ + 'index.json')).json(); } catch (e) { /* offline: only the site's own puzzles */ }
    const localIn = (lo, hi) => LOCAL.filter(p => p.rating >= lo && p.rating <= hi);
    const bandsIn = (lo, hi) => Object.keys(IDX.bands).map(Number).filter(b => b + STEP - 1 >= lo && b <= hi);
    const countIn = (lo, hi) => localIn(lo, hi).length + bandsIn(lo, hi).reduce((a, b) => a + IDX.bands[b][0], 0);
    async function chunk(b, c) {
      const k = b + '-' + c;
      if (!chunks[k]) chunks[k] = fetch(`${PZ}${k}.json`).then(r => r.json()).catch(e => { delete chunks[k]; throw e; });
      return chunks[k];
    }
    /* A Lichess record [id, fen, moves, rating, themes, opening] as a puzzle. */
    function fromLichess(r, b, c) {
      const [id, fen, moves, rating, themes, oi] = r;
      const uci = moves.split(' ');
      let s = C.fromFen(fen);
      const first = C.fromUci(s, uci[0]); if (!first) return null;
      const lastSan = C.san(s, first);
      const start = s; s = C.play(s, first);
      const sol = [];
      for (const u of uci.slice(1)) { const m = C.fromUci(s, u); if (!m) return null; sol.push(C.san(s, m)); s = C.play(s, m); }
      const th = themes ? themes.split(' ') : [];
      const me = start.turn === 'w' ? 'b' : 'w', mate = CODEWORD(themes || '');
      const goal = mate ? `${side(me)} to play and checkmate in ${mate}.` : th.includes('defensiveMove') || th.includes('equality') ? `${side(me)} to play and hold the position.`
        : th.includes('crushing') ? `${side(me)} to play and win.` : `${side(me)} to play and gain the advantage.`;
      const motifs = th.filter(x => MOTIF[x]).slice(0, 2).map(x => MOTIF[x]);
      return { id: 'L' + id, lichess: id, src: [b, c], fen, first, lastSan, start, solution: sol, rating, goal, motifs,
        name: IDX.names[oi], opening: IDX.slugs[oi] };
    }
    /* Pick a random puzzle rated lo..hi, preferring ones not solved yet. */
    async function pickIn(lo, hi) {
      const done = solved(), loc = localIn(lo, hi), bands = bandsIn(lo, hi);
      const total = loc.length + bands.reduce((a, b) => a + IDX.bands[b][0], 0);
      if (!total) return null;
      for (let tries = 0; tries < 8; tries++) {
        let r = Math.random() * total, p = null;
        if (r < loc.length) p = loc[r | 0];
        else {
          r -= loc.length;
          let b = bands[0];
          for (const x of bands) { if (r < IDX.bands[x][0]) { b = x; break; } r -= IDX.bands[x][0]; }
          const c = Math.random() * IDX.bands[b][1] | 0;
          let list;
          try { list = await chunk(b, c); } catch (e) { continue; }
          const pool = list.filter(x => x[3] >= lo && x[3] <= hi);
          if (!pool.length) continue;
          p = fromLichess(pool[Math.random() * pool.length | 0], b, c);
        }
        if (p && (!Z || p.id !== Z.p.id) && (!done[p.id] || tries >= 6)) return p;
      }
      return loc.length ? loc[Math.random() * loc.length | 0] : null;
    }
    async function byId(id, b, c) {
      const loc = LOCAL.find(p => p.id === id); if (loc) return loc;
      if (!/^L/.test(id) || !IDX.bands[b]) return null;
      try { const r = (await chunk(+b, +c)).find(x => x[0] === id.slice(1)); return r ? fromLichess(r, +b, +c) : null; } catch (e) { return null; }
    }

    /* ---------- rating range slider ---------- */
    const lo = $('#pz-lo'), hi = $('#pz-hi'), fill = $('.range-fill');
    const r0 = load(RANGE, [600, 1600]);
    [lo, hi].forEach(x => { x.min = MIN; x.max = MAX; x.step = STEP; });
    lo.value = r0[0]; hi.value = r0[1];
    function syncRange(e) {
      if (+lo.value > +hi.value - STEP) { if (e && e.target === lo) lo.value = +hi.value - STEP; else hi.value = +lo.value + STEP; }
      const a = (lo.value - MIN) / (MAX - MIN) * 100, b = (hi.value - MIN) / (MAX - MIN) * 100;
      fill.style.left = a + '%'; fill.style.width = (b - a) + '%';
      const n = countIn(+lo.value, +hi.value);
      $('.range-out').textContent = `${lo.value} to ${hi.value}`;
      $('.range-count').textContent = `${n.toLocaleString()} puzzle${n === 1 ? '' : 's'} in this range`;
      save(RANGE, [+lo.value, +hi.value]);
    }
    lo.addEventListener('input', syncRange); hi.addEventListener('input', syncRange);
    syncRange();

    function coach(tone, title, text) {
      const box = $('.coach');
      box.dataset.tone = tone;
      box.innerHTML = `<p class="c-title">${title}</p>` + (text ? `<p class="c-text">${text}</p>` : '');
    }
    function stats() {
      const n = Object.keys(solved()).length, total = LOCAL.length + (IDX.total || 0);
      $('.pz-count').textContent = `${n.toLocaleString()} solved of ${total.toLocaleString()}`;
    }

    /* ---------- streak: puzzles solved in a row on the first try with no hints ---------- */
    let ST = load(STREAK, { run: 0, best: 0 });
    function showStreak(bump) {
      $('.pz-run').textContent = ST.run; $('.pz-best').textContent = ST.best;
      const el = $('.pz-streak'); el.classList.toggle('hot', ST.run >= 3);
      if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    }
    function breakStreak() { if (ST.run) { ST.run = 0; save(STREAK, ST); showStreak(); } }
    showStreak();

    /* ---------- timer ---------- */
    function startTimer() {
      clearInterval(tick);
      Z.t0 = performance.now();
      const el = $('.pz-time');
      el.textContent = '0:00';
      tick = setInterval(() => { if (Z && !Z.done) el.textContent = fmt(performance.now() - Z.t0); }, 250);
    }

    /* ---------- loading a puzzle ---------- */
    async function show(p) {
      let s, last = null, pre = null;
      if (p.fen) { pre = p.start; last = p.first; s = C.play(pre, last); }
      else { s = C.start(); for (const san of p.setup) { last = C.find(s, san); s = C.play(s, last); } }
      Z = { p, s, me: s.turn, step: 0, busy: true, done: false, misses: 0, hint: 0, last, usedHint: false, broken: false };
      if (board.orient !== Z.me) board.flip();
      board.clearMarks();
      const op = p.opening && OPS.find(o => o.slug === p.opening);
      $('.pz-rating').textContent = p.rating;
      $('.pz-title').textContent = Z.me === 'w' ? 'White to play' : 'Black to play';
      $('.pz-from').innerHTML = op ? `From the <a href="openings/${op.slug}.html">${esc(p.name && p.name.startsWith(op.name) ? p.name : op.name)}</a>` : `From the ${esc(p.name || 'opening')}`;
      $('.pz-done').hidden = true;
      history.replaceState(null, '', '?p=' + p.id + (p.src ? `&b=${p.src[0]}&c=${p.src[1]}` : ''));
      if (pre) {
        // show the position before the opponent's move, then play it
        board.set(pre, { instant: true });
        coach('neutral', esc(p.goal), `${side(pre.turn)} just played <b>${esc(p.lastSan)}</b>. Find the best reply.`);
        await sleep(450);
        if (Z.p !== p) return;
        board.set(s, { last, sound: true });
      } else {
        board.set(s, { last, instant: true });
        coach('neutral', esc(p.goal), `The game went ${p.setup.map((x, i) => (i % 2 ? '' : (i / 2 + 1) + '.') + x).join(' ')}.`);
      }
      Z.busy = false;
      startTimer();
      stats();
    }
    async function next() {
      if (Z && !Z.done) breakStreak();
      const p = await pickIn(+lo.value, +hi.value);
      if (!p) { coach('hint', 'No puzzles in this range', 'Widen the rating range to find more.'); return; }
      show(p);
    }
    async function random() {
      if (Z && !Z.done) breakStreak();
      // a random rating first, so every level comes up, not mostly the common middle ratings
      const bands = Object.keys(IDX.bands).map(Number);
      const b = bands.length ? bands[Math.random() * bands.length | 0] : MIN;
      const p = await pickIn(b, b + STEP - 1) || await pickIn(MIN, MAX);
      if (p) show(p);
    }

    /* ---------- solving ---------- */
    async function tryMove(from, to) {
      if (!Z || Z.busy || Z.done) return;
      const s = Z.s, legal = C.moves(s).filter(m => m.from === from && m.to === to);
      if (!legal.length) return;
      const m = legal.find(x => !x.promo || x.promo === 'q') || legal[0];
      const want = C.find(s, Z.p.solution[Z.step]);
      const after = C.play(s, m);
      const isMate = !C.moves(after).length && C.inCheck(after);
      const wantMate = /#$/.test(Z.p.solution[Z.step]);
      const alts = ((Z.p.accept || {})[Z.step] || []).map(x => C.find(s, x)).filter(Boolean);
      const alt = alts.some(a => a.from === m.from && a.to === m.to);
      const ok = alt || (want && want.from === m.from && want.to === m.to && (!want.promo || want.promo === m.promo || !m.promo)) || (wantMate && isMate);
      Z.busy = true;
      board.set(after, { last: m, sound: true });
      if (!ok) {
        Z.misses++;
        if (!Z.broken) { Z.broken = true; breakStreak(); }
        board.mark({ wrong: m.to });
        if (window.SFX) setTimeout(() => SFX.wrong(), 160);
        coach('bad', 'Not quite', Z.misses > 1 ? 'Try again, or press Hint.' : 'That’s not it. Look for the most forcing move: checks, captures and threats.');
        await sleep(900);
        board.clearMarks();
        board.set(s, { last: Z.last });
        Z.busy = false;
        return;
      }
      Z.s = after; Z.last = m; Z.step++; Z.hint = 0;
      board.clearMarks();
      if (alt) { Z.altNote = `${C.san(s, m)} works just as well as ${Z.p.solution[Z.step - 1]}.`; return finish(); }
      if (Z.step >= Z.p.solution.length || (wantMate && isMate)) return finish();
      coach('good', 'Good move', 'Keep going.');
      await sleep(550);
      const reply = C.find(Z.s, Z.p.solution[Z.step]);
      const n = C.play(Z.s, reply);
      board.set(n, { last: reply, sound: true });
      Z.s = n; Z.last = reply; Z.step++;
      if (Z.step >= Z.p.solution.length) return finish();
      coach('neutral', 'Your move', `${Z.me === 'w' ? 'Black' : 'White'} played ${Z.p.solution[Z.step - 1]}. Find the follow-up.`);
      Z.busy = false;
    }

    function finish() {
      Z.done = true; Z.busy = false;
      clearInterval(tick);
      const ms = performance.now() - Z.t0, clean = !Z.misses && !Z.usedHint;
      $('.pz-time').textContent = fmt(ms);
      const done = solved(); done[Z.p.id] = { t: Math.round(ms / 1000), clean }; save(KEY, done);
      if (clean) { ST.run++; ST.best = Math.max(ST.best, ST.run); save(STREAK, ST); showStreak(true); }
      if (window.SFX) setTimeout(() => SFX.correct(), 120);
      const how = clean ? `Solved in ${fmt(ms)}, first try${ST.run >= 2 ? `. Streak: ${ST.run}` : ''}` : `Solved in ${fmt(ms)}`;
      let text;
      if (Z.p.fen) {
        const line = Z.p.solution.map((x, i) => i % 2 ? x : `<b>${esc(x)}</b>`).join(' ');
        text = (Z.p.motifs.length ? Z.p.motifs.join(' ') + ' ' : '') + `The full line: ${line}.` +
          ` <a href="https://lichess.org/training/${encodeURIComponent(Z.p.lichess)}" target="_blank" rel="noopener">See it on Lichess</a>.`;
      } else text = (Z.altNote ? esc(Z.altNote) + ' ' : '') + esc(Z.p.explain);
      coach('good', how, text);
      Z.altNote = null;
      $('.pz-done').hidden = false;
      stats();
    }

    function hint() {
      if (!Z || Z.done || Z.busy) return;
      const m = C.find(Z.s, Z.p.solution[Z.step]);
      Z.hint = Math.min(2, Z.hint + 1);
      if (!Z.usedHint) { Z.usedHint = true; breakStreak(); }
      board.extra = {}; board.arrow(null);
      if (Z.hint === 1) { board.mark({ hint: m.from }); coach('hint', 'Hint', `Move your ${PN[Z.s.b[m.from].t]}.`); }
      else { board.mark({ hint: m.from }); board.arrow(m); coach('hint', `Play ${Z.p.solution[Z.step]}`, 'Follow the arrow, then see why it works.'); }
    }

    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'hint') hint();
      if (a === 'retry' && Z) { if (!Z.done) breakStreak(); show(Z.p); }
      if (a === 'next') next();
      if (a === 'random') random();
    });
    document.addEventListener('keydown', e => {
      if (e.target.closest('input,select,textarea')) return;
      if (e.key === 'h' || e.key === 'H') hint();
      if ((e.key === 'n' || e.key === 'N') && Z && Z.done) next();
    });
    const q = new URLSearchParams(location.search);
    const direct = q.get('p') && await byId(q.get('p'), q.get('b'), q.get('c'));
    if (direct) show(direct); else next();
  });
})();
