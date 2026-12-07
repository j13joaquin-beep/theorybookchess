/* TheoryBookChess opening puzzles. Needs engine.js, openings.js, puzzles-data.js and app.js. */
(function () {
  const C = window.Chess, P = window.PUZZLES, OPS = window.OPENINGS;
  const PN = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
  const MIN = 400, MAX = 2400, STEP = 50;
  const KEY = 'tbc-puzzles', RANGE = 'tbc-pz-range';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const solved = () => load(KEY, {});
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = t => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const fmt = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  document.addEventListener('DOMContentLoaded', () => {
    const root = document.querySelector('[data-puzzles]');
    if (!root) return;
    const $ = s => root.querySelector(s);
    let Z = null, tick = null;

    const board = new window.TempoBoard($('#board'), {
      interactive: true, orient: 'w',
      canPick: p => Z && !Z.busy && !Z.done && p.c === Z.me && Z.s.turn === Z.me,
      onMove: (f, t) => tryMove(f, t)
    });

    /* ---------- rating range slider ---------- */
    const lo = $('#pz-lo'), hi = $('#pz-hi'), fill = $('.range-fill');
    const r0 = load(RANGE, [600, 1600]);
    [lo, hi].forEach(x => { x.min = MIN; x.max = MAX; x.step = STEP; });
    lo.value = r0[0]; hi.value = r0[1];
    function inRange() { return P.filter(p => p.rating >= +lo.value && p.rating <= +hi.value); }
    function syncRange(e) {
      if (+lo.value > +hi.value - STEP) { if (e && e.target === lo) lo.value = +hi.value - STEP; else hi.value = +lo.value + STEP; }
      const a = (lo.value - MIN) / (MAX - MIN) * 100, b = (hi.value - MIN) / (MAX - MIN) * 100;
      fill.style.left = a + '%'; fill.style.width = (b - a) + '%';
      const n = inRange().length;
      $('.range-out').textContent = `${lo.value} to ${hi.value}`;
      $('.range-count').textContent = `${n} puzzle${n === 1 ? '' : 's'} in this range`;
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
      const done = solved(), n = Object.keys(done).filter(id => P.some(p => p.id === id)).length;
      $('.pz-count').textContent = `${n} of ${P.length} solved`;
    }

    /* ---------- timer ---------- */
    function startTimer() {
      clearInterval(tick);
      const t0 = performance.now();
      Z.t0 = t0;
      const el = $('.pz-time');
      el.textContent = '0:00';
      tick = setInterval(() => { if (Z && !Z.done) el.textContent = fmt(performance.now() - Z.t0); }, 250);
    }

    /* ---------- loading a puzzle ---------- */
    function show(p) {
      let s = C.start(), last = null;
      for (const san of p.setup) { last = C.find(s, san); s = C.play(s, last); }
      Z = { p, s, me: s.turn, step: 0, busy: false, done: false, misses: 0, hint: 0, last, usedHint: false };
      if (board.orient !== Z.me) board.flip();
      board.clearMarks();
      board.set(s, { last, instant: true });
      const op = p.opening && OPS.find(o => o.slug === p.opening);
      $('.pz-rating').textContent = p.rating;
      $('.pz-title').textContent = Z.me === 'w' ? 'White to play' : 'Black to play';
      $('.pz-from').innerHTML = op ? `From the <a href="openings/${op.slug}.html">${esc(op.name)}</a>` : `From the ${esc(p.name)}`;
      coach('neutral', esc(p.goal), `The game went ${p.setup.map((x, i) => (i % 2 ? '' : (i / 2 + 1) + '.') + x).join(' ')}.`);
      $('.pz-done').hidden = true;
      history.replaceState(null, '', '?p=' + p.id);
      startTimer();
      stats();
    }
    function pick(list) {
      const done = solved();
      const pool = list.filter(p => !Z || p.id !== Z.p.id);
      const fresh = pool.filter(p => !done[p.id]);
      const from = fresh.length ? fresh : pool.length ? pool : list;
      return from[Math.random() * from.length | 0];
    }
    function next() {
      const list = inRange();
      if (!list.length) { coach('hint', 'No puzzles in this range', 'Widen the rating range to find more.'); return; }
      show(pick(list));
    }
    function random() { show(pick(P)); }

    /* ---------- solving ---------- */
    async function tryMove(from, to) {
      if (!Z || Z.busy || Z.done) return;
      const s = Z.s, legal = C.moves(s).filter(m => m.from === from && m.to === to);
      if (!legal.length) return;
      const m = legal.find(x => !x.promo || x.promo === 'q') || legal[0];
      const want = C.find(s, Z.p.solution[Z.step]);
      const after = C.play(s, m);
      const isMate = !C.moves(after).length && C.inCheck(after);
      const wantMate = Z.p.solution[Z.step].endsWith('#');
      const alts = ((Z.p.accept || {})[Z.step] || []).map(x => C.find(s, x)).filter(Boolean);
      const alt = alts.some(a => a.from === m.from && a.to === m.to);
      const ok = alt || (want && want.from === m.from && want.to === m.to) || (wantMate && isMate && Z.step === Z.p.solution.length - 1);
      Z.busy = true;
      board.set(after, { last: m, sound: true });
      if (!ok) {
        Z.misses++;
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
      if (Z.step >= Z.p.solution.length) return finish();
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
      const ms = performance.now() - Z.t0;
      $('.pz-time').textContent = fmt(ms);
      const done = solved(); done[Z.p.id] = { t: Math.round(ms / 1000), clean: !Z.misses && !Z.usedHint }; save(KEY, done);
      if (window.SFX) setTimeout(() => SFX.correct(), 120);
      const how = Z.misses || Z.usedHint ? `Solved in ${fmt(ms)}` : `Solved in ${fmt(ms)}, first try`;
      coach('good', how, (Z.altNote ? esc(Z.altNote) + ' ' : '') + esc(Z.p.explain));
      Z.altNote = null;
      $('.pz-done').hidden = false;
      stats();
    }

    function hint() {
      if (!Z || Z.done || Z.busy) return;
      const m = C.find(Z.s, Z.p.solution[Z.step]);
      Z.hint = Math.min(2, Z.hint + 1); Z.usedHint = true;
      board.extra = {}; board.arrow(null);
      if (Z.hint === 1) { board.mark({ hint: m.from }); coach('hint', 'Hint', `Move your ${PN[Z.s.b[m.from].t]}.`); }
      else { board.mark({ hint: m.from }); board.arrow(m); coach('hint', `Play ${Z.p.solution[Z.step]}`, 'Follow the arrow, then see why it works.'); }
    }

    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'hint') hint();
      if (a === 'retry') show(Z.p);
      if (a === 'next') next();
      if (a === 'random') random();
    });
    document.addEventListener('keydown', e => {
      if (e.target.closest('input,select,textarea')) return;
      if (e.key === 'h' || e.key === 'H') hint();
      if ((e.key === 'n' || e.key === 'N') && Z && Z.done) next();
    });
    const q = new URLSearchParams(location.search).get('p');
    const direct = q && P.find(p => p.id === q);
    if (direct) show(direct); else next();
  });
})();
