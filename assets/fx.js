/* Tempo: animated mood backgrounds, one scene per theme. */
(function () {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;
  let fade = 1, cv, ctx, W = 0, H = 0, dpr = 1, scene = null, raf = 0, last = 0, t = 0, name = '';

  function sprite(r, color) {
    const c = document.createElement('canvas'), s = Math.ceil(r * 2);
    c.width = c.height = s;
    const g = c.getContext('2d'), gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    return c;
  }

  const SCENES = {
    /* moon, twinkling stars, the odd shooting star */
    midnight() {
      const stars = Array.from({ length: Math.round(W * H / 6500) }, () => ({ x: rnd(0, W), y: rnd(0, H), r: rnd(.5, 1.6), ph: rnd(0, TAU), sp: rnd(.4, 1.4) }));
      const glow = sprite(260, 'rgba(245, 225, 160, .16)');
      let shoot = null, nextShoot = rnd(3, 7);
      return dt => {
        for (const s of stars) {
          const a = .25 + .75 * (.5 + .5 * Math.sin(t * s.sp + s.ph));
          ctx.globalAlpha = a; ctx.fillStyle = '#EEF2FF';
          ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
        const narrow = W < 860, home = document.body.classList.contains('home');
        const mr = narrow ? 15 : home ? Math.max(34, Math.min(W, H) * .055) : 26;
        const mx = W * (narrow ? .82 : home ? .86 : .94), my = (narrow ? H - 30 : home ? Math.max(110, H * .2) : H - 70) + Math.sin(t * .15) * 4;
        ctx.drawImage(glow, mx - 260, my - 260);
        ctx.fillStyle = '#F4E8C1';
        ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath(); ctx.arc(mx + mr * .42, my - mr * .22, mr * .92, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        nextShoot -= dt;
        if (!shoot && nextShoot <= 0) { shoot = { x: rnd(W * .2, W * .9), y: rnd(0, H * .35), life: 0 }; nextShoot = rnd(6, 12); }
        if (shoot) {
          shoot.life += dt;
          const p = shoot.life / 1.1, x = shoot.x - p * 340, y = shoot.y + p * 170;
          const gr = ctx.createLinearGradient(x, y, x + 120, y - 60);
          gr.addColorStop(0, `rgba(255,255,255,${.85 * (1 - p)})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = gr; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 120, y - 60); ctx.stroke();
          if (p >= 1) shoot = null;
        }
      };
    },
    /* warm embers drifting up from a fire below */
    walnut() {
      const spr = sprite(14, 'rgba(255, 176, 72, .9)');
      const warm = sprite(Math.max(W, H) * .6, 'rgba(242, 140, 40, .10)');
      const make = init => ({ x: rnd(0, W), y: init ? rnd(0, H) : H + 20, vy: rnd(18, 45), sway: rnd(10, 30), ph: rnd(0, TAU), s: rnd(.25, .8), life: init ? rnd(0, 1) : 0, span: rnd(6, 12) });
      const em = Array.from({ length: Math.round(W / 26) }, () => make(true));
      return dt => {
        ctx.drawImage(warm, W * .5 - warm.width / 2, H - warm.height * .35);
        for (const e of em) {
          e.life += dt / e.span; e.y -= e.vy * dt;
          if (e.life >= 1 || e.y < -20) Object.assign(e, make(false));
          const x = e.x + Math.sin(t * .8 + e.ph) * e.sway, a = Math.sin(Math.PI * e.life) * (.6 + .4 * Math.sin(t * 6 + e.ph));
          ctx.globalAlpha = Math.max(0, a); const sz = 28 * e.s;
          ctx.drawImage(spr, x - sz / 2, e.y - sz / 2, sz, sz);
        }
        ctx.globalAlpha = 1;
      };
    },
    /* leaves drifting down in a garden */
    tournament() {
      const cols = ['#6E8A6A', '#8FA67F', '#B9B26C', '#57704F', '#C9A35B'];
      const make = init => ({ x: rnd(-40, W), y: init ? rnd(0, H) : -30, vy: rnd(14, 30), vx: rnd(4, 16), rot: rnd(0, TAU), vr: rnd(-.8, .8), s: rnd(7, 15), ph: rnd(0, TAU), c: cols[Math.random() * cols.length | 0], a: rnd(.25, .5) });
      const lv = Array.from({ length: Math.round(W / 90) + 6 }, () => make(true));
      return dt => {
        for (const l of lv) {
          l.y += l.vy * dt; l.x += (l.vx + Math.sin(t + l.ph) * 18) * dt; l.rot += l.vr * dt;
          if (l.y > H + 30 || l.x > W + 40) Object.assign(l, make(false));
          ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.rot); ctx.scale(1, .55 + .45 * Math.abs(Math.sin(t * 1.3 + l.ph)));
          ctx.globalAlpha = l.a; ctx.fillStyle = l.c;
          ctx.beginPath(); ctx.moveTo(-l.s, 0); ctx.quadraticCurveTo(0, -l.s * .7, l.s, 0); ctx.quadraticCurveTo(0, l.s * .7, -l.s, 0); ctx.fill();
          ctx.strokeStyle = 'rgba(30,43,31,.35)'; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(-l.s, 0); ctx.lineTo(l.s, 0); ctx.stroke();
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      };
    },
    /* ink drops blooming in water */
    ink() {
      const blooms = []; let next = 0;
      return dt => {
        next -= dt;
        if (next <= 0) { blooms.push({ x: rnd(0, W), y: rnd(0, H), R: rnd(60, 180), life: 0, span: rnd(7, 11), rings: 2 + (Math.random() * 3 | 0), ph: rnd(0, TAU) }); next = rnd(1.2, 2.4); }
        for (let i = blooms.length - 1; i >= 0; i--) {
          const b = blooms[i]; b.life += dt / b.span;
          if (b.life >= 1) { blooms.splice(i, 1); continue; }
          const e = 1 - Math.pow(1 - b.life, 3), r = b.R * e, fade = 1 - b.life;
          ctx.fillStyle = `rgba(17,17,17,${.05 * fade})`;
          ctx.beginPath();
          for (let k = 0; k <= 48; k++) { const an = k / 48 * TAU, rr = r * (1 + .08 * Math.sin(an * 5 + b.ph + t * .3)); k ? ctx.lineTo(b.x + Math.cos(an) * rr, b.y + Math.sin(an) * rr) : ctx.moveTo(b.x + rr, b.y); }
          ctx.fill();
          ctx.strokeStyle = `rgba(17,17,17,${.16 * fade})`; ctx.lineWidth = 1;
          for (let k = 1; k <= b.rings; k++) { ctx.beginPath(); ctx.arc(b.x, b.y, r * k / b.rings, 0, TAU); ctx.stroke(); }
          ctx.fillStyle = `rgba(17,17,17,${.5 * fade})`; ctx.beginPath(); ctx.arc(b.x, b.y, 2.5, 0, TAU); ctx.fill();
        }
      };
    },
    /* slow Bauhaus shapes */
    cobalt() {
      const cols = ['#E23B2E', '#2747C9', '#F4C430', '#111111'];
      const sh = Array.from({ length: 11 }, (_, i) => ({ k: i % 4, x: rnd(0, W), y: rnd(0, H), s: rnd(40, 120), vx: rnd(-10, 10), vy: rnd(-8, 8), rot: rnd(0, TAU), vr: rnd(-.12, .12), c: cols[(i * 7) % 4], a: rnd(.08, .16) }));
      return dt => {
        for (const p of sh) {
          p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
          const m = p.s * 1.2;
          if (p.x < -m) p.x = W + m; if (p.x > W + m) p.x = -m; if (p.y < -m) p.y = H + m; if (p.y > H + m) p.y = -m;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = p.a; ctx.fillStyle = p.c; ctx.beginPath();
          if (p.k === 0) ctx.arc(0, 0, p.s / 2, 0, TAU);
          else if (p.k === 1) { ctx.moveTo(0, -p.s / 2); ctx.lineTo(p.s / 2, p.s / 2); ctx.lineTo(-p.s / 2, p.s / 2); ctx.closePath(); }
          else if (p.k === 2) ctx.rect(-p.s / 2, -p.s / 2, p.s, p.s);
          else ctx.arc(0, 0, p.s / 2, 0, Math.PI);
          ctx.fill(); ctx.restore();
        }
        ctx.globalAlpha = 1;
      };
    },
    /* cherry blossom: a branch in the corner and petals drifting down */
    blossom() {
      const pinks = ['#F7B6C8', '#F9C9D6', '#F29BB4', '#FCDDE6', '#FFFFFF'];
      const make = init => ({ x: rnd(-60, W), y: init ? rnd(-20, H) : rnd(-60, -10), vy: rnd(16, 34), vx: rnd(8, 22), rot: rnd(0, TAU), vr: rnd(-1.2, 1.2), s: rnd(5, 10), ph: rnd(0, TAU), c: pinks[Math.random() * pinks.length | 0], a: rnd(.55, .9), flip: rnd(1, 2.4) });
      const pet = Array.from({ length: Math.round(W * H / 26000) + 10 }, () => make(true));
      const petal = (s) => { ctx.beginPath(); ctx.moveTo(0, s); ctx.bezierCurveTo(-s * 1.1, s * .2, -s * .7, -s * .9, -s * .18, -s); ctx.lineTo(0, -s * .72); ctx.lineTo(s * .18, -s); ctx.bezierCurveTo(s * .7, -s * .9, s * 1.1, s * .2, 0, s); ctx.fill(); };
      const flower = (x, y, r, sway) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(sway);
        for (let k = 0; k < 5; k++) { ctx.save(); ctx.rotate(k / 5 * TAU); ctx.translate(0, -r * .95); ctx.fillStyle = k % 2 ? '#F7B6C8' : '#F9C9D6'; petal(r * .62); ctx.restore(); }
        ctx.fillStyle = '#D94F7C'; ctx.beginPath(); ctx.arc(0, 0, r * .28, 0, TAU); ctx.fill();
        ctx.restore();
      };
      // branch, drawn from the top-right edge on wide screens and the bottom-right on phones
      const narrow = W < 860 || !document.body.classList.contains('home');
      const bx = W + 10, by = narrow ? H - 10 : 70, dir = narrow ? -1 : 1, L = W < 860 ? Math.min(W * .4, 200) : Math.min(W * .32, 460);
      const pts = [[bx, by], [bx - L * .35, by + dir * L * .08], [bx - L * .7, by + dir * L * .02], [bx - L, by + dir * L * .16]];
      const twig = [[pts[1][0], pts[1][1]], [pts[1][0] - L * .12, by + dir * L * .3]];
      const blooms = [[.33, .05, 1], [.52, .1, .8], [.72, .0, 1.1], [.95, .18, .9], [.47, .3, .85], [.2, .14, .7]].map(([u, v, k]) => [bx - L * u, by + dir * L * v, k]);
      return dt => {
        const sway = Math.sin(t * .6) * .015;
        ctx.save(); ctx.globalAlpha = W < 860 ? .6 : 1; ctx.translate(bx, by); ctx.rotate(sway); ctx.translate(-bx, -by);
        ctx.strokeStyle = '#6B3A48'; ctx.lineCap = 'round';
        ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); ctx.stroke();
        ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(...twig[0]); ctx.quadraticCurveTo(twig[0][0] - L * .02, twig[0][1] + dir * L * .15, ...twig[1]); ctx.stroke();
        blooms.forEach(([x, y, k], i) => flower(x, y, (W < 860 ? 9 : 13) * k, Math.sin(t * .8 + i) * .08));
        ctx.restore();
        for (const p of pet) {
          p.y += p.vy * dt; p.x += (p.vx + Math.sin(t * .9 + p.ph) * 20) * dt; p.rot += p.vr * dt;
          if (p.y > H + 20 || p.x > W + 40) Object.assign(p, make(false));
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(Math.cos(t * p.flip + p.ph), 1);
          ctx.globalAlpha = p.a; ctx.fillStyle = p.c; petal(p.s);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      };
    }
  };

  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (name) scene = SCENES[name]();
    if (reduced) frame(0);
  }
  function frame(dt) { ctx.clearRect(0, 0, W, H); fade = Math.min(1, fade + dt / 1.2); cv.style.opacity = reduced ? 1 : fade; if (scene) scene(dt); }
  function loop(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; t += dt;
    frame(dt);
    raf = requestAnimationFrame(loop);
  }
  function start(theme) {
    if (!cv) {
      cv = document.createElement('canvas'); cv.className = 'fx'; cv.setAttribute('aria-hidden', 'true');
      document.body.prepend(cv); ctx = cv.getContext('2d');
      addEventListener('resize', () => { clearTimeout(start.rt); start.rt = setTimeout(resize, 150); });
      document.addEventListener('visibilitychange', () => {
        if (reduced) return;
        if (document.hidden) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(loop); }
      });
    }
    name = SCENES[theme] ? theme : 'midnight';
    fade = 0;
    resize();
    if (reduced) { for (let i = 0; i < 90; i++) { t += .05; frame(.05); } return; }
    cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop);
  }
  window.FX = { start };
})();
