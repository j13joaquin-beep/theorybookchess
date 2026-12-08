/* Development tool: measures how strong the practice bot really plays at each setting.
   Load into play.html (needs engine.js and eco.js), then: await __calibBot({ settings, games }).
   The bot plays itself from varied book positions; a separate full engine scores every move,
   and the site's own accuracy and game-rating formulas (fitted to Chess.com reviews) turn
   each side's accuracy into a rating. */
(function () {
  const C = window.Chess, E = window.ECO;
  function makeWorker(path) {
    const w = new Worker(path); let L = [];
    w.onmessage = e => L.forEach(f => f(String(e.data)));
    const wait = tok => new Promise(r => { const f = l => { if (l.startsWith(tok)) { L.splice(L.indexOf(f), 1); r(l); } }; L.push(f); });
    let q = Promise.resolve();
    const ready = (async () => { w.postMessage('uci'); await wait('uciok'); })();
    return {
      search(fen, go, opts = {}) {
        const job = async () => {
          await ready;
          for (const [k, v] of Object.entries(opts)) w.postMessage(`setoption name ${k} value ${v}`);
          w.postMessage('isready'); await wait('readyok');
          const lines = {};
          const f = l => { const m = l.match(/ multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/); if (m) lines[m[1]] = { score: m[2] === 'cp' ? +m[3] : (+m[3] > 0 ? 100000 - +m[3] : -100000 - +m[3]), pv: m[4] }; };
          L.push(f); w.postMessage('position fen ' + fen); w.postMessage('go ' + go);
          const b = await wait('bestmove'); L.splice(L.indexOf(f), 1);
          return { best: b.split(' ')[1], lines };
        };
        const p = q.then(job); q = p.catch(() => {}); return p;
      },
      newGame() { w.postMessage('ucinewgame'); },
      kill() { w.terminate(); }
    };
  }
  /* The bot's move, exactly as play.js chooses it for a given setting. */
  /* Same as botSetting in play.js. */
  const BOT_TABLE = [[1151, 1958], [1597, 2412], [2220, 2725], [2627, 2843], [3298, 3141]];
  function siteSetting(elo) {
    let uci;
    if (elo <= 700) uci = 1320;
    else if (elo < 1151) uci = 1320 + (elo - 700) / 451 * (1958 - 1320);
    else { let i = 0; while (i < BOT_TABLE.length - 2 && elo > BOT_TABLE[i + 1][0]) i++; const [e0, u0] = BOT_TABLE[i], [e1, u1] = BOT_TABLE[i + 1]; uci = u0 + (elo - e0) / (e1 - e0) * (u1 - u0); }
    return { uci: Math.round(Math.max(1320, Math.min(3190, uci))), mistake: Math.max(0, Math.min(.25, (800 - elo) / 400 * .2)) };
  }
  async function botMove(w, s, st) {
    let r;
    if (st.kind === 'site') {
      const x = siteSetting(st.target);
      if (x.mistake && Math.random() < x.mistake) {
        r = await w.search(C.fen(s), 'depth 5', { MultiPV: 5, UCI_LimitStrength: 'false', 'Skill Level': 20 });
        const lines = Object.keys(r.lines).sort((a, b) => a - b).map(k => r.lines[k].pv).filter(Boolean);
        if (Math.random() < .25) { const all = C.moves(s); r.best = C.uci(all[Math.random() * all.length | 0]); }
        else if (lines.length > 1) r.best = lines[1 + (Math.random() * (lines.length - 1) | 0)];
      } else r = await w.search(C.fen(s), `movetime ${x.uci >= 2400 ? 800 : 450}`, { MultiPV: 1, 'Skill Level': 20, UCI_LimitStrength: 'true', UCI_Elo: x.uci });
      return C.fromUci(s, r.best);
    }
    if (st.kind === 'limit') r = await w.search(C.fen(s), `movetime ${st.movetime}`, { MultiPV: 1, 'Skill Level': 20, UCI_LimitStrength: 'true', UCI_Elo: st.uci });
    else {
      r = await w.search(C.fen(s), `depth ${st.depth}`, { MultiPV: 5, UCI_LimitStrength: 'false', 'Skill Level': 0 });
      const choices = Object.values(r.lines).map(x => x.pv);
      if (Math.random() < st.p / 3) { const all = C.moves(s); r.best = C.uci(all[Math.random() * all.length | 0]); }
      else if (Math.random() < st.p && choices.length) r.best = choices[Math.random() * choices.length | 0];
    }
    return C.fromUci(s, r.best);
  }
  /* A random book line of 4 to 10 plies, so games don't repeat. */
  function bookStart() {
    let s = C.start(); const n = 4 + (Math.random() * 7 | 0);
    for (let i = 0; i < n; i++) {
      const nx = (E.next[C.key(s)] || '').split(',').filter(Boolean).map(x => x.split(':'));
      if (!nx.length) break;
      const tot = nx.reduce((a, x) => a + +x[1], 0); let r = Math.random() * tot, pick = nx[0][0];
      for (const [san, wgt] of nx) { r -= +wgt; if (r <= 0) { pick = san; break; } }
      const m = C.find(s, pick); if (!m) break; s = C.play(s, m);
    }
    return s;
  }
  function over(s, keys) {
    if (!C.moves(s).length) return true;
    const pcs = s.b.filter(Boolean).filter(p => p.t !== 'k');
    if (!pcs.length || (pcs.length === 1 && 'nb'.includes(pcs[0].t))) return true;
    return keys.filter(k => k === keys[keys.length - 1]).length >= 3;
  }
  async function playGame(bw, st, maxPly = 140) {
    bw.newGame();
    let s = bookStart(); const hist = [s], keys = [C.key(s)];
    while (!over(s, keys) && hist.length < maxPly) { const m = await botMove(bw, s, st); if (!m) break; s = C.play(s, m); hist.push(s); keys.push(C.key(s)); }
    return hist;
  }
  /* Site formulas (play.js). */
  const wpAcc = cp => 1 / (1 + Math.exp(-.0022 * Math.max(-2000, Math.min(2000, cp))));
  const levelT = e => Math.max(0, Math.min(1, (e - 500) / 700));
  function accuracy(losses, elo) {
    const as = 2 + levelT(elo);
    const per = losses.map(x => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * as * Math.max(0, x - .8)) - 3.1669)));
    const mean = per.reduce((a, v) => a + v, 0) / per.length, harm = per.length / per.reduce((a, v) => a + 1 / Math.max(v, 20), 0);
    return (mean + harm) / 2;
  }
  const rating = (acc, opp) => 4394 - 1255 * Math.log(Math.max(.5, 100 - acc)) + .435 * opp;

  window.__calibBot = async function ({ settings, games = 4, analysts = 2 }) {
    const R = window.__cb = { stage: 'play', done: 0, total: settings.length * games, rows: [] };
    const bots = [0, 1].map(() => makeWorker('/assets/stockfish/stockfish-19-lite-single.js'));
    const an = Array.from({ length: analysts }, () => makeWorker('/assets/stockfish/stockfish-19-single.js'));
    const jobs = [];
    settings.forEach(st => { for (let g = 0; g < games; g++) jobs.push(st); });
    const evalPos = async (w, s) => !C.moves(s).length ? (C.inCheck(s) ? -100000 : 0) : (Object.values((await w.search(C.fen(s), 'depth 12', { MultiPV: 1 })).lines)[0] || { score: 0 }).score;
    await Promise.all(bots.map(async (bw, bi) => {
      while (jobs.length) {
        const st = jobs.shift();
        const hist = await playGame(bw, st);
        const ev = await Promise.all(hist.map((s, i) => evalPos(an[(i + bi) % an.length], s)));
        const losses = [];
        for (let i = 0; i + 1 < hist.length; i++) losses.push(Math.max(0, wpAcc(ev[i]) - wpAcc(-ev[i + 1])) * 100);
        const w = losses.filter((_, i) => i % 2 === 0), b = losses.filter((_, i) => i % 2 === 1);
        R.rows.push({ st: st.label, target: st.target, plies: hist.length - 1, accW: accuracy(w, st.target), accB: accuracy(b, st.target) });
        R.done++;
      }
    }));
    bots.concat(an).forEach(w => w.kill());
    // per setting: mean accuracy, and the rating that accuracy gives against an equal opponent
    const out = {};
    for (const st of settings) {
      const rs = R.rows.filter(r => r.st === st.label), accs = rs.flatMap(r => [r.accW, r.accB]);
      const acc = accs.reduce((a, v) => a + v, 0) / accs.length;
      // solve r = rating(acc, r) for an opponent of the same strength
      const perf = (4394 - 1255 * Math.log(Math.max(.5, 100 - acc))) / (1 - .435);
      out[st.label] = { target: st.target, acc: +acc.toFixed(1), perf: Math.round(perf), games: rs.length };
    }
    R.stage = 'done'; R.out = out;
    return out;
  };
})();
