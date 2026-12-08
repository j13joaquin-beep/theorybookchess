/* Tempo: board, themes, trainer and home hero. Needs engine.js and openings.js. */
(function () {
  const C = window.Chess;
  const SOLID = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const HOLLOW = { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' };
  const VS = '︎';
  const GEO = {
    p: '<circle cx="50" cy="35" r="13"/><path d="M33 84 L40 54 H60 L67 84Z"/>',
    r: '<path d="M27 84V72h6V42h-6V20h11v9h6v-9h12v9h6v-9h11v22h-6v30h6v12Z"/>',
    n: '<path d="M30 84V72c0-12 8-18 15-23l-13 2c-5-4-3-13 3-19l10-14 6 8c13 2 22 14 22 30v28Z"/><circle class="eye" cx="54" cy="33" r="3.5"/>',
    b: '<path d="M50 13 L69 68 H31Z"/><path class="cut" d="M54 30 L46 46"/><rect x="29" y="72" width="42" height="12"/>',
    q: '<path d="M24 28 L36 64 L42 26 L50 64 L58 26 L64 64 L76 28 L70 72 H30Z"/><rect x="28" y="74" width="44" height="10"/>',
    k: '<path d="M45 10h10v9h9v9h-9v11H45V28h-9v-9h9Z"/><path d="M30 84 L37 44 H63 L70 84Z"/>'
  };
  const PIECE_NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
  const THEMES = [
    ['midnight', 'Midnight'], ['walnut', 'Walnut'], ['tournament', 'Garden'],
    ['ink', 'Ink'], ['cobalt', 'Bauhaus'], ['blossom', 'Blossom'],
    ['tide', 'Tide'], ['aurora', 'Aurora'], ['frost', 'Frost'], ['lantern', 'Lantern'], ['rain', 'Rain'], ['thunder', 'Thunder'], ['metal', 'Metal']
  ];
  const SETS = [['geo', 'Geometric'], ['classic', 'Classic'], ['line', 'Line'], ['metal', 'Metal']];
  const COLLAR = y => `<path d="M35 ${y}h30a3 3 0 0 0 0-6H35a3 3 0 0 0 0 6Z"/>`;
  const BASE = '<path d="M22 87a4 4 0 0 1-4-4v-1a5 5 0 0 1 5-5h54a5 5 0 0 1 5 5v1a4 4 0 0 1-4 4Z"/>';
  const STAUNTON = {
    p: BASE + '<path d="M40 50c0 10-4 18-10 27h40c-6-9-10-17-10-27Z"/>' + COLLAR(50) + '<circle cx="50" cy="31" r="12"/>',
    r: BASE + '<path d="M33 77l3-36h28l3 36Z"/><path d="M31 44h38v-6H31Z"/><path d="M30 38V19h9v7h6v-7h10v7h6v-7h9v19Z"/>',
    n: BASE + '<path d="M28 77c0-14 5-23 15-29l-6 1c-5 1-9 4-11 2-3-3-1-8 3-12 6-6 11-12 14-22l4 7c16 1 28 14 27 34-1 8-2 13-2 19Z"/><circle class="eye" cx="52" cy="31" r="3"/>',
    b: BASE + '<path d="M41 50c0 10-4 18-10 27h38c-6-9-10-17-10-27Z"/>' + COLLAR(50) + '<path d="M50 18c-10 8-15 17-13 26h26c2-9-3-18-13-26Z"/><circle cx="50" cy="13" r="4.5"/><path class="cut" d="M54 26l-7 9"/>',
    q: BASE + '<path d="M39 57c0 8-3 13-8 20h38c-5-7-8-12-8-20Z"/>' + COLLAR(57) + '<path d="M28 28l9 23h26l9-23-10 12-2-18-6 14-4-20-4 20-6-14-2 18Z"/><circle cx="28" cy="27" r="3.5"/><circle cx="40" cy="21" r="3.5"/><circle cx="50" cy="15" r="3.5"/><circle cx="60" cy="21" r="3.5"/><circle cx="72" cy="27" r="3.5"/>',
    k: BASE + '<path d="M39 56c0 8-3 14-8 21h38c-5-7-8-13-8-21Z"/>' + COLLAR(56) + '<path d="M36 50c-6-10-2-24 14-24s20 14 14 24Z"/><path d="M47 5h6v6h6v6h-6v8h-6v-8h-6v-6h6Z"/>'
  };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- preferences ---------- */
  const prefs = {
    get theme() { let t = Q.get('theme') || stored('tempo-theme'); if (t === 'paper') t = 'blossom'; return THEMES.some(x => x[0] === t) ? t : 'midnight'; },
    get set() { const t = Q.get('pieces') || stored('tempo-pieces'); return SETS.some(x => x[0] === t) ? t : 'geo'; },
    save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} Q.delete(k === 'tempo-theme' ? 'theme' : 'pieces'); applyPrefs(); }
  };
  // A ?theme= or ?pieces= link previews that look for this page only; only the Theme picker saves a choice.
  const Q = new URLSearchParams(location.search);
  const stored = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const boards = [];
  function applyPrefs() {
    if (!applyPrefs.fx || applyPrefs.fx !== prefs.theme) { document.documentElement.dataset.theme = prefs.theme; applyPrefs.fx = prefs.theme; if (window.FX) window.FX.start(prefs.theme); }
    boards.forEach(b => { b.el.dataset.theme = prefs.theme; if (b.pieceSet !== prefs.set) { b.pieceSet = prefs.set; b.redrawPieces(); } });
    document.querySelectorAll('[data-pick-theme]').forEach(x => x.setAttribute('aria-pressed', x.dataset.pickTheme === prefs.theme));
    document.querySelectorAll('[data-pick-set]').forEach(x => x.setAttribute('aria-pressed', x.dataset.pickSet === prefs.set));
  }

  /* Polished silver and gunmetal for the Metal pieces, defined once for every board on the page. */
  function metalDefs() {
    if (document.getElementById('tbc-metal-defs')) return;
    document.body.insertAdjacentHTML('afterbegin', `<svg id="tbc-metal-defs" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
      <linearGradient id="tbc-silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".22" stop-color="#E4E8EC"/><stop offset=".48" stop-color="#A6AEB7"/><stop offset=".6" stop-color="#F4F6F8"/><stop offset=".78" stop-color="#BCC3CA"/><stop offset="1" stop-color="#7F8790"/></linearGradient>
      <linearGradient id="tbc-gunmetal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7A838C"/><stop offset=".22" stop-color="#434A52"/><stop offset=".5" stop-color="#1E2227"/><stop offset=".62" stop-color="#555D66"/><stop offset=".8" stop-color="#2A2F35"/><stop offset="1" stop-color="#111316"/></linearGradient>
    </defs></svg>`);
  }
  function pieceHTML(p, set) {
    if (set === 'metal') metalDefs();
    if (set === 'geo') return `<svg viewBox="0 0 100 100" aria-hidden="true">${GEO[p.t]}</svg>`;
    if (set === 'line' || set === 'metal') return `<svg viewBox="0 0 100 100" aria-hidden="true">${STAUNTON[p.t]}</svg>`;
    return p.c === 'w'
      ? `<span class="g fill">${SOLID[p.t]}${VS}</span><span class="g">${HOLLOW[p.t]}${VS}</span>`
      : `<span class="g">${SOLID[p.t]}${VS}</span>`;
  }

  /* ---------- board ---------- */
  class Board {
    constructor(el, opts = {}) {
      this.el = el; this.opts = opts; this.orient = opts.orient || 'w';
      this.pieceSet = prefs.set; this.state = null; this.sel = -1; this.cursor = 52;
      el.classList.add('board'); el.dataset.theme = prefs.theme;
      el.innerHTML = '<div class="squares"></div><div class="pieces"></div><svg class="arrows" viewBox="0 0 8 8" aria-hidden="true"><defs><marker id="ah' + boards.length + '" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="2.6" markerHeight="2.6" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs><g></g></svg>';
      this.sqLayer = el.firstChild; this.pcLayer = el.children[1]; this.arrowG = el.querySelector('svg g');
      this.marker = 'ah' + boards.length;
      for (let i = 0; i < 64; i++) {
        const d = document.createElement('div');
        d.className = 'sq'; this.sqLayer.appendChild(d);
      }
      this.layoutSquares();
      boards.push(this);
      if (opts.interactive) this.bindInput();
    }
    xy(i) { const r = i >> 3, c = i & 7; return this.orient === 'w' ? [c, r] : [7 - c, 7 - r]; }
    layoutSquares() {
      [...this.sqLayer.children].forEach((d, i) => {
        const [x, y] = this.xy(i);
        d.style.gridColumn = x + 1; d.style.gridRow = y + 1;
        d.className = 'sq ' + (((i >> 3) + (i & 7)) % 2 ? 'dk' : 'lt');
        d.dataset.sq = C.name(i);
        let html = '';
        if (x === 0) html += `<b class="rk">${C.name(i)[1]}</b>`;
        if (y === 7) html += `<b class="fl">${C.name(i)[0]}</b>`;
        d.innerHTML = html;
      });
    }
    flip() { this.orient = this.orient === 'w' ? 'b' : 'w'; this.layoutSquares(); if (this.state) { this.set(this.state, { last: this.last, instant: true }); this.mark(); } }
    set(state, { last = null, instant = false, sound = false } = {}) {
      const prev = this.state;
      if (sound && last && prev && window.SFX) {
        const after = state;
        if (last.castle) SFX.castle(); else if (prev.b[last.to] || last.epc) SFX.capture(); else SFX.move();
        if (window.Chess.inCheck(after)) SFX.check();
      }
      this.state = state; this.last = last;
      const seen = new Set();
      if (instant || reduced) this.pcLayer.classList.add('instant');
      state.b.forEach((p, i) => {
        if (!p) return;
        seen.add(p.id);
        let el = this.pcLayer.querySelector(`[data-id="${p.id}"]`);
        if (!el) {
          el = document.createElement('div');
          el.dataset.id = p.id;
          this.pcLayer.appendChild(el);
        }
        if (el.dataset.t !== p.t || el.dataset.set !== this.pieceSet) {
          el.dataset.t = p.t; el.dataset.set = this.pieceSet; el.innerHTML = pieceHTML(p, this.pieceSet);
        }
        el.className = 'pc ' + p.c + ' set-' + this.pieceSet;
        const [x, y] = this.xy(i);
        el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
        el.setAttribute('aria-hidden', 'true');
      });
      [...this.pcLayer.children].forEach(el => { if (!seen.has(el.dataset.id)) el.remove(); });
      if (instant || reduced) requestAnimationFrame(() => requestAnimationFrame(() => this.pcLayer.classList.remove('instant')));
      this.el.setAttribute('aria-label', this.describe());
      this.mark();
    }
    redrawPieces() { this.pcLayer.innerHTML = ''; if (this.state) this.set(this.state, { last: this.last, instant: true }); }
    describe() {
      if (!this.state) return 'Chess board';
      const list = c => this.state.b.map((p, i) => p && p.c === c ? PIECE_NAMES[p.t] + ' ' + C.name(i) : null).filter(Boolean).join(', ');
      return 'Chess board. White: ' + list('w') + '. Black: ' + list('b') + '.';
    }
    mark(extra = {}) {
      this.extra = Object.assign(this.extra || {}, extra);
      const { hint = -1, wrong = -1 } = this.extra;
      const legal = this.sel >= 0 ? C.moves(this.state).filter(m => m.from === this.sel).map(m => m.to) : [];
      [...this.sqLayer.children].forEach((d, i) => {
        d.classList.toggle('last', !!this.last && (this.last.from === i || this.last.to === i));
        d.classList.toggle('sel', this.sel === i);
        d.classList.toggle('hint', hint === i);
        d.classList.toggle('wrong', wrong === i);
        d.classList.toggle('dot', legal.includes(i) && !this.state.b[i]);
        d.classList.toggle('ring', legal.includes(i) && !!this.state.b[i]);
        d.classList.toggle('cursor', this.el.classList.contains('kbd') && this.cursor === i);
      });
    }
    clearMarks() { this.extra = {}; this.sel = -1; this.arrow(null); this.mark(); }
    arrow(m) {
      this.arrowG.innerHTML = '';
      if (!m) return;
      const [x1, y1] = this.xy(m.from), [x2, y2] = this.xy(m.to);
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), k = (len - 0.32) / len;
      this.arrowG.innerHTML = `<line x1="${x1 + .5}" y1="${y1 + .5}" x2="${x1 + .5 + dx * k}" y2="${y1 + .5 + dy * k}" marker-end="url(#${this.marker})"/>`;
    }
    sqAt(ev) {
      const r = this.el.getBoundingClientRect();
      const x = Math.floor((ev.clientX - r.left) / r.width * 8), y = Math.floor((ev.clientY - r.top) / r.height * 8);
      if (x < 0 || x > 7 || y < 0 || y > 7) return -1;
      return this.orient === 'w' ? y * 8 + x : (7 - y) * 8 + (7 - x);
    }
    canMove(i) { const p = this.state && this.state.b[i]; return p && this.opts.canPick && this.opts.canPick(p); }
    click(i) {
      if (i < 0) return;
      if (this.sel >= 0 && this.sel !== i) {
        const from = this.sel;
        if (C.moves(this.state).some(m => m.from === from && m.to === i)) { this.sel = -1; this.mark(); this.opts.onMove(from, i); return; }
      }
      if (this.canMove(i)) this.sel = this.sel === i ? -1 : i; else this.sel = -1;
      this.mark();
    }
    bindInput() {
      const el = this.el;
      el.tabIndex = 0;
      let drag = null;
      el.addEventListener('pointerdown', ev => {
        if (ev.button !== 0) return;
        el.classList.remove('kbd');
        const i = this.sqAt(ev);
        if (this.sel >= 0 && this.sel !== i && C.moves(this.state).some(m => m.from === this.sel && m.to === i)) { this.click(i); return; }
        if (!this.canMove(i)) { this.sel = -1; this.mark(); return; }
        const pe = this.pcLayer.querySelector(`[data-id="${this.state.b[i].id}"]`);
        const wasSel = this.sel === i;
        this.sel = i; this.mark();
        const r = el.getBoundingClientRect();
        drag = { i, pe, r, wasSel, moved: false, sx: ev.clientX, sy: ev.clientY };
        el.setPointerCapture(ev.pointerId);
        ev.preventDefault();
      });
      el.addEventListener('pointermove', ev => {
        if (!drag) return;
        if (!drag.moved && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 4) return;
        drag.moved = true;
        const s = drag.r.width / 8;
        drag.pe.classList.add('dragging');
        drag.pe.style.transform = `translate(${ev.clientX - drag.r.left - s / 2}px, ${ev.clientY - drag.r.top - s / 2}px)`;
      });
      el.addEventListener('pointerup', ev => {
        if (!drag) return;
        const d = drag; drag = null;
        d.pe.classList.remove('dragging');
        const to = this.sqAt(ev);
        if (d.moved) {
          const ok = to >= 0 && to !== d.i && C.moves(this.state).some(m => m.from === d.i && m.to === to);
          if (ok) { d.pe.classList.add('dropped'); this.sel = -1; this.mark(); this.opts.onMove(d.i, to); requestAnimationFrame(() => d.pe.classList.remove('dropped')); return; }
          const [x, y] = this.xy(d.i);
          d.pe.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
          if (to >= 0 && to !== d.i && this.opts.onIllegal) this.opts.onIllegal();
        } else if (d.wasSel) { this.sel = -1; this.mark(); }
      });
      el.addEventListener('pointercancel', () => { if (drag) { this.set(this.state, { last: this.last, instant: true }); drag = null; } });
      el.addEventListener('keydown', ev => {
        const k = ev.key;
        const dirs = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
        if (dirs[k]) {
          el.classList.add('kbd');
          let [x, y] = this.xy(this.cursor);
          x = Math.min(7, Math.max(0, x + dirs[k][0])); y = Math.min(7, Math.max(0, y + dirs[k][1]));
          this.cursor = this.orient === 'w' ? y * 8 + x : (7 - y) * 8 + (7 - x);
          this.mark(); ev.preventDefault();
          if (this.opts.onCursor) this.opts.onCursor(this.cursor);
        } else if (k === 'Enter' || k === ' ') { el.classList.add('kbd'); this.click(this.cursor); ev.preventDefault(); }
        else if (k === 'Escape') { this.sel = -1; this.mark(); }
      });
      el.addEventListener('focus', () => { if (!el.matches(':focus-visible')) return; el.classList.add('kbd'); this.mark(); });
      el.addEventListener('blur', () => { el.classList.remove('kbd'); this.mark(); });
    }
  }
  window.TempoBoard = Board;

  function playLine(moves, upto) {
    let s = C.start(), last = null;
    for (let i = 0; i < upto; i++) { const m = C.find(s, moves[i][0]); last = m; s = C.play(s, m); }
    return { s, last };
  }
  const moveNo = (ply, san) => Math.floor(ply / 2) + 1 + (ply % 2 ? '…' : '.') + san;
  const sideName = c => c === 'w' ? 'White' : 'Black';

  /* ---------- settings controls ---------- */
  function buildSettings(root) {
    if (!root) return;
    root.innerHTML = `
      <div class="set-row"><span class="set-label" id="lbl-board">Theme</span><div class="swatches" role="group" aria-labelledby="lbl-board">${THEMES.map(([k, n]) => `<button type="button" class="theme-opt" data-pick-theme="${k}"><span class="swatch sw-${k}" aria-hidden="true"></span>${n}</button>`).join('')}</div></div>
      <div class="set-row"><span class="set-label" id="lbl-pieces">Pieces</span><div class="piece-opts" role="group" aria-labelledby="lbl-pieces">${SETS.map(([k, n]) => `<button type="button" class="piece-opt" data-pick-set="${k}"><span class="pc w set-${k}" aria-hidden="true">${pieceHTML({ t: 'n', c: 'w' }, k)}</span>${n}</button>`).join('')}</div></div>`;
    root.addEventListener('click', e => {
      const t = e.target.closest('[data-pick-theme]'), s = e.target.closest('[data-pick-set]');
      if (t) prefs.save('tempo-theme', t.dataset.pickTheme);
      if (s) prefs.save('tempo-pieces', s.dataset.pickSet);
    });
  }

  /* ---------- trainer ---------- */
  function Trainer(root, op) {
    const $ = s => root.querySelector(s);
    const user = op.side;
    let line = 0, ply = 0, hist = [], lasts = [], mistakes = 0, hintLevel = 0, busy = false, mode = 'learn', timer = null, done = false;
    const board = new Board($('#board'), {
      interactive: true, orient: user,
      canPick: p => !busy && !done && p.c === user && cur().turn === user,
      onMove: (f, t) => tryMove(f, t),
      onIllegal: () => coach('bad', 'That piece can’t go there', 'Pick a highlighted square. Dots show where the selected piece can move.')
    });
    const moves = () => op.lines[line].moves;
    const cur = () => hist[hist.length - 1];
    const isUser = p => (p % 2 === 0) === (user === 'w');

    function coach(tone, title, text, kicker) {
      const box = $('.coach');
      box.dataset.tone = tone;
      box.innerHTML = (kicker ? `<p class="kicker">${kicker}</p>` : '') + `<p class="c-title">${title}</p>` + (text ? `<p class="c-text">${text}</p>` : '');
    }

    function renderList() {
      const ol = $('.line-list');
      const ms = moves();
      ol.innerHTML = ms.slice(0, ply).map((m, i) => {
        const latest = i >= ply - 2;
        return `<li class="${isUser(i) ? 'mine' : 'theirs'}${latest ? ' latest' : ''}"><span class="mv">${moveNo(i, m[0])}</span>${mode === 'learn' || done ? `<span class="why">${m[1]}</span>` : ''}</li>`;
      }).reverse().join('') || `<li class="empty">Moves you play appear here, with the reason behind each one.</li>`;
      $('.progress-fill').style.width = (ply / ms.length * 100) + '%';
      $('.progress-text').textContent = `Move ${Math.min(ply + 1, ms.length)} of ${ms.length}`;
      $('[data-act=back]').disabled = ply === 0 || busy;
      $('[data-act=hint]').disabled = done || busy;
    }

    function reset(newLine = line) {
      clearTimeout(timer);
      line = newLine; ply = 0; hist = [C.start()]; lasts = [null]; mistakes = 0; hintLevel = 0; done = false; busy = false;
      root.querySelectorAll('[data-line]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.line === line));
      $('.after').hidden = true;
      board.clearMarks();
      board.set(cur(), { instant: true });
      if (isUser(0)) coach('neutral', 'Your move', mode === 'learn' ? 'Play the first move of the ' + op.lines[line].name + '. Stuck? Press Hint.' : 'Test mode: no hints shown unless you ask.', `You play ${sideName(user)}`);
      else coach('neutral', 'White moves first', mode === 'learn' ? 'Watch White’s move, then answer it.' : 'Test mode: no hints shown unless you ask.', 'You play Black');
      renderList();
      advance();
    }

    function push(m) { hist.push(C.play(cur(), m)); lasts.push(m); ply++; }

    function advance() {
      if (ply >= moves().length) return finish();
      if (isUser(ply)) { busy = false; renderList(); return; }
      busy = true; renderList();
      timer = setTimeout(() => {
        const [san, why] = moves()[ply];
        const m = C.find(cur(), san);
        push(m);
        board.clearMarks();
        board.set(cur(), { last: m, sound: true });
        busy = false;
        if (ply >= moves().length) return finish();
        coach('neutral', 'Your move', mode === 'learn' ? why : '', `${sideName(user === 'w' ? 'b' : 'w')} played ${moveNo(ply - 1, san)}`);
        renderList();
      }, ply === 0 ? 700 : 900);
    }

    function tryMove(from, to) {
      if (busy || done) return;
      const s = cur();
      const legal = C.moves(s).filter(m => m.from === from && m.to === to);
      if (!legal.length) return;
      const m = legal.find(x => !x.promo || x.promo === 'q') || legal[0];
      const [want, why, hint, bad] = moves()[ply];
      const expected = C.find(s, want);
      const san = C.san(s, m);
      if (expected.from === m.from && expected.to === m.to) {
        push(expected); hintLevel = 0;
        board.clearMarks();
        board.set(cur(), { last: expected, sound: true });
        coach('good', 'Correct: ' + moveNo(ply - 1, want), why);
        renderList();
        advance();
        return;
      }
      mistakes++;
      busy = true;
      const after = C.play(s, m);
      board.set(after, { last: m, sound: true });
      if (window.SFX) setTimeout(() => SFX.wrong(), 160);
      board.mark({ wrong: m.to });
      const note = bad && (bad[san] || bad[san.replace(/[+#]/, '')]);
      hintLevel = Math.max(hintLevel, 1);
      coach('bad', 'Not this line: ' + san, (note || 'That move is legal, but it isn’t the plan here.') + (hint ? ` <em>Hint: ${hint}</em>` : ''));
      timer = setTimeout(() => {
        board.set(s, { last: lasts[lasts.length - 1] });
        board.clearMarks();
        busy = false; renderList();
      }, 1100);
      renderList();
    }

    function giveHint() {
      if (done || busy || !isUser(ply)) return;
      const [want, , hint] = moves()[ply];
      const m = C.find(cur(), want);
      hintLevel = Math.min(hintLevel + 1, 3);
      board.extra = {}; board.arrow(null);
      if (hintLevel === 1) coach('hint', 'Hint', hint || 'Think about the center and developing pieces.');
      if (hintLevel === 2) { board.mark({ hint: m.from }); coach('hint', 'Move this piece', (hint ? hint + ' ' : '') + `The highlighted ${PIECE_NAMES[cur().b[m.from].t]} is the one to move.`); }
      if (hintLevel === 3) { board.mark({ hint: m.from }); board.arrow(m); coach('hint', 'Play ' + moveNo(ply, want), 'Follow the arrow. Next time, try it without the hint.'); }
    }

    function back() {
      if (ply === 0 || busy) return;
      clearTimeout(timer);
      do { hist.pop(); lasts.pop(); ply--; } while (ply > 0 && !isUser(ply));
      done = false; hintLevel = 0; $('.after').hidden = true;
      board.clearMarks();
      board.set(cur(), { last: lasts[lasts.length - 1] });
      if (isUser(ply)) coach('neutral', 'Your move', 'Took that back. Try the move again.');
      renderList();
      if (!isUser(ply)) advance();
    }

    function finish() {
      done = true; busy = false;
      const text = mistakes === 0
        ? (mode === 'learn' ? 'No mistakes. Switch to Test mode and play it without the explanations.' : 'Clean run in test mode. This line is yours.')
        : `${mistakes} ${mistakes === 1 ? 'mistake' : 'mistakes'} this run. Play it again until it’s clean.`;
      coach('good', 'Line complete', text, op.lines[line].name);
      if (window.SFX) SFX.done();
      $('.after').hidden = false;
      $('[data-act=next]').hidden = op.lines.length < 2;
      renderList();
      try {
        const k = 'tempo-done';
        const doneSet = JSON.parse(localStorage.getItem(k) || '{}');
        doneSet[op.slug] = true; localStorage.setItem(k, JSON.stringify(doneSet));
      } catch (e) {}
    }

    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'hint') giveHint();
      if (a === 'back') back();
      if (a === 'restart' || a === 'again') reset();
      if (a === 'next') reset((line + 1) % op.lines.length);
      if (b.dataset.line !== undefined) reset(+b.dataset.line);
      if (b.dataset.mode) {
        mode = b.dataset.mode;
        root.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x.dataset.mode === mode));
        reset();
      }
      if (a === 'test') { mode = 'test'; root.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x.dataset.mode === mode)); reset(); }
    });
    document.addEventListener('keydown', e => {
      if (e.target.closest('input,textarea')) return;
      if (e.key === 'h' || e.key === 'H') giveHint();
      if (e.key === 'Backspace' && !e.target.closest('.board')) { back(); }
    });
    reset(0);
  }

  /* ---------- home hero & thumbs ---------- */
  function hero(el) {
    const op = (window.OPENINGS || []).find(o => o.slug === 'italian-game');
    if (!op) return;
    const ms = op.lines[0].moves;
    const b = new Board(el, { orient: 'w' });
    const cap = document.querySelector('[data-hero-moves]');
    let i = 0;
    const show = () => {
      const { s, last } = playLine(ms, i);
      b.set(s, { last, instant: i === 0 });
      if (cap) cap.textContent = ms.slice(0, i).map((m, k) => k % 2 ? m[0] : (k / 2 + 1) + '.' + m[0]).join(' ') || 'Starting position';
    };
    if (reduced) { i = 5; show(); return; }
    show();
    setInterval(() => { i = i >= 9 ? 0 : i + 1; show(); }, 1500);
  }
  function thumbs() {
    document.querySelectorAll('[data-thumb]').forEach(el => {
      const op = window.OPENINGS.find(o => o.slug === el.dataset.thumb);
      const ms = op.lines[0].moves;
      const { s, last } = playLine(ms, Math.min(ms.length, 8));
      const b = new Board(el, { orient: op.side });
      b.set(s, { last, instant: true });
    });
    try {
      const doneSet = JSON.parse(localStorage.getItem('tempo-done') || '{}');
      document.querySelectorAll('[data-slug]').forEach(a => { if (doneSet[a.dataset.slug]) a.classList.add('practiced'); });
    } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-settings]').forEach(buildSettings);
    const t = document.querySelector('[data-trainer]');
    if (t) Trainer(t, window.OPENINGS.find(o => o.slug === t.dataset.trainer));
    const h = document.querySelector('[data-hero]');
    if (h) hero(h);
    thumbs();
    applyPrefs();
    document.querySelectorAll('[data-sound-toggle]').forEach(btn => {
      const sync = () => { const m = window.SFX ? SFX.muted : true; btn.setAttribute('aria-pressed', String(!m)); btn.setAttribute('aria-label', m ? 'Sound off. Turn sound on' : 'Sound on. Turn sound off'); btn.classList.toggle('off', m); };
      sync();
      btn.addEventListener('click', () => { if (!window.SFX) return; SFX.setMuted(!SFX.muted); sync(); if (!SFX.muted) setTimeout(() => SFX.move(), 60); });
    });
    document.querySelectorAll('[data-settings-toggle]').forEach(sb => {
      const p = document.getElementById(sb.getAttribute('aria-controls'));
      const set = open => { sb.setAttribute('aria-expanded', open); p.hidden = !open; };
      sb.addEventListener('click', e => { e.stopPropagation(); set(sb.getAttribute('aria-expanded') !== 'true'); });
      document.addEventListener('click', e => { if (!p.hidden && !p.contains(e.target)) set(false); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !p.hidden) { set(false); sb.focus(); } });
    });
  });
})();
