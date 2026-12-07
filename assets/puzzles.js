/* TheoryBookChess opening puzzles. Needs engine.js, openings.js, puzzles-data.js and app.js. */
(function () {
  const C = window.Chess, P = window.PUZZLES, OPS = window.OPENINGS;
  const PN = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
  const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
  const KEY = 'tbc-puzzles';
  const solved = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const markSolved = id => { try { const s = solved(); s[id] = 1; localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const num = (ply, san) => Math.floor(ply / 2) + 1 + (ply % 2 ? '…' : '.') + san;
  const esc = t => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  document.addEventListener('DOMContentLoaded', () => {
    const root = document.querySelector('[data-puzzles]');
    if (!root) return;
    const $ = s => root.querySelector(s);
    let Z = null; // current puzzle state

    const board = new window.TempoBoard($('#board'), {
      interactive: true, orient: 'w',
      canPick: p => Z && !Z.busy && !Z.done && p.c === Z.me && Z.s.turn === Z.me,
      onMove: (f, t) => tryMove(f, t)
    });

    function coach(tone, title, text) {
      const box = $('.coach');
      box.dataset.tone = tone;
      box.innerHTML = `<p class="c-title">${title}</p>` + (text ? `<p class="c-text">${text}</p>` : '');
    }

    function renderList() {
      const done = solved();
      $('.pz-list').innerHTML = LEVELS.map(lv => {
        const items = P.filter(p => p.level === lv);
        if (!items.length) return '';
        return `<div class="pz-group"><h3>${lv}</h3><div class="pz-items">${items.map(p =>
          `<button type="button" class="pz-item${Z && Z.p.id === p.id ? ' on' : ''}${done[p.id] ? ' solved' : ''}" data-pz="${p.id}" aria-pressed="${Z && Z.p.id === p.id}">${esc(p.name)}</button>`).join('')}</div></div>`;
      }).join('');
      const n = Object.keys(done).filter(id => P.some(p => p.id === id)).length;
      $('.pz-count').textContent = `${n} of ${P.length} solved`;
    }

    function load(id) {
      const p = P.find(x => x.id === id) || P[0];
      let s = C.start(), last = null;
      for (const san of p.setup) { last = C.find(s, san); s = C.play(s, last); }
      Z = { p, s, me: s.turn, step: 0, busy: false, done: false, misses: 0, hint: 0, last };
      if (board.orient !== Z.me) board.flip();
      board.clearMarks();
      board.set(s, { last, instant: true });
      const op = p.opening && OPS.find(o => o.slug === p.opening);
      $('.pz-title').textContent = p.name;
      $('.pz-sub').innerHTML = `<span class="lvl">${p.level}</span><span>${Z.me === 'w' ? 'White' : 'Black'} to play</span>${op ? `<a href="openings/${op.slug}.html">${esc(op.name)}</a>` : ''}`;
      coach('neutral', p.goal, `The game went ${p.setup.map((x, i) => (i % 2 ? '' : (i / 2 + 1) + '.') + x).join(' ')}.`);
      $('.pz-done').hidden = true;
      history.replaceState(null, '', '?p=' + p.id);
      renderList();
    }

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
      board.set(C.play(Z.s, reply), { last: reply, sound: true });
      Z.s = C.play(Z.s, reply); Z.last = reply; Z.step++;
      if (Z.step >= Z.p.solution.length) return finish();
      coach('neutral', 'Your move', `${Z.me === 'w' ? 'Black' : 'White'} played ${Z.p.solution[Z.step - 1]}. Find the follow-up.`);
      Z.busy = false;
    }

    function finish() {
      Z.done = true; Z.busy = false;
      markSolved(Z.p.id);
      if (window.SFX) setTimeout(() => SFX.correct(), 120);
      coach('good', Z.misses ? 'Solved' : 'Solved on the first try', (Z.altNote ? esc(Z.altNote) + ' ' : '') + esc(Z.p.explain));
      Z.altNote = null;
      $('.pz-done').hidden = false;
      renderList();
    }

    function hint() {
      if (!Z || Z.done || Z.busy) return;
      const m = C.find(Z.s, Z.p.solution[Z.step]);
      Z.hint = Math.min(2, Z.hint + 1);
      board.extra = {}; board.arrow(null);
      if (Z.hint === 1) { board.mark({ hint: m.from }); coach('hint', 'Hint', `Move your ${PN[Z.s.b[m.from].t]}.`); }
      else { board.mark({ hint: m.from }); board.arrow(m); coach('hint', `Play ${Z.p.solution[Z.step]}`, 'Follow the arrow, then see why it works.'); }
    }

    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.pz) load(b.dataset.pz);
      if (b.dataset.act === 'hint') hint();
      if (b.dataset.act === 'retry') load(Z.p.id);
      if (b.dataset.act === 'next') {
        const done = solved(), i = P.findIndex(p => p.id === Z.p.id);
        const next = P.slice(i + 1).concat(P.slice(0, i + 1)).find(p => !done[p.id]) || P[(i + 1) % P.length];
        load(next.id);
      }
    });
    document.addEventListener('keydown', e => { if ((e.key === 'h' || e.key === 'H') && !e.target.closest('input,select,textarea')) hint(); });
    const q = new URLSearchParams(location.search).get('p');
    load(q && P.some(p => p.id === q) ? q : (P.find(p => !solved()[p.id]) || P[0]).id);
  });
})();
