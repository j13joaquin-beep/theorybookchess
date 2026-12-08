/* Tempo chess engine: legal move generation and SAN. Squares 0..63, a8 = 0, h1 = 63. */
(function (root) {
  const KN = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  const KG = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  const DIAG = [[-1,-1],[-1,1],[1,-1],[1,1]];
  const ORTH = [[-1,0],[1,0],[0,-1],[0,1]];
  const FILES = 'abcdefgh';
  const on = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const name = i => FILES[i & 7] + (8 - (i >> 3));
  const index = s => (8 - +s[1]) * 8 + FILES.indexOf(s[0]);

  function start() {
    const s = { b: Array(64).fill(null), turn: 'w', cs: { K: 1, Q: 1, k: 1, q: 1 }, ep: -1 };
    const back = 'rnbqkbnr';
    for (let f = 0; f < 8; f++) {
      s.b[f] = { t: back[f], c: 'b', id: 'b' + back[f] + f };
      s.b[8 + f] = { t: 'p', c: 'b', id: 'bp' + f };
      s.b[48 + f] = { t: 'p', c: 'w', id: 'wp' + f };
      s.b[56 + f] = { t: back[f], c: 'w', id: 'w' + back[f] + f };
    }
    return s;
  }
  const clone = s => ({ b: s.b.slice(), turn: s.turn, cs: { ...s.cs }, ep: s.ep });

  function attacked(s, sq, by) {
    const r = sq >> 3, c = sq & 7;
    const pr = by === 'w' ? r + 1 : r - 1;
    for (const dc of [-1, 1]) {
      if (on(pr, c + dc)) { const p = s.b[pr * 8 + c + dc]; if (p && p.c === by && p.t === 'p') return true; }
    }
    for (const [a, b] of KN) if (on(r + a, c + b)) { const p = s.b[(r + a) * 8 + c + b]; if (p && p.c === by && p.t === 'n') return true; }
    for (const [a, b] of KG) if (on(r + a, c + b)) { const p = s.b[(r + a) * 8 + c + b]; if (p && p.c === by && p.t === 'k') return true; }
    const ray = (dirs, kinds) => {
      for (const [a, b] of dirs) {
        let rr = r + a, cc = c + b;
        while (on(rr, cc)) {
          const p = s.b[rr * 8 + cc];
          if (p) { if (p.c === by && kinds.includes(p.t)) return true; break; }
          rr += a; cc += b;
        }
      }
      return false;
    };
    return ray(DIAG, 'bq') || ray(ORTH, 'rq');
  }

  function pseudo(s) {
    const out = [], me = s.turn, them = me === 'w' ? 'b' : 'w';
    for (let i = 0; i < 64; i++) {
      const p = s.b[i];
      if (!p || p.c !== me) continue;
      const r = i >> 3, c = i & 7;
      const add = (to, extra) => out.push(Object.assign({ from: i, to }, extra || {}));
      if (p.t === 'p') {
        const d = me === 'w' ? -1 : 1, startRow = me === 'w' ? 6 : 1, lastRow = me === 'w' ? 0 : 7;
        const push = (to, extra) => (to >> 3) === lastRow ? 'qrbn'.split('').forEach(q => add(to, Object.assign({ promo: q }, extra))) : add(to, extra);
        if (on(r + d, c) && !s.b[(r + d) * 8 + c]) {
          push((r + d) * 8 + c);
          if (r === startRow && !s.b[(r + 2 * d) * 8 + c]) add((r + 2 * d) * 8 + c, { dbl: 1 });
        }
        for (const dc of [-1, 1]) {
          if (!on(r + d, c + dc)) continue;
          const to = (r + d) * 8 + c + dc, q = s.b[to];
          if (q && q.c === them) push(to);
          else if (to === s.ep) add(to, { epc: 1 });
        }
      } else if (p.t === 'n' || p.t === 'k') {
        for (const [a, b] of p.t === 'n' ? KN : KG) {
          if (!on(r + a, c + b)) continue;
          const to = (r + a) * 8 + c + b, q = s.b[to];
          if (!q || q.c === them) add(to);
        }
        if (p.t === 'k') {
          const home = me === 'w' ? 60 : 4, K = me === 'w' ? 'K' : 'k', Q = me === 'w' ? 'Q' : 'q';
          if (i === home && !attacked(s, home, them)) {
            const rk = s.b[home + 3];
            if (s.cs[K] && rk && rk.t === 'r' && rk.c === me && !s.b[home + 1] && !s.b[home + 2] &&
                !attacked(s, home + 1, them) && !attacked(s, home + 2, them)) add(home + 2, { castle: 'K' });
            const rq = s.b[home - 4];
            if (s.cs[Q] && rq && rq.t === 'r' && rq.c === me && !s.b[home - 1] && !s.b[home - 2] && !s.b[home - 3] &&
                !attacked(s, home - 1, them) && !attacked(s, home - 2, them)) add(home - 2, { castle: 'Q' });
          }
        }
      } else {
        const dirs = p.t === 'b' ? DIAG : p.t === 'r' ? ORTH : DIAG.concat(ORTH);
        for (const [a, b] of dirs) {
          let rr = r + a, cc = c + b;
          while (on(rr, cc)) {
            const to = rr * 8 + cc, q = s.b[to];
            if (q) { if (q.c === them) add(to); break; }
            add(to);
            rr += a; cc += b;
          }
        }
      }
    }
    return out;
  }

  function play(s, m) {
    const n = clone(s), p = n.b[m.from];
    n.b[m.from] = null;
    if (m.epc) n.b[m.to + (p.c === 'w' ? 8 : -8)] = null;
    n.b[m.to] = m.promo ? { t: m.promo, c: p.c, id: p.id } : p;
    if (m.castle) {
      const rf = m.castle === 'K' ? m.to + 1 : m.to - 2, rt = m.castle === 'K' ? m.to - 1 : m.to + 1;
      n.b[rt] = n.b[rf]; n.b[rf] = null;
    }
    if (p.t === 'k') { if (p.c === 'w') n.cs.K = n.cs.Q = 0; else n.cs.k = n.cs.q = 0; }
    for (const [sq, key] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.from === sq || m.to === sq) n.cs[key] = 0;
    n.ep = m.dbl ? (m.from + m.to) / 2 : -1;
    n.turn = s.turn === 'w' ? 'b' : 'w';
    return n;
  }

  const kingSq = (s, c) => s.b.findIndex(p => p && p.t === 'k' && p.c === c);
  const inCheck = s => attacked(s, kingSq(s, s.turn), s.turn === 'w' ? 'b' : 'w');

  function moves(s) {
    return pseudo(s).filter(m => {
      const n = play(s, m);
      return !attacked(n, kingSq(n, s.turn), n.turn);
    });
  }

  function san(s, m) {
    let out;
    if (m.castle) out = m.castle === 'K' ? 'O-O' : 'O-O-O';
    else {
      const p = s.b[m.from], cap = !!s.b[m.to] || m.epc;
      if (p.t === 'p') {
        out = (cap ? FILES[m.from & 7] + 'x' : '') + name(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
      } else {
        const rivals = moves(s).filter(o => o.to === m.to && o.from !== m.from && s.b[o.from].t === p.t);
        let dis = '';
        if (rivals.length) {
          const sameFile = rivals.some(o => (o.from & 7) === (m.from & 7));
          const sameRank = rivals.some(o => (o.from >> 3) === (m.from >> 3));
          dis = !sameFile ? FILES[m.from & 7] : !sameRank ? name(m.from)[1] : name(m.from);
        }
        out = p.t.toUpperCase() + dis + (cap ? 'x' : '') + name(m.to);
      }
    }
    const n = play(s, m);
    if (inCheck(n)) out += moves(n).length ? '+' : '#';
    return out;
  }

  const clean = t => t.replace(/[+#!?]/g, '').replace(/0/g, 'O');
  function find(s, text) {
    const want = clean(text);
    return moves(s).find(m => clean(san(s, m)) === want) || null;
  }

  /* FEN for the engine, and a short position fingerprint for the opening book (board + side to move). */
  function fen(s, halfmove = 0, fullmove = 1) {
    const rows = [];
    for (let r = 0; r < 8; r++) {
      let row = '', empty = 0;
      for (let c = 0; c < 8; c++) {
        const p = s.b[r * 8 + c];
        if (!p) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        row += p.c === 'w' ? p.t.toUpperCase() : p.t;
      }
      rows.push(row + (empty || ''));
    }
    const cs = ['K', 'Q', 'k', 'q'].filter(k => s.cs[k]).join('') || '-';
    return `${rows.join('/')} ${s.turn} ${cs} ${s.ep >= 0 ? name(s.ep) : '-'} ${halfmove} ${fullmove}`;
  }
  /* A position from FEN (pieces get stable ids so the board can animate them). */
  function fromFen(f) {
    const [rows, turn, cs, ep] = f.trim().split(/\s+/);
    const s = { b: Array(64).fill(null), turn: turn === 'b' ? 'b' : 'w', cs: { K: 0, Q: 0, k: 0, q: 0 }, ep: -1 };
    const n = {};
    rows.split('/').forEach((row, r) => {
      let c = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { c += +ch; continue; }
        const col = ch === ch.toUpperCase() ? 'w' : 'b', t = ch.toLowerCase(), k = col + t;
        n[k] = (n[k] || 0) + 1;
        s.b[r * 8 + c] = { t, c: col, id: k + 'f' + n[k] };
        c++;
      }
    });
    for (const k of (cs || '-')) if (k in s.cs) s.cs[k] = 1;
    if (ep && ep !== '-') s.ep = index(ep);
    return s;
  }
  function key(s) {
    const str = fen(s).split(' ').slice(0, 2).join(' ');
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
  }
  /* A UCI move like "e2e4" or "e7e8q" to one of our legal move objects. */
  function fromUci(s, u) {
    const from = index(u.slice(0, 2)), to = index(u.slice(2, 4)), promo = u[4];
    return moves(s).find(m => m.from === from && m.to === to && (!m.promo || m.promo === (promo || 'q'))) || null;
  }
  const uci = m => name(m.from) + name(m.to) + (m.promo || '');

  root.Chess = { start, moves, play, san, find, inCheck, name, index, fen, fromFen, key, fromUci, uci, attacked };
  if (typeof module !== 'undefined') module.exports = root.Chess;
})(typeof window !== 'undefined' ? window : globalThis);
