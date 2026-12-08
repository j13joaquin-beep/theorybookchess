/* TheoryBookChess practice: play Stockfish, in Coach mode or Test mode (internally 'free': no coaching).
   Needs engine.js, openings.js, eco.js and app.js (for TempoBoard). */
(function () {
  const C = window.Chess, E = window.ECO, OPS = window.OPENINGS;
  const SF_DIR = document.currentScript.src.replace(/play\.js.*$/, 'stockfish/');
  const SF = SF_DIR + 'stockfish-19-lite-single.js', SF_FULL = SF_DIR + 'stockfish-19-single.js';
  const hq = () => { try { return localStorage.getItem('tbc-hq') === '1'; } catch (e) { return false; } };
  const PN = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const LEVELS = [['Beginner', 800, 'Under 1000'], ['Intermediate', 1250, '1000 to 1500'], ['Advanced', 1750, '1500 to 2000'], ['Master', 2200, '2000+']];
  const levelOf = elo => elo < 1000 ? 'Beginner' : elo < 1500 ? 'Intermediate' : elo < 2000 ? 'Advanced' : 'Master';
  const GRADES = {
    Book: 'book', Great: 'gr8', Best: 'best', Excellent: 'great', Good: 'good', Inaccuracy: 'inacc', Miss: 'miss', Mistake: 'mistake', Blunder: 'blunder',
    Correct: 'best', Incorrect: 'blunder', 'Not the best': 'inacc'
  };
  const ICON = {
    review: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16M7 16v-5M12 16V6M17 16v-8"/></svg>',
    download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>'
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const tidy = san => san.replace(/[+#]/g, '');
  const num = (ply, san) => Math.floor(ply / 2) + 1 + (ply % 2 ? '…' : '.') + san;
  const side = c => c === 'w' ? 'White' : 'Black';
  const esc = t => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  /* ---------- Stockfish in a web worker ---------- */
  class Engine {
    constructor(path = SF) {
      this.path = path;
      this.w = new Worker(path); this.listeners = []; this.queue = Promise.resolve();
      this.w.onmessage = e => { const l = String(e.data); this.listeners.slice().forEach(f => f(l)); };
      this.ready = this.wait('uci', 'uciok');
    }
    post(c) { this.w.postMessage(c); }
    wait(cmd, token) {
      return new Promise(res => {
        const f = l => { if (l.startsWith(token)) { this.off(f); res(l); } };
        this.listeners.push(f); this.post(cmd);
      });
    }
    off(f) { this.listeners = this.listeners.filter(x => x !== f); }
    /* Runs one search. Scores are from the side to move, in centipawns (mates become +-100000). */
    search(fen, go, opts = {}) {
      const job = async () => {
        await this.ready;
        for (const [k, v] of Object.entries(opts)) this.post(`setoption name ${k} value ${v}`);
        await this.wait('isready', 'readyok');
        return new Promise(res => {
          const lines = {};
          const f = l => {
            if (l.startsWith('info') && l.includes(' pv ')) {
              const mp = +((l.match(/ multipv (\d+)/) || [0, 1])[1]);
              const sc = l.match(/score (cp|mate) (-?\d+)/);
              if (sc) {
                const n = +sc[2];
                lines[mp] = { score: sc[1] === 'cp' ? n : (n > 0 ? 100000 - n : -100000 - n), mate: sc[1] === 'mate' ? n : null, pv: l.split(' pv ')[1].trim().split(' ') };
              }
            } else if (l.startsWith('bestmove')) { this.off(f); res({ best: l.split(' ')[1], lines }); }
          };
          this.listeners.push(f);
          this.post('position fen ' + fen);
          this.post('go ' + go);
        });
      };
      const p = this.queue.then(job);
      this.queue = p.catch(() => {});
      return p;
    }
    newGame() { this.post('stop'); this.post('ucinewgame'); }
  }
  let bot = null, analyst = null;
  const engines = () => {
    if (!bot) bot = new Engine(SF);
    const want = hq() ? SF_FULL : SF;
    if (!analyst || analyst.path !== want) { if (analyst) analyst.w.terminate(); analyst = new Engine(want); }
  };
  /* The big engine is downloaded once and kept on this device: a service worker (sw.js) serves the
     engine files from Cache Storage, and the download below stores the file there itself, so it also
     works on the very first visit before the service worker takes over. */
  const ENGINE_CACHE = 'tbc-engines-v1', HQ_URL = new URL(SF_DIR + 'stockfish-19-single.wasm', location.href).href;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(new URL('../../sw.js', SF_DIR).href).catch(() => {});
  const hqStored = async () => { try { return !!(window.caches && await (await caches.open(ENGINE_CACHE)).match(HQ_URL)); } catch (e) { return false; } };
  let hqLoad = null;
  function prefetchHQ(onProgress) {
    if (hqLoad) return hqLoad;
    hqLoad = (async () => {
      if (await hqStored()) { onProgress && onProgress(1); return true; }
      const res = await fetch(HQ_URL);
      if (!res.ok) throw new Error('download failed');
      const total = +res.headers.get('content-length') || 99169054;
      const reader = res.body.getReader(), parts = [];
      let got = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onProgress && onProgress(Math.min(1, got / total)); }
      try {
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        const cache = await caches.open(ENGINE_CACHE);
        await cache.put(HQ_URL, new Response(new Blob(parts, { type: 'application/wasm' }), { headers: { 'Content-Type': 'application/wasm' } }));
      } catch (e) { /* storage full or blocked: the browser's normal cache still has it for now */ }
      return true;
    })();
    hqLoad.catch(() => { hqLoad = null; });
    return hqLoad;
  }
  async function forgetHQ() { try { await (await caches.open(ENGINE_CACHE)).delete(HQ_URL); } catch (e) {} hqLoad = null; }

  /* ---------- helpers ---------- */
  /* Winning chances from an evaluation. The steepness, the grade cutoffs below and the accuracy
     penalty were calibrated against a Chess.com review of the same game. */
  const wp = cp => 1 / (1 + Math.exp(-0.0055 * Math.max(-2000, Math.min(2000, cp))));
  /* Best = Stockfish's top move, or any move that gives up almost nothing (when several moves are
     equally good, which one Stockfish reports is chance). The rest by lost winning chances.
     Calibrated against Chess.com reviews of two games. */
  /* Chess.com judges moves relative to the players' level: at low ratings a big advantage isn't
     "won" yet, so losing part of it still counts. The curve's steepness therefore depends on the
     game's level (the Elo set for Stockfish). Fitted on three Chess.com reviews (264 to 2950). */
  const levelT = elo => Math.max(0, Math.min(1, (elo - 500) / 700));
  /* How Stockfish should play to match a human of this rating. Measured by bot self-play, scoring each
     setting with the accuracy and game-rating formulas fitted to Chess.com reviews (data-src/calib-bot.js):
     UCI_Elo alone plays far below its number in the middle (UCI_Elo 1900 played like about 1150) and above
     it at the top, and even its lowest setting is too strong for beginners, so low levels also make
     occasional human-style mistakes (a lesser move from the top five, now and then any legal move). */
  const BOT_TABLE = [[1151, 1958], [1597, 2412], [2220, 2725], [2627, 2843], [3298, 3141]];   // [plays like, UCI_Elo], 168 test games
  function botSetting(elo) {
    let uci;
    if (elo <= 700) uci = 1320;
    else if (elo < 1151) uci = 1320 + (elo - 700) / 451 * (1958 - 1320);
    else {
      let i = 0; while (i < BOT_TABLE.length - 2 && elo > BOT_TABLE[i + 1][0]) i++;
      const [e0, u0] = BOT_TABLE[i], [e1, u1] = BOT_TABLE[i + 1];
      uci = u0 + (elo - e0) / (e1 - e0) * (u1 - u0);
    }
    return { uci: Math.round(Math.max(1320, Math.min(3190, uci))), mistake: Math.max(0, Math.min(.25, (800 - elo) / 400 * .2)) };
  }
  const wpAt = elo => { const k = .0012 + levelT(elo) * .0043; return cp => 1 / (1 + Math.exp(-k * Math.max(-2000, Math.min(2000, cp)))); };
  /* Game rating from accuracy and the opponent's rating, like Chess.com's: fitted to six Chess.com
     game ratings (100 to 2100, opponents 264 to 2400), refitted after the accuracy change. Rounded to 50 as Chess.com does. */
  const ratingFromAcc = (acc, opp) => Math.max(100, Math.min(3200, Math.round((4394 - 1255 * Math.log(Math.max(.5, 100 - acc)) + .435 * opp) / 50) * 50));
  /* Accuracy uses one fixed winning-chances curve for every level (grades use the level-aware one):
     refitted on seven Chess.com reviews, 264 to 2950. */
  const wpAcc = cp => 1 / (1 + Math.exp(-.0022 * Math.max(-2000, Math.min(2000, cp))));
  function grade(loss, isBest, near = true) {
    if (isBest || (loss <= 0 && near)) return 'Best';
    if (loss <= .025) return 'Excellent';
    if (loss <= .06) return 'Good';
    if (loss <= .08) return 'Inaccuracy';
    if (loss <= .25) return 'Mistake';
    return 'Blunder';
  }
  const nextMoves = k => (E.next[k] || '').split(',').filter(Boolean).map(x => { const [s, w] = x.split(':'); return [s, +w]; });
  function openingName(hist) {
    for (let i = hist.length - 1; i >= 0; i--) {
      const idx = E.fin[C.key(hist[i])];
      if (idx !== undefined) return { eco: E.names[idx][0], name: E.names[idx][1] };
    }
    return null;
  }
  /* A short plain description of what a move does. */
  function describe(s, m, ply) {
    const p = s.b[m.from], cap = s.b[m.to] || (m.epc ? { t: 'p' } : null);
    const after = C.play(s, m), check = C.inCheck(after);
    const to = C.name(m.to), file = to[0];
    let d;
    if (m.castle) d = 'castles, tucking the king away and connecting the rooks';
    else if (cap) d = `captures the ${PN[cap.t]} on ${to}`;
    else if (m.promo) d = 'promotes the pawn';
    else if (p.t === 'p') {
      if ('de'.includes(file) && ply < 20) d = 'claims space in the center';
      else if ('cf'.includes(file) && ply < 20) d = 'supports the center from the side';
      else if ('bg'.includes(file) && Math.abs(m.to - m.from) === 8 && ply < 20) d = 'makes room for a fianchettoed bishop';
      else d = 'advances a pawn and gains space';
    } else if ((p.t === 'n' || p.t === 'b') && ((p.c === 'w' && m.from >= 56) || (p.c === 'b' && m.from < 8))) {
      d = p.t === 'n' ? 'develops the knight toward the center' : 'develops the bishop to an active diagonal';
    } else if (p.t === 'q' && ply < 12) d = 'brings the queen out early';
    else if (p.t === 'r' && !s.b.some((q, i) => q && q.t === 'p' && (i & 7) === (m.to & 7))) d = 'puts the rook on an open file';
    else if (p.t === 'k') d = 'moves the king';
    else d = `moves the ${PN[p.t]} to ${to}`;
    return d + (check ? ', with check' : '');
  }

  /* ---------- page ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const root = document.querySelector('[data-play]');
    if (!root) return;
    const $ = s => root.querySelector(s);
    const q = new URLSearchParams(location.search);

    /* setup controls */
    const sel = $('#opening');
    sel.innerHTML = '<option value="">Any opening: the coach names it as you play</option>' +
      LEVELS.map(([lv, , elo]) => `<optgroup label="${lv} (${elo} Elo)">` +
        OPS.filter(o => o.level === lv).map(o => `<option value="${o.slug}">${esc(o.name)}, you play ${side(o.side)}</option>`).join('') + '</optgroup>').join('');
    const elo = $('#elo'), eloOut = $('#elo-out');
    const chips = $('.elo-chips');
    chips.innerHTML = LEVELS.map(([lv, v]) => `<button type="button" data-elo="${v}">${lv}</button>`).join('');
    const showElo = () => {
      eloOut.textContent = `${elo.value} Elo, ${levelOf(+elo.value)}`;
      chips.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', levelOf(+b.dataset.elo) === levelOf(+elo.value)));
    };
    elo.addEventListener('input', showElo);
    chips.addEventListener('click', e => { const b = e.target.closest('[data-elo]'); if (b) { elo.value = b.dataset.elo; showElo(); } });
    let mode = 'coach', color = 'w';
    const seg = (name, set) => root.querySelectorAll(`[data-${name}]`).forEach(b => b.addEventListener('click', () => {
      root.querySelectorAll(`[data-${name}]`).forEach(x => x.setAttribute('aria-pressed', x === b)); set(b.dataset[name]); syncSetup();
    }));
    seg('mode', v => mode = v);
    seg('color', v => color = v);
    function syncSetup() {
      const op = OPS.find(o => o.slug === sel.value);
      const friend = mode === 'friend';
      $('.color-row').hidden = !!op || friend;
      $('.follow-row').hidden = !op || mode === 'free' || friend;
      $('.opening-row').hidden = friend;
      $('.strength-row').hidden = friend;
      $('.friend-row').hidden = !friend;
      $('.setup h1').textContent = friend ? 'Play a friend' : 'Practice vs Stockfish';
      $('.setup .intro').textContent = friend ? 'Two players on one device. The board turns around after every move, and Stockfish can grade both sides.' : 'Play a full game against the world’s strongest chess engine, turned down to your level.';
      $('.eval-row').hidden = mode === 'test';
      $('.opening-note').textContent = op ? `You play ${side(op.side)} in the ${op.name}.` : '';
      root.querySelectorAll('.mode-help').forEach(p => p.hidden = p.dataset.for !== mode);
    }
    sel.addEventListener('change', syncSetup);
    const hqBox = $('#hq'), hqStatus = $('.hq-status');
    hqBox.checked = hq();
    const saved = () => { hqStatus.innerHTML = 'Saved on this device. <button type="button" class="linkish" data-act="hq-forget">Remove</button>'; };
    const fetchHQ = () => prefetchHQ(f => { hqStatus.textContent = `Downloading the engine: ${Math.round(f * 100)}%`; })
      .then(saved).catch(() => { hqStatus.textContent = 'Download failed. Check your connection and try again.'; });
    hqBox.addEventListener('change', () => {
      try { localStorage.setItem('tbc-hq', hqBox.checked ? '1' : '0'); } catch (e) {}
      if (hqBox.checked) fetchHQ(); else hqStored().then(ok => { hqStatus.innerHTML = ok ? 'Still saved on this device. <button type="button" class="linkish" data-act="hq-forget">Remove</button>' : ''; });
    });
    hqStatus.addEventListener('click', e => {
      if (!e.target.closest('[data-act=hq-forget]')) return;
      forgetHQ().then(() => { hqBox.checked = false; try { localStorage.setItem('tbc-hq', '0'); } catch (x) {} hqStatus.textContent = 'Removed from this device.'; });
    });
    // once the engine is saved, High accuracy stays on by default
    hqStored().then(ok => { if (ok && localStorage.getItem('tbc-hq') !== '0') { hqBox.checked = true; try { localStorage.setItem('tbc-hq', '1'); } catch (e) {} } if (hqBox.checked) fetchHQ(); else if (ok) hqStatus.innerHTML = 'Still saved on this device. <button type="button" class="linkish" data-act="hq-forget">Remove</button>'; });
    if (q.get('opening') && OPS.some(o => o.slug === q.get('opening'))) sel.value = q.get('opening');
    if (['free', 'coach', 'test', 'friend'].includes(q.get('mode'))) mode = q.get('mode') === 'coach' || q.get('mode') === 'friend' ? q.get('mode') : 'free';   // old ?mode=test links open Test (no coaching)
    root.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x.dataset.mode === mode));
    const opQ = OPS.find(o => o.slug === sel.value);
    elo.value = q.get('elo') || (opQ ? LEVELS.find(l => l[0] === opQ.level)[1] : 1250);
    showElo(); syncSetup();

    /* board */
    let G = null;
    const board = new window.TempoBoard($('#board'), {
      interactive: true, orient: 'w',
      canPick: p => G && !G.over && !G.busy && !G.paused && p.c === G.me && cur().turn === G.me,
      onMove: (f, t) => userMove(f, t)
    });
    board.set(C.start(), { instant: true });
    const cur = () => G.hist[G.hist.length - 1];

    let coach = function (tone, title, text, kicker) {
      const box = $('.coach');
      box.dataset.tone = tone;
      box.innerHTML = (kicker ? `<p class="kicker">${kicker}</p>` : '') + `<p class="c-title">${title}</p>` + (text ? `<p class="c-text">${text}</p>` : '') + '<p class="c-next" hidden></p>';
    }
    /* A second line under your move's grade: Stockfish's reply and what to do next. */
    function nextLine(html) { const n = $('.coach .c-next'); if (n) { n.innerHTML = html; n.hidden = false; } }
    const badge = g => g ? `<span class="grade g-${GRADES[g] || 'good'}">${g}</span>` : '';

    function renderMoves() {
      const ol = $('.game-list');
      const rows = [];
      for (let i = 0; i < G.log.length; i += 2) {
        const a = G.log[i], b = G.log[i + 1];
        const cell = (x, ply) => x ? `<span class="${x.by === 'me' ? 'mine' : 'theirs'}" data-ply="${ply}">${esc(x.san)}${G.over ? (x.by === 'me' || G.reviewing || G.mode === 'friend' ? badge(x.rgrade) + (x.deepChanged ? '<i class="chg" title="Changed by the deep analysis"></i>' : '') : '') : (G.mode === 'friend' ? (G.showGrades ? badge(x.rgrade) : '') : x.by === 'me' && G.mode !== 'free' ? badge(x.grade) : '')}</span>` : '<span></span>';
        rows.push(`<li><b>${i / 2 + 1}.</b>${cell(a, i + 1)}${cell(b, i + 2)}</li>`);
      }
      ol.innerHTML = rows.join('') || '<li class="empty">Your moves and their grades appear here.</li>';
      ol.scrollTop = ol.scrollHeight;
      const n = openingName(G.hist);
      $('.op-name').textContent = n ? `${n.name} (${n.eco})` : 'Starting position';
      $('.phase').textContent = G.over ? 'Game over' : G.bookOver ? 'After the opening: every move is graded' : 'Opening';
      $('.controls [data-act=back]').hidden = G.mode === 'test';
      $('.controls [data-act=back]').disabled = G.busy || (G.mode === 'friend' ? G.log.length : G.log.filter(x => x.by === 'me').length) === 0;
      $('[data-act=hint]').hidden = G.mode !== 'coach';
      $('[data-act=finish]').hidden = G.over;
      $('[data-act=finish]').disabled = (G.mode === 'friend' ? G.log.length : G.log.filter(x => x.by === 'me').length) < 1;
      $('[data-act=hint]').disabled = G.busy || G.paused || G.over || cur().turn !== G.me;
    }

    /* ---------- opening line tracking ---------- */
    function candidates() {
      if (!G.op) return [];
      const played = G.log.map(x => tidy(x.san));
      return G.op.lines.filter(l => played.every((s, i) => l.moves[i] && tidy(l.moves[i][0]) === s));
    }
    function expected() {
      if (!G.op || G.leftLine) return null;
      const ply = G.log.length;
      const l = candidates().find(l => l.moves.length > ply);
      return l ? l.moves[ply] : null;
    }

    /* ---------- start / restart ---------- */
    function start() {
      engines();
      const friend = mode === 'friend';
      const op = friend ? null : OPS.find(o => o.slug === sel.value) || null;
      const me = friend ? 'w' : op ? op.side : color === 'random' ? (Math.random() < .5 ? 'w' : 'b') : color;
      G = { op, me, mode, elo: friend ? 1500 : +elo.value, showGrades: friend && $('#show-grades').checked, flipEach: friend && $('#flip-each').checked, follow: $('#follow').checked, hist: [C.start()], log: [], token: (G ? G.token : 0) + 1,
        over: false, busy: false, paused: false, leftLine: false, bookOver: false, lineDone: false, hint: 0, pre: null, keys: [C.key(C.start())], half: [0], evals: [] };
      bot.newGame(); analyst.newGame();
      if (board.orient !== me) board.flip();
      board.clearMarks();
      board.set(cur(), { instant: true });
      root.classList.remove('reviewing'); setEval(0, null, me);
      $('.setup').hidden = true; $('.game').hidden = false; root.classList.add('in-game'); $('.pause').hidden = true; $('.summary').hidden = true;
      $('.vs').textContent = friend ? 'White vs Black, on one board' : `You (${side(me)}) vs Stockfish ${G.elo}`;
      $('.mode-tag').textContent = { free: 'Test mode', coach: 'Coach mode', friend: 'Play a friend' }[G.mode];
      if (friend) coach('neutral', 'White to move', G.flipEach ? 'The board turns around after every move, so pass the device to your friend.' : 'Take turns on the same board.');
      else
      if (G.mode === 'test') coach('neutral', 'Test mode', op ? `Play the ${op.name}. You can't take moves back. Restart to begin again.` : 'Play any opening. You can’t take moves back. Restart to begin again.');
      else if (G.mode === 'coach') coach('neutral', op ? `Coach: ${op.name}` : 'Coach', op ? `I’ll guide you through the ${op.lines[0].name}. Press Hint whenever you’re stuck.` : 'Play any opening you like. I’ll name it as you go and suggest how to continue.');
      else coach('neutral', 'Test mode', 'Just you and Stockfish: no hints or coaching. Every move is graded in the review at the end.');
      renderMoves();
      turn();
    }

    function turn() {
      if (G.over) return;
      if (G.mode === 'friend') {
        G.busy = false; G.me = cur().turn;
        G.pre = evalAt(G.hist.length - 1);
        renderMoves();
        return;
      }
      if (cur().turn === G.me) {
        G.hint = 0; G.busy = false;
        G.pre = evalAt(G.hist.length - 1);
        const lastBot = G.log.length && G.log[G.log.length - 1].by === 'bot' ? G.log[G.log.length - 1] : null;
        if (G.mode === 'coach' && lastBot) coachPrompt();
        else if (lastBot) nextLine(`Stockfish played ${num(G.log.length - 1, lastBot.san)}.`);
        if (G.mode === 'coach' && !G.log.length) coachPrompt();
        renderMoves();
      } else botTurn();
    }

    /* ---------- one evaluation per position ----------
       Every position is analysed once, to the same depth, and each move is judged by
       comparing the position before it with the position after it. */
    const clampCp = x => Math.max(-1000, Math.min(1000, x));
    const MATED = pos => ({ score: C.inCheck(pos) ? -100000 : 0, mate: C.inCheck(pos) ? 0 : null, second: null, pv: [], best: null });
    function norm(r) { const l1 = r.lines[1], l2 = r.lines[2]; return { score: l1 ? l1.score : 0, mate: l1 ? l1.mate : null, second: l2 ? l2.score : null, pv: l1 ? l1.pv : [], best: r.best }; }
    function evalAt(i) {
      if (!G.evals[i]) {
        const pos = G.hist[i], tok = G.token;
        G.evals[i] = !C.moves(pos).length ? Promise.resolve(MATED(pos))
          : analyst.search(C.fen(pos), `depth ${hq() ? 14 : 12} movetime ${hq() ? 2000 : 1500}`, { MultiPV: 2 }).then(norm);
        G.evals[i].then(ev => { if (tok === G.token && i === G.hist.length - 1 && !G.reviewing) showEval(i, ev); });
      }
      return G.evals[i];
    }
    function showEval(i, ev) {
      const t = G.hist[i].turn;
      setEval(t === 'w' ? ev.score : -ev.score, ev.mate === null ? null : (t === 'w' ? ev.mate : -ev.mate), G.me);
    }
    /* Grade move i, the move from position i to position i + 1. */
    function classify(i, a, b) {
      const wpL = wpAt(G.elo), t = levelT(G.elo);
      const e = G.log[i], before = wpL(a.score), after = 1 - wpL(b.score);
      const loss = Math.max(0, before - after), isBest = !!a.best && a.best === C.uci(e.m);
      // In a decided game every move keeps ~100% winning chances, so Best also needs the move to be as
      // strong as Stockfish's in its own units: within 10 centipawns, or a mate that is no slower.
      const aft = -b.score, decided = Math.abs(a.score) >= 90000 && Math.abs(aft) >= 90000 && Math.sign(a.score) === Math.sign(aft);
      const near = decided ? aft > a.score : clampCp(a.score) - clampCp(aft) <= 10;
      let g = grade(loss, isBest, near);
      // several equally good moves: whichever Stockfish reports is chance, so any of them counts as Best
      if (g !== 'Best' && near && a.second !== null && Math.abs(a.score - a.second) <= 10 && loss <= .006 * t) g = 'Best';
      const prev = G.log[i - 1];
      const capture = !!G.hist[i].b[e.m.to] || !!e.m.epc;   // taking material is rarely a 'great' find
      // Great: the only good move, in a position that isn't already decided
      if (isBest && a.second !== null && before - wpL(a.second) >= .10 && after >= .25 && after <= .97 && !capture) g = 'Great';
      // Miss: the opponent just erred and this move didn't take advantage
      if (g !== 'Best' && g !== 'Great' && prev && prev.wpl !== undefined && prev.wpl >= 10 && loss >= .10 && after >= .25) g = 'Miss';
      if (e.book && loss <= .06) g = 'Book';
      return { g, loss, isBest, accLoss: Math.max(0, wpAcc(a.score) - wpAcc(aft)), cpl: Math.max(0, clampCp(a.score) - clampCp(-b.score)) };
    }
    async function gradeMove(i) {
      const tok = G.token, a = await evalAt(i), b = await evalAt(i + 1);
      if (tok !== G.token || !G.log[i]) return null;
      const e = G.log[i], s0 = G.hist[i], r = classify(i, a, b);
      e.wpl = r.loss * 100; e.awpl = r.accLoss * 100; e.cpl = r.cpl; e.rgrade = r.g; e.best = a.best;
      const bm = a.best ? C.fromUci(s0, a.best) : null, bestSan = bm ? C.san(s0, bm) : '';
      if (e.by === 'me' || G.mode === 'friend') e.reasonText = reason(s0, e.m, r.g, bestSan, b, i);
      return { g: r.g, bestSan, b };
    }

    /* ---------- deep review after the game ---------- */
    window.__tbcGame = () => G;   // for debugging in the browser console
    async function deepReview() {
      if (!G || G.deepDone || G.deepRunning) return;
      G.deepRunning = true; G.deepChanged = 0; G.deepError = null;
      const tok = G.token, n = G.hist.length, D = hq() ? 18 : 16, cap = hq() ? 4000 : 2500;
      try {
        await Promise.allSettled(G.evals.filter(Boolean));
        if (tok !== G.token) return;
        analyst.newGame();
        for (let i = 0; i < n; i++) {
          if (tok !== G.token) return;
          deepProgress(i, n);
          const pos = G.hist[i];
          const ev = !C.moves(pos).length ? MATED(pos) : norm(await analyst.search(C.fen(pos), `depth ${D} movetime ${cap}`, { MultiPV: 2 }));
          if (tok !== G.token) return;
          G.evals[i] = Promise.resolve(ev);
          // as soon as both sides of a move are re-checked, re-grade it and show the result
          if (i > 0) {
            const e = G.log[i - 1], old = e.rgrade;
            await gradeMove(i - 1);
            if (tok !== G.token) return;
            if (old !== e.rgrade) { G.deepChanged++; e.deepChanged = true; }
            liveUpdate(i, n);
          }
        }
        G.deepDone = true;
      } catch (err) {
        G.deepError = (err && err.message) || String(err);
        console.error('Deep analysis stopped', err);
      } finally {
        if (tok === G.token) { G.deepRunning = false; summary(); renderMoves(); if (G.reviewing) review(R); }
      }
    }
    /* Refresh the grade table and move list while the deep pass runs, without rebuilding the buttons. */
    function liveUpdate(i, n) {
      const t = $('.summary .grades tbody');
      if (t) t.innerHTML = gradeRows();
      renderMoves();
      if (G.reviewing && R === i) review(R);
      deepProgress(i, n);
    }
    function deepProgress(i, n) {
      const el = $('.deep'); if (!el) return;
      el.querySelector('span').textContent = `Deep analysis: position ${i + 1} of ${n}${G.deepChanged ? `, ${G.deepChanged} grade${G.deepChanged === 1 ? '' : 's'} updated so far` : ''}`;
      el.querySelector('i').style.width = Math.round((i + 1) / n * 100) + '%';
    }

    /* ---------- evaluation bar ---------- */
    function setEval(cpWhite, mate, pov) {
      const bar = document.querySelector('.evalbar');
      if (!bar) return;
      bar.hidden = !G || G.mode === 'test' || !$('#show-eval').checked;
      const w = wp(cpWhite) * 100;
      bar.style.setProperty('--w', w.toFixed(1) + '%');
      bar.classList.toggle('flip', board.orient === 'b');
      const txt = mate ? 'M' + Math.abs(mate) : (Math.abs(cpWhite) / 100).toFixed(1);
      bar.querySelector('.ev-num').textContent = txt;
      bar.classList.toggle('black-ahead', cpWhite < 0);
      bar.setAttribute('aria-label', `Evaluation: ${cpWhite >= 0 ? 'White' : 'Black'} ahead by ${txt}`);
    }

    /* What the coach says when it's your move. */
    function coachPrompt() {
      if (G.fbFresh) {
        G.fbFresh = false;
        const real = coach;
        coach = (tone, title, text, kicker) => nextLine(`<b>${kicker}.</b> ${title !== 'Your move' ? esc(title) + '. ' : ''}${text}`);
        try { coachPrompt(); } finally { coach = real; }
        return;
      }
      const last = G.log[G.log.length - 1];
      const kicker = last ? `Stockfish played ${num(G.log.length - 1, last.san)}` : `You play ${side(G.me)}`;
      const exp = expected();
      if (exp) {
        const why = last && last.bookWhy ? last.bookWhy + ' ' : '';
        coach('neutral', 'Your move', why + 'Stuck? Press Hint.', kicker);
        return;
      }
      if (G.lineDone && !G.lineDoneSaid) {
        G.lineDoneSaid = true;
        coach('good', `${G.op.name}: line complete`, 'You played the whole line. From here every move gets a grade and a short reason.', kicker);
        return;
      }
      const nx = nextMoves(C.key(cur()));
      if (!G.bookOver && nx.length) {
        const n = openingName(G.hist);
        const top = nx.slice(0, 3).map(x => x[0]);
        const m = C.find(cur(), top[0]);
        const tip = m ? `The main move ${describe(cur(), m, G.log.length)}.` : '';
        coach('neutral', n ? `You’re in the ${n.name}` : 'Your move', `Popular moves here: ${top.join(', ')}. ${tip}`, kicker);
        return;
      }
      coach('neutral', 'Your move', 'Find the best move. Press Hint if you want help.', kicker);
    }

    /* ---------- the bot ---------- */
    async function botTurn() {
      const tok = G.token, s = cur(), t0 = performance.now();
      G.busy = true; renderMoves();
      let m = null, bookWhy = null;
      const exp = expected();
      if (exp && G.follow && G.mode !== 'free') { m = C.find(s, exp[0]); bookWhy = exp[1]; }
      if (!m) {
        let r;
        // Stockfish's UCI_Elo is calibrated against engines, not people: measured with the accuracy and
        // game-rating formulas fitted to Chess.com reviews, it plays far below the number it is given
        // (UCI_Elo 1900 played like about 1150). botSetting maps the Elo you pick to a setting that plays like it.
        const st = botSetting(G.elo);
        if (st.mistake && Math.random() < st.mistake) {
          r = await bot.search(C.fen(s), 'depth 5', { MultiPV: 5, UCI_LimitStrength: 'false', 'Skill Level': 20 });
          const lines = Object.keys(r.lines).sort((a, b) => a - b).map(k => r.lines[k].pv[0]).filter(Boolean);
          if (Math.random() < .25) { const all = C.moves(s); r.best = C.uci(all[Math.random() * all.length | 0]); }
          else if (lines.length > 1) r.best = lines[1 + (Math.random() * (lines.length - 1) | 0)];
        } else r = await bot.search(C.fen(s), `movetime ${st.uci >= 2400 ? 800 : 450}`, { MultiPV: 1, 'Skill Level': 20, UCI_LimitStrength: 'true', UCI_Elo: st.uci });
        if (tok !== G.token) return;
        m = C.fromUci(s, r.best);
      }
      const wait = 450 + Math.random() * 400 - (performance.now() - t0);
      if (wait > 0) await sleep(wait);
      if (tok !== G.token || !m) return;
      apply(m, 'bot', { bookWhy });
      gradeMove(G.log.length - 1);
      if (G.op && !G.leftLine && !G.lineDone && !expected() && candidates().length === 0) { G.leftLine = true; G.botLeft = true; }
      if (G.op && !G.leftLine && candidates().length && !expected()) G.lineDone = true;
      checkBook();
      if (end()) return;
      if (G.botLeft && G.mode === 'coach' && !G.botLeftSaid) {
        G.botLeftSaid = true;
        G.busy = false;
        const n = openingName(G.hist);
        coach('hint', 'Stockfish left the line', `It played ${num(G.log.length - 1, G.log[G.log.length - 1].san)} instead of the ${G.op.name} move${n ? `. We’re now in the ${n.name}` : ''}. I’ll keep giving you tips.`);
        G.pre = evalAt(G.hist.length - 1);
        renderMoves();
        return;
      }
      turn();
    }

    function apply(m, by, extra = {}) {
      const s = cur(), san = C.san(s, m);
      const n = C.play(s, m);
      const exp0 = expected();
      const book = !!extra.bookWhy || (!!exp0 && tidy(exp0[0]) === tidy(san)) || (G.log.length < 30 && (nextMoves(C.key(s)).some(x => x[0] === tidy(san)) || E.fin[C.key(n)] !== undefined));   // also counts transpositions into known openings
      G.hist.push(n);
      G.log.push(Object.assign({ san, by, m, book }, extra));
      evalAt(G.hist.length - 1);
      G.keys.push(C.key(n));
      G.half.push(s.b[m.from].t === 'p' || s.b[m.to] || m.epc ? 0 : G.half[G.half.length - 1] + 1);
      board.clearMarks();
      board.set(n, { last: m, sound: true });
    }
    function checkBook() {
      if (G.bookOver) return;
      if (G.op && !G.leftLine && !G.lineDone) return;
      if (G.op && G.lineDone) { G.bookOver = true; return; }
      if (!nextMoves(C.key(cur())).length) G.bookOver = true;
    }

    /* ---------- your move ---------- */
    async function userMove(from, to) {
      if (!G || G.busy || G.over || G.paused) return;
      const s = cur(), ply = G.log.length;
      const legal = C.moves(s).filter(x => x.from === from && x.to === to);
      if (!legal.length) return;
      const m = legal.find(x => !x.promo || x.promo === 'q') || legal[0];
      const san = C.san(s, m), t = tidy(san);
      const tok = G.token;

      // where does this move stand in the opening?
      let op = { phase: 'free' };
      const exp = expected();
      if (exp) op = { phase: 'line', ok: tidy(exp[0]) === t, exp };
      else if (!G.bookOver) {
        const nx = nextMoves(C.key(s));
        if (nx.length) op = { phase: 'book', ok: nx.some(x => x[0] === t), main: nx[0][0], isMain: nx[0][0] === t, nx };
      }
      G.busy = true;
      if (G.mode === 'friend') return friendMove(m, san, ply, tok);
      apply(m, 'me');
      renderMoves();
      const i = ply;
      if (end()) { gradeMove(i).then(() => { if (G && G.over) summary(); }); return; }
      if (G.mode === 'free') { G.busy = false; gradeMove(i); turn(); return; }
      const gr = await gradeMove(i);
      if (!gr || tok !== G.token) return;
      const g = gr.g === 'Book' ? 'Best' : gr.g;
      const entry = G.log[i];

      if (op.phase === 'line') {
        if (op.ok) {
          entry.grade = G.mode === 'test' ? 'Correct' : 'Book';
          if (G.mode === 'coach') coach('good', `Correct: ${num(ply, san)}`, op.exp[1]);
          else coach('good', `Correct: ${num(ply, san)}`, '');
          if (!expected() && candidates().length) G.lineDone = true;
        } else {
          G.leftLine = true;
          entry.grade = G.mode === 'test' ? 'Incorrect' : g;
          const note = op.exp[3] && (op.exp[3][t] || op.exp[3][san]);
          if (G.mode === 'test') coach('bad', `Incorrect: not the ${G.op.name} move`, `Engine grade: ${g}.`);
          else {
            coach('bad', `Not the ${G.op.name} move`, `${note || `${san} is legal, but the line continues ${tidy(op.exp[0])}.`} <em>Stockfish rates your move: ${g}. Hint: ${op.exp[2] || ''}</em>`);
            G.paused = true; $('.pause').hidden = false;
          }
        }
      } else if (op.phase === 'book') {
        if (op.ok) {
          entry.grade = op.isMain || g === 'Best' ? 'Book' : (G.mode === 'test' ? 'Not the best' : 'Book');
          if (G.mode === 'coach') {
            const n = openingName(G.hist);
            coach('good', op.isMain ? `Book move: ${num(ply, san)}` : `Book move, but not the main one`,
              (n ? `This is the ${n.name}. ` : '') + (op.isMain ? `It ${describe(s, m, ply)}.` : `It ${describe(s, m, ply)}. The most popular move here is ${op.main}.`));
          } else coach(op.isMain ? 'good' : 'hint', op.isMain ? 'Book move' : 'Book move, but not the best opening move', '');
        } else {
          G.bookOver = true;
          entry.grade = G.mode === 'test' ? (g === 'Best' || g === 'Excellent' ? 'Not the best' : 'Incorrect') : g;
          if (G.mode === 'coach') coach(g === 'Best' || g === 'Excellent' || g === 'Good' ? 'hint' : 'bad', 'You left opening theory',
            `${san} isn’t a known opening move here. The main move was ${op.main}. Stockfish rates your move: ${g}. ${entry.reasonText}`);
          else coach('bad', g === 'Best' || g === 'Excellent' ? 'Not a book move' : 'Incorrect opening move', `Grade: ${g}.`);
        }
      } else {
        entry.grade = g;
        const tone = ['Best', 'Excellent', 'Good'].includes(g) ? 'good' : g === 'Inaccuracy' ? 'hint' : 'bad';
        if (G.mode === 'coach') coach(tone, `${g}: ${num(ply, san)}`, entry.reasonText);
        else coach(tone, `${g}: ${num(ply, san)}`, '');
      }
      checkBook();
      G.fbFresh = true;
      renderMoves();
      if (G.paused) { G.busy = false; renderMoves(); return; }
      G.busy = false;
      turn();
    }

    /* ---------- play a friend: two people take turns on one board ---------- */
    async function friendMove(m, san, ply, tok) {
      const mover = cur().turn;
      apply(m, mover === 'w' ? 'me' : 'bot');
      renderMoves();
      if (end()) { gradeMove(ply).then(() => { if (G && G.over) summary(); }); return; }
      const next = mover === 'w' ? 'Black' : 'White';
      if (G.showGrades) {
        const gr = await gradeMove(ply);
        if (!gr || tok !== G.token) return;
        const g = gr.g, tone = ['Best', 'Great', 'Excellent', 'Good', 'Book'].includes(g) ? 'good' : g === 'Inaccuracy' ? 'hint' : 'bad';
        coach(tone, `${side(mover)}: ${num(ply, san)} (${g})`, G.log[ply].reasonText || '', `${next} to move`);
      } else {
        gradeMove(ply);
        coach('neutral', `${next} to move`, `${side(mover)} played ${num(ply, san)}.`);
      }
      if (tok !== G.token) return;
      if (G.flipEach) { await sleep(380); if (tok !== G.token) return; const want = cur().turn; if (board.orient !== want) { board.flip(); setEval(0, null, want); const ev = G.evals[G.hist.length - 1]; if (ev) ev.then(v => { if (tok === G.token) showEval(G.hist.length - 1, v); }); } }
      turn();
    }

    /* Why a move got its grade: one or two short sentences. */
    function reason(s, m, g, bestSan, b, ply) {
      const did = `It ${describe(s, m, ply)}.`;
      if (g === 'Great') return `Great move: the only move that keeps things in hand. ${did}`;
      if (g === 'Book') return `A known opening move. ${did}`;
      if (g === 'Best') return `Best move. ${did}`;
      if (g === 'Miss') return `${G.mode === 'friend' ? 'The opponent' : 'Stockfish'} had just made a mistake, and this lets it off the hook. ${bestSan} would have punished it.`;
      if (g === 'Excellent') return `${did} Almost as strong as ${bestSan}.`;
      if (g === 'Good') return `${did} ${bestSan} was a little better.`;
      const after = C.play(s, m), reply = b.pv && b.pv[0] ? C.fromUci(after, b.pv[0]) : null;
      if (b.mate && b.mate > 0) return `${did} It allows checkmate in ${b.mate}. ${bestSan} was needed.`;
      if (reply && after.b[reply.to] && VAL[after.b[reply.to].t] >= 1) {
        const lost = after.b[reply.to];
        return `It lets ${G.mode === 'friend' ? 'the opponent' : 'Stockfish'} play ${C.san(after, reply)}, winning your ${PN[lost.t]}. ${bestSan} was better.`;
      }
      const bm = C.find(s, bestSan || '');
      if (bm && s.b[bm.to]) return `${did} You missed ${bestSan}, which wins the ${PN[s.b[bm.to].t]} on ${C.name(bm.to)}.`;
      return `${did} ${bestSan} was stronger here.`;
    }

    /* ---------- hints (coach mode) ---------- */
    async function hint() {
      if (!G || G.mode !== 'coach' || G.busy || G.paused || G.over || cur().turn !== G.me) return;
      const s = cur();
      let m = null, text = '';
      const exp = expected();
      if (exp) { m = C.find(s, exp[0]); text = exp[2] || 'Follow the opening’s plan.'; }
      else if (!G.bookOver && nextMoves(C.key(s)).length) {
        const nx = nextMoves(C.key(s)); m = C.find(s, nx[0][0]);
        text = `Popular moves here: ${nx.slice(0, 3).map(x => x[0]).join(', ')}. The main move ${describe(s, m, G.log.length)}.`;
      } else {
        const r = await G.pre; m = C.fromUci(s, r.best);
        text = m ? `Look for a move that ${describe(s, m, G.log.length)}.` : 'Look for checks, captures and threats first.';
      }
      if (!m) return;
      G.hint = Math.min(3, G.hint + 1);
      board.extra = {}; board.arrow(null);
      if (G.hint === 1) coach('hint', 'Hint', text);
      if (G.hint === 2) { board.mark({ hint: m.from }); coach('hint', 'Move this piece', `${text} The highlighted ${PN[s.b[m.from].t]} is the one to move.`); }
      if (G.hint === 3) { board.mark({ hint: m.from }); board.arrow(m); coach('hint', `Play ${num(G.log.length, C.san(s, m))}`, 'Follow the arrow.'); }
    }

    /* ---------- take back (coach and free play) ---------- */
    function takeBack() {
      if (!G || G.mode === 'test' || G.busy) return;
      G.token++;
      let removedMine = false;
      if (G.mode === 'friend' && G.log.length) { G.log.pop(); G.hist.pop(); G.keys.pop(); G.half.pop(); removedMine = true; G.me = cur().turn; if (G.flipEach && board.orient !== G.me) board.flip(); }
      while (G.mode !== 'friend' && G.log.length && (!removedMine || cur().turn !== G.me)) {
        const x = G.log.pop(); G.hist.pop(); G.keys.pop(); G.half.pop();
        if (x.by === 'me') removedMine = true;
      }
      G.evals.length = G.hist.length;
      G.over = false; G.paused = false; $('.pause').hidden = true; $('.summary').hidden = true;
      // recompute where we are in the opening
      G.leftLine = false; G.lineDone = false; G.bookOver = false; G.botLeft = false; G.botLeftSaid = false; G.lineDoneSaid = false;
      if (G.op && !candidates().length) G.leftLine = true;
      if (G.op && !G.leftLine && !expected()) G.lineDone = true;
      if (!G.op || G.leftLine || G.lineDone) G.bookOver = !nextMoves(C.key(cur())).length || (G.op && G.lineDone);
      const lastBot = G.mode === 'friend' ? G.log[G.log.length - 1] : [...G.log].reverse().find(x => x.by === 'bot');
      board.clearMarks();
      board.set(cur(), { last: lastBot ? lastBot.m : null });
      coach('neutral', 'Took that back', 'Try again.');
      G.busy = false;
      turn();
    }

    /* ---------- game end ---------- */
    function end() {
      const s = cur(), legal = C.moves(s);
      let result = null;
      if (!legal.length) result = C.inCheck(s) ? (G.mode === 'friend' ? `${side(s.turn === 'w' ? 'b' : 'w')} wins by checkmate` : s.turn === G.me ? 'Stockfish wins by checkmate' : 'You win by checkmate') : 'Draw by stalemate';
      else if (G.keys.filter(k => k === G.keys[G.keys.length - 1]).length >= 3) result = 'Draw by repetition';
      else if (G.half[G.half.length - 1] >= 100) result = 'Draw by the 50-move rule';
      else {
        const pcs = s.b.filter(Boolean).filter(p => p.t !== 'k');
        if (!pcs.length || (pcs.length === 1 && 'nb'.includes(pcs[0].t))) result = 'Draw: not enough material to checkmate';
      }
      if (!result) return false;
      G.over = true; G.busy = false; G.result = result;
      if (window.SFX) setTimeout(() => SFX.done(), 350);
      coach(result.startsWith('You') || G.mode === 'friend' && !result.startsWith('Draw') ? 'good' : result.startsWith('Draw') ? 'hint' : 'bad', result, '');
      summary();
      deepReview();
      renderMoves();
      return true;
    }
    /* Accuracy and an estimated rating for each side, from how much each move lost. */
    function perf(by) {
      const ms = G.log.filter(x => x.by === by && x.cpl !== undefined);
      if (ms.length < 5) return null;
      // per-move accuracy, then half plain average and half harmonic mean, so big mistakes weigh more
      const as = 2 + levelT(G.elo);   // stronger levels are judged more strictly
      const per = ms.map(x => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * as * Math.max(0, (x.awpl === undefined ? x.wpl : x.awpl) - .8)) - 3.1669)));
      const mean = per.reduce((a, v) => a + v, 0) / per.length;
      const harm = per.length / per.reduce((a, v) => a + 1 / Math.max(v, 20), 0);
      const acc = (mean + harm) / 2;
      return { acc: Math.round(acc * 10) / 10, rawAcc: acc, n: ms.length };
    }
    function gradeRows() {
      const order = ['Book', 'Great', 'Best', 'Excellent', 'Good', 'Inaccuracy', 'Miss', 'Mistake', 'Blunder'];
      const cnt = (by, g) => G.log.filter(x => x.by === by && x.rgrade === g).length;
      return order.filter(g => cnt('me', g) || cnt('bot', g)).map(g => `<tr><td>${badge(g)}</td><td>${cnt('me', g)}</td><td>${cnt('bot', g)}</td></tr>`).join('');
    }
    function summary() {
      const rows = gradeRows();
      const n = openingName(G.hist), you = perf('me'), sf = perf('bot'), friend = G.mode === 'friend';
      if (friend) {
        // two people: each side's opponent is the other side's own game rating
        if (you && sf) { let rw = ratingFromAcc(you.rawAcc, 1500), rb = ratingFromAcc(sf.rawAcc, rw); rw = ratingFromAcc(you.rawAcc, rb); rb = ratingFromAcc(sf.rawAcc, rw); you.rating = rw; sf.rating = rb; }
        else { if (you) you.rating = ratingFromAcc(you.rawAcc, 1500); if (sf) sf.rating = ratingFromAcc(sf.rawAcc, 1500); }
      } else {
        // your opponent is Stockfish at the Elo you set; Stockfish's opponent is you, at your game rating
        if (you) you.rating = ratingFromAcc(you.rawAcc, G.elo);
        if (sf) sf.rating = ratingFromAcc(sf.rawAcc, you ? you.rating : G.elo);
      }
      const A = friend ? 'White' : 'You', B = friend ? 'Black' : 'Stockfish';
      const card = (who, p, extra) => `<div class="perf"><span class="perf-who">${who}</span>${p ? `<span class="perf-num">${p.rating}</span><span class="perf-sub">game rating, ${p.acc}% accuracy${extra}</span>` : '<span class="perf-sub">Not enough moves to rate yet</span>'}</div>`;
      const depth = hq() ? 18 : 16;
      $('.summary').hidden = false;
      $('.summary').innerHTML = `<h2>${esc(G.result || 'Game summary')}</h2>
        <p>${n ? `Opening: ${esc(n.name)}.` : ''}</p>
        ${G.deepError ? `<p class="deep-note bad">Deep analysis stopped (${esc(G.deepError)}). These results are from the in-game analysis.</p>`
          : G.deepDone ? `<p class="deep-note">Deep analysis complete: ${G.deepChanged ? `${G.deepChanged} grade${G.deepChanged === 1 ? '' : 's'} changed from the in-game check (marked with a dot in the move list)` : 'it agreed with every in-game grade'}.</p>`
          : `<div class="deep"><span>Deep analysis starting…</span><div class="deep-bar"><i></i></div></div>`}
        <div class="perfs">${card(A, you, '')}${card(B, sf, friend ? '' : `, set to ${G.elo}`)}</div>
        <p class="perf-note">${G.deepDone ? `Every position checked by Stockfish at depth ${depth}${hq() ? ' with the full engine' : ''}.` : 'Preliminary: these update when the deep analysis finishes.'} Game ratings are estimates from how accurate each side was.</p>
        ${rows ? `<table class="grades"><thead><tr><th></th><th>${A}</th><th>${B}</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
        <div class="summary-actions">
          <button type="button" class="btn" data-act="review">${ICON.review}Review game</button>
          <button type="button" class="btn ghost" data-act="pgn">${ICON.download}Download PGN</button>
        </div>`;
    }

    /* ---------- game review ---------- */
    let R = -1;
    function review(i) {
      G.reviewing = true;
      R = Math.max(0, Math.min(G.log.length, i));
      root.classList.add('reviewing');
      const e = G.log[R - 1];
      board.clearMarks();
      board.set(G.hist[R], { last: e ? e.m : null, instant: true });
      const prevPos = G.hist[R - 1];
      if (e && e.best && e.best !== C.uci(e.m) && ['Inaccuracy', 'Miss', 'Mistake', 'Blunder'].includes(e.rgrade)) {
        const bm = C.fromUci(prevPos, e.best); if (bm) board.arrow(bm);
      }
      $('.review-pos').textContent = `${R} / ${G.log.length}`;
      if (!e) coach('neutral', 'Game review', 'Step through the game with the arrows. Mistakes show the better move as an arrow.');
      else {
        const g = e.rgrade, who = G.mode === 'friend' ? (e.by === 'me' ? 'White' : 'Black') : e.by === 'me' ? 'You' : 'Stockfish';
        const bm = e.best ? C.fromUci(prevPos, e.best) : null, bestSan = bm ? C.san(prevPos, bm) : null;
        const tone = !g ? 'neutral' : ['Great', 'Best', 'Excellent', 'Good', 'Book'].includes(g) ? 'good' : g === 'Inaccuracy' ? 'hint' : 'bad';
        const text = e.by === 'me' || G.mode === 'friend' ? (e.reasonText || '') : (bestSan && bestSan !== e.san && g && !['Best', 'Excellent'].includes(g) ? `Stockfish preferred ${bestSan}.` : '');
        coach(tone, `${who}: ${num(R - 1, e.san)}${g ? ` (${g})` : ''}`, text);
      }
      root.querySelectorAll('.game-list [data-ply]').forEach(x => x.classList.toggle('at', +x.dataset.ply === R));
    }

    /* ---------- PGN download ---------- */
    function pgn() {
      const d = new Date(), date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
      const res = G.mode === 'friend' ? ((G.result || '').startsWith('White wins') ? '1-0' : (G.result || '').startsWith('Black wins') ? '0-1' : (G.result || '').startsWith('Draw') ? '1/2-1/2' : '*') : G.over ? (G.result || '').includes('You win') ? (G.me === 'w' ? '1-0' : '0-1') : (G.result || '').includes('Stockfish wins') ? (G.me === 'w' ? '0-1' : '1-0') : (G.result || '').startsWith('Draw') ? '1/2-1/2' : '*' : '*';
      const n = openingName(G.hist);
      const tags = [['Event', G.mode === 'friend' ? 'TheoryBookChess: game with a friend' : 'TheoryBookChess practice'], ['Site', location.origin + location.pathname], ['Date', date],
        ['White', G.mode === 'friend' ? 'Player 1' : G.me === 'w' ? 'You' : `Stockfish ${G.elo}`], ['Black', G.mode === 'friend' ? 'Player 2' : G.me === 'b' ? 'You' : `Stockfish ${G.elo}`], ['Result', res]];
      if (n) tags.push(['ECO', n.eco], ['Opening', n.name]);
      let body = '';
      G.log.forEach((x, i) => { body += (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + x.san + ' '; });
      const text = tags.map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n') + '\n\n' + (body + res).replace(/(.{1,78})(\s|$)/g, '$1\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn' }));
      a.download = `theorybookchess-${date.replace(/\./g, '-')}.pgn`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }

    /* ---------- buttons ---------- */
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'start' || a === 'restart') {
        if (hq()) {
          b.disabled = true;
          const was = b.innerHTML; if (a === 'start') b.textContent = 'Loading high accuracy engine…';
          prefetchHQ().then(() => start()).catch(() => { hqStatus.textContent = 'Download failed. Playing with the standard engine.'; try { localStorage.setItem('tbc-hq', '0'); } catch (e) {} hqBox.checked = false; start(); })
            .finally(() => { b.disabled = false; b.innerHTML = was; });
        } else start();
      }
      if (a === 'setup') { if (G) G.token++; G = null; root.classList.remove('in-game', 'reviewing'); const eb = document.querySelector('.evalbar'); if (eb) eb.hidden = true; $('.setup').hidden = false; $('.game').hidden = true; board.clearMarks(); board.set(C.start(), { instant: true }); }
      if (a === 'hint') hint();
      if (a === 'back') takeBack();
      if (a === 'finish' && G && !G.over) { G.token++; G.over = true; G.busy = false; G.paused = false; $('.pause').hidden = true; G.result = 'Game ended'; coach('neutral', 'Game ended', 'Here\u2019s how it went.'); summary(); renderMoves(); deepReview(); }
      if (a === 'review' && G) { review(G.log.length); }
      if (a === 'rv-prev' && G) review(R - 1);
      if (a === 'rv-next' && G) review(R + 1);
      if (a === 'rv-first' && G) review(0);
      if (a === 'rv-last' && G) review(G.log.length);
      if (a === 'rv-exit' && G) { G.reviewing = false; root.classList.remove('reviewing'); board.clearMarks(); board.set(cur(), { last: G.log.length ? G.log[G.log.length - 1].m : null, instant: true }); coach('neutral', G.result || 'Game over', ''); renderMoves(); }
      if (a === 'pgn' && G) pgn();
      if (a === 'resume') { G.paused = false; $('.pause').hidden = true; coach('neutral', 'Playing on', 'From here I’ll grade your moves.'); G.bookOver = true; turn(); }
    });
    document.addEventListener('keydown', e => {
      if (e.target.closest('input,select,textarea')) return;
      if (e.key === 'h' || e.key === 'H') hint();
      if (G && G.reviewing && e.key === 'ArrowLeft') { review(R - 1); e.preventDefault(); }
      if (G && G.reviewing && e.key === 'ArrowRight') { review(R + 1); e.preventDefault(); }
    });
    root.addEventListener('click', e => { const li = e.target.closest('.game-list [data-ply]'); if (li && G && G.over) review(+li.dataset.ply); });
  });
})();
