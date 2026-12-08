/* Tempo: animated mood backgrounds, one scene per theme. */
(function () {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;
  let fade = 1, cv, ctx, tcv, tctx, W = 0, H = 0, dpr = 1, scene = null, raf = 0, last = 0, t = 0, name = '';

  function sprite(r, color) {
    const c = document.createElement('canvas'), s = Math.ceil(r * 2);
    c.width = c.height = s;
    const g = c.getContext('2d'), gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    return c;
  }


  /* Rain that lands on the chessboard: each drop falls onto a square, bursts with a flash and rings,
     and throws droplets outward that land around it. Drawn on the top layer, never blocks clicks. */
  function boardRain(rate, tint) {
    // each drop: falls onto a square, bursts, and throws droplets outward that land around it
    const falling = [], hits = [], bits = [], dots = [];
    let acc = 0;
    const FALL = .16;
    const beadImg = beadSprite(tint), dropImg = dropSprite(tint);
    const bead = (g, x, y, r, a) => { g.globalAlpha = a; g.drawImage(beadImg, x - r, y - r, r * 2, r * 2); };
    let boards = [], seen = 0;
    const ring = (g, x, y, R, a, w) => {
      g.globalAlpha = a * .6; g.strokeStyle = 'rgb(18, 48, 96)'; g.lineWidth = w + 1.2; g.beginPath(); g.ellipse(x, y + .8, R, R * .42, 0, 0, TAU); g.stroke();
      g.globalAlpha = a; g.strokeStyle = `rgb(${tint})`; g.lineWidth = w; g.beginPath(); g.ellipse(x, y, R, R * .42, 0, 0, TAU); g.stroke();
    };
    return (dt, g) => {
      seen -= dt;
      if (seen <= 0) { seen = .25; boards = [...document.querySelectorAll('.board')].map(e => e.getBoundingClientRect()).filter(r => r.width > 60 && r.bottom > 0 && r.top < H); }
      if (boards.length) {
        acc += dt * rate;
        while (acc >= 1) {
          acc--;
          const r = boards[Math.random() * boards.length | 0];
          falling.push({ x: rnd(r.left + 10, r.right - 10), y: rnd(r.top + 10, r.bottom - 10), s: rnd(.85, 1.35), life: 0 });
        }
      }
      // 1. the drop coming down, with a short streak, getting bigger as it nears the board
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i]; f.life += dt;
        const k = Math.min(1, f.life / FALL), y = f.y - (1 - k) * 90, r = (2.2 + k * 1.6) * f.s;
        g.globalAlpha = .95; g.drawImage(dropImg, f.x - r, y - 30 * f.s, r * 2, 30 * f.s + r);
        if (k >= 1) {
          falling.splice(i, 1);
          hits.push({ x: f.x, y: f.y, s: f.s, life: 0 });
          // 2. the burst: droplets fly outward across the board in every direction, popping up and falling back
          const n = 9 + (Math.random() * 6 | 0);
          for (let j = 0; j < n; j++) {
            const an = (j / n) * TAU + rnd(-.25, .25), v = rnd(55, 150) * f.s;
            bits.push({ x: f.x, y: f.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v * .45, z: 0, vz: rnd(70, 170) * f.s, r: rnd(1.3, 2.6) * f.s });
          }
        }
      }
      // 3. impact: a flash, a crown ring and a slower wake ring spreading over the square
      for (let i = hits.length - 1; i >= 0; i--) {
        const h = hits[i]; h.life += dt;
        if (h.life > .7) { hits.splice(i, 1); continue; }
        const k = h.life / .7, e = 1 - Math.pow(1 - k, 3);
        if (h.life < .1) { g.globalAlpha = .9 * (1 - h.life / .1); g.fillStyle = '#FFFFFF'; g.beginPath(); g.ellipse(h.x, h.y, 7 * h.s, 3.4 * h.s, 0, 0, TAU); g.fill(); }
        ring(g, h.x, h.y, (3 + e * 28) * h.s, .95 * (1 - k), 2.6 * (1 - k * .6));
        if (k > .2) ring(g, h.x, h.y, (e - .2) * 18 * h.s, .6 * (1 - k), 1.3);
      }
      // 4. the droplets in flight, each landing as a tiny bead with its own little ripple
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.x += b.vx * dt; b.y += b.vy * dt; b.vz -= 520 * dt; b.z += b.vz * dt;
        if (b.z <= 0 && b.vz < 0) { dots.push({ x: b.x, y: b.y, r: b.r * .6, life: 0, span: rnd(.5, 1.1) }); bits.splice(i, 1); }
      }
      // all the droplets' shadows in one fill, then the droplets
      g.globalAlpha = .35; g.fillStyle = 'rgb(18, 48, 96)'; g.beginPath();
      for (const b of bits) { g.moveTo(b.x + b.r * .7, b.y); g.ellipse(b.x, b.y, b.r * .7, b.r * .3, 0, 0, TAU); }
      g.fill();
      for (const b of bits) bead(g, b.x, b.y - b.z, b.r, .95);
      if (dots.length > 160) dots.splice(0, dots.length - 160);
      for (let i = dots.length - 1; i >= 0; i--) {
        const d = dots[i]; d.life += dt;
        if (d.life > d.span) { dots.splice(i, 1); continue; }
        const k = d.life / d.span;
        if (k < .5) ring(g, d.x, d.y, 2 + k * 10, .5 * (1 - k * 2), .9);
        bead(g, d.x, d.y, d.r * (1 - k * .5), .85 * (1 - k));
      }
      g.globalAlpha = 1;
    };
  }
  /* Splashes where rain hits the floor: a crown of droplets thrown up and out, a bounce, and rings. */
  function floorSplash(tint) {
    const bits = [], rings = [];
    return {
      hit(x, y, s) {
        rings.push({ x, y, life: 0, s });
        const n = 4 + (Math.random() * 4 | 0);
        for (let k = 0; k < n; k++) { const an = -Math.PI / 2 + rnd(-1.15, 1.15); const v = rnd(90, 230) * s; bits.push({ x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, life: 0, r: rnd(1, 2.2) * s }); }
        if (Math.random() < .35) bits.push({ x, y, vx: rnd(-10, 10), vy: -rnd(160, 260) * s, life: 0, r: 2.4 * s });   // the bounce-back droplet
      },
      draw(dt, floor) {
        for (let i = bits.length - 1; i >= 0; i--) {
          const b = bits[i]; b.life += dt; b.vy += 720 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.y > floor + 1 || b.life > 1) { if (b.vy > 0 && b.r > 1.6 && Math.random() < .5) rings.push({ x: b.x, y: floor, life: .3, s: .5 }); bits.splice(i, 1); continue; }
          ctx.globalAlpha = .9; ctx.drawImage(beadSprite(tint), b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
        }
        ctx.strokeStyle = `rgba(${tint},1)`; ctx.lineWidth = 1.3;
        for (let i = rings.length - 1; i >= 0; i--) {
          const r = rings[i]; r.life += dt / .9; if (r.life >= 1) { rings.splice(i, 1); continue; }
          const R = (4 + r.life * 30) * r.s;
          ctx.globalAlpha = .65 * (1 - r.life); ctx.beginPath(); ctx.ellipse(r.x, r.y, R, R * .26, 0, 0, TAU); ctx.stroke();
          if (r.life < .6) { ctx.globalAlpha = .4 * (1 - r.life / .6); ctx.beginPath(); ctx.ellipse(r.x, r.y, R * .55, R * .14, 0, 0, TAU); ctx.stroke(); }
        }
        ctx.globalAlpha = 1;
      }
    };
  }
  /* One falling raindrop: a fading streak behind a rounded blue head with a bright glint. */
  /* Drops and beads are drawn once into small images and then stamped, which is far cheaper than
     building gradients for every drop on every frame. */
  const dropCache = {}, beadCache = {};
  function dropSprite(tint) {
    if (dropCache[tint]) return dropCache[tint];
    const c = document.createElement('canvas'); c.width = 12; c.height = 72;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, `rgba(${tint},0)`); gr.addColorStop(1, `rgba(${tint},.8)`);
    g.strokeStyle = gr; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(6, 2); g.lineTo(6, 64); g.stroke();
    g.fillStyle = `rgb(${tint})`; g.beginPath(); g.ellipse(6, 64, 3.4, 5, 0, 0, TAU); g.fill();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(5, 62.4, 1.3, 0, TAU); g.fill();
    return (dropCache[tint] = c);
  }
  function beadSprite(tint) {
    if (beadCache[tint]) return beadCache[tint];
    const c = document.createElement('canvas'); c.width = c.height = 34;
    const g = c.getContext('2d'), gr = g.createRadialGradient(13, 12, 1.5, 17, 17, 15);
    gr.addColorStop(0, 'rgba(255,255,255,.98)'); gr.addColorStop(.35, `rgba(${tint},.8)`); gr.addColorStop(1, `rgba(${tint},.45)`);
    g.fillStyle = gr; g.beginPath(); g.arc(17, 17, 15, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(15, 35, 70, .5)'; g.lineWidth = 2; g.stroke();
    return (beadCache[tint] = c);
  }
  /* Draw a whole shower of drops. The wind's slant is one shear transform for all of them, so each
     drop is a single image stamp (no per-drop rotation). */
  function rainShower(drops, wind, tint) {
    const img = dropSprite(tint);
    ctx.setTransform(dpr, 0, wind * dpr, dpr, 0, 0);   // tail trails up and back, the way the drop came from
    for (const d of drops) {
      const z = d.z, w = 4 + z * 4, h = d.l * z + w * .9;
      ctx.globalAlpha = .45 + .5 * z;
      ctx.drawImage(img, d.x - wind * d.y - w / 2, d.y - h + w * .5, w, h);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  /* A heavy cloud bank pre-painted at half resolution into a few wide, seamlessly wrapping layers,
     so each frame draws one image per layer instead of dozens of large overlapping puffs. */
  function cloudLayers(colors, perLayer, reach) {
    const k = .5, LW = Math.ceil(W + 600), LH = Math.ceil(H * (reach + .25));
    return colors.map(([c, a], li) => {
      const cv = document.createElement('canvas'); cv.width = Math.ceil(LW * k); cv.height = Math.ceil(LH * k);
      const g = cv.getContext('2d'), puff = sprite(200, `rgba(${c},${a})`);
      g.scale(k, k);
      for (let i = 0; i < perLayer; i++) {
        const x = rnd(0, LW), y = rnd(-90, H * reach), sz = 200 * rnd(.9, 2.2);
        for (const dx of [-LW, 0, LW]) g.drawImage(puff, x + dx - sz, y - sz, sz * 2, sz * 2);   // copies so the layer wraps without a seam
      }
      return { cv, LW, LH, v: 6 + li * 6, off: rnd(0, LW) };
    });
  }
  function drawCloudLayers(layers, dt) {
    ctx.globalAlpha = 1;
    for (const l of layers) {
      l.off = (l.off + l.v * dt) % l.LW;
      ctx.drawImage(l.cv, l.off - l.LW, 0, l.LW, l.LH);
      ctx.drawImage(l.cv, l.off, 0, l.LW, l.LH);
    }
  }
  /* A bank of soft clouds drifting across the top of the screen. */
  function cloudBank(colors, count, reach) {
    const puffs = colors.map(([c, a]) => sprite(200, `rgba(${c},${a})`));
    const cl = Array.from({ length: count }, (_, i) => ({ layer: i % colors.length, x: rnd(-300, W + 100), y: rnd(-90, H * reach), s: rnd(.9, 2.2), v: rnd(5, 18) }));
    cl.sort((a, b) => a.layer - b.layer);
    return (dt, lit) => {
      for (const c of cl) {
        c.x += c.v * dt; if (c.x > W + 320) { c.x = -420; c.y = rnd(-90, H * reach); }
        const sz = 200 * c.s; ctx.globalAlpha = 1; ctx.drawImage(puffs[c.layer], c.x - sz, c.y - sz, sz * 2, sz * 2);
        if (lit) lit(c, sz);
      }
      ctx.globalAlpha = 1;
    };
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
    /* the open sea: rolling layered waves with foam crests, light rippling underneath, bubbles rising */
    tide() {
      const bub = sprite(10, 'rgba(205, 228, 255, .55)');
      const mk = init => ({ x: rnd(0, W), y: init ? rnd(H * .45, H) : H + 20, vy: rnd(18, 40), r: rnd(1.5, 5), ph: rnd(0, TAU), w: rnd(6, 18) });
      const bs = Array.from({ length: Math.round(W / 28) }, () => mk(true));
      const sea = [[.50, 22, .0042, .55, '#123A6B', '#0A254A'], [.60, 26, .0033, -.42, '#18508C', '#0E3363'], [.71, 30, .0026, .34, '#2068AD', '#13427C'], [.83, 26, .0021, -.28, '#2E86C8', '#1A5592']];
      const surf = (x, base, amp, f, sp, k) => base + Math.sin(x * f + t * sp + k) * amp + Math.sin(x * f * 2.6 - t * sp * 1.7 + k * 2) * amp * .35 + Math.sin(x * f * .45 + t * sp * .5) * amp * .8;
      return dt => {
        sea.forEach(([yb, amp, f, sp, top, bot], k) => {
          const base = H * yb, g = ctx.createLinearGradient(0, base - amp, 0, H);
          g.addColorStop(0, top); g.addColorStop(1, bot);
          ctx.globalAlpha = .78; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, H);
          for (let x = 0; x <= W + 12; x += 12) ctx.lineTo(x, surf(x, base, amp, f, sp, k));
          ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
          // foam along the crest, brighter where the wave peaks
          ctx.lineWidth = 1.6; ctx.lineCap = 'round';
          for (let x = 0; x <= W; x += 12) {
            const y1 = surf(x, base, amp, f, sp, k), y2 = surf(x + 12, base, amp, f, sp, k);
            const crest = Math.max(0, (base - y1) / amp);
            ctx.globalAlpha = .12 + .5 * crest * crest; ctx.strokeStyle = '#DDEEFF';
            ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x + 12, y2); ctx.stroke();
          }
        });
        // caustics: soft light lines drifting under the surface
        ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(150, 200, 255, .09)'; ctx.lineWidth = 2;
        for (let j = 0; j < 9; j++) {
          const yy = H * (.62 + j * .045);
          ctx.beginPath();
          for (let x = 0; x <= W; x += 18) { const y = yy + Math.sin(x * .018 + t * (.7 + j * .07) + j) * 9 + Math.sin(x * .041 - t * 1.1) * 4; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
        for (const b of bs) {
          b.y -= b.vy * dt; if (b.y < H * .45) Object.assign(b, mk(false));
          const x = b.x + Math.sin(t * 1.3 + b.ph) * b.w;
          ctx.globalAlpha = .7; ctx.drawImage(bub, x - b.r, b.y - b.r, b.r * 2, b.r * 2);
          ctx.globalAlpha = .55; ctx.strokeStyle = '#D6E8FF'; ctx.lineWidth = .8; ctx.beginPath(); ctx.arc(x, b.y, b.r, 0, TAU); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      };
    },
    /* northern lights: bright curtains of green, cyan and violet with shimmering rays */
    aurora() {
      const stars = Array.from({ length: Math.round(W * H / 8000) }, () => ({ x: rnd(0, W), y: rnd(0, H), r: rnd(.4, 1.3), ph: rnd(0, TAU) }));
      const curtains = [[[61, 255, 160], [69, 214, 255], .26, 0], [[120, 255, 190], [196, 107, 255], .20, 2.2], [[40, 230, 200], [255, 90, 200], .32, 4.1]];
      const glow = sprite(Math.max(W, H) * .5, 'rgba(60, 255, 170, .10)');
      // each curtain's colour fade is drawn once as a thin strip and stretched into every ray
      const strips = curtains.map(([c1, c2]) => {
        const c = document.createElement('canvas'); c.width = 2; c.height = 256;
        const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
        gr.addColorStop(0, `rgba(${c2},0)`); gr.addColorStop(.25, `rgba(${c2},.10)`); gr.addColorStop(.55, `rgba(${c1},.30)`); gr.addColorStop(.75, `rgba(${c1},.12)`); gr.addColorStop(1, `rgba(${c1},0)`);
        g.fillStyle = gr; g.fillRect(0, 0, 2, 256); return c;
      });
      return dt => {
        ctx.fillStyle = '#E6F4FF';
        for (const st of stars) { ctx.globalAlpha = .3 + .5 * (.5 + .5 * Math.sin(t * .9 + st.ph)); ctx.fillRect(st.x - st.r, st.y - st.r, st.r * 2, st.r * 2); }
        ctx.globalAlpha = .9 + .1 * Math.sin(t * .3); ctx.drawImage(glow, W * .55 - glow.width / 2, H * .1 - glow.height / 2);
        ctx.globalCompositeOperation = 'lighter';
        curtains.forEach(([c1, c2, yb, ph], ci) => {
          const strip = strips[ci];
          for (let x = -20; x < W + 20; x += 3) {
            const y = H * yb + Math.sin(x * .0035 + t * .22 + ph) * 60 + Math.sin(x * .009 - t * .35 + ph) * 24;
            const h = 170 + 110 * Math.sin(x * .006 + t * .27 + ph) + 40 * Math.sin(x * .031 + t * 2.1 + ph);
            const ray = .55 + .45 * Math.sin(x * .09 + t * 1.6 + ph) * Math.sin(x * .023 - t * .8);
            ctx.globalAlpha = Math.max(0, ray); ctx.drawImage(strip, x, y, 3.2, h);
          }
        });
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      };
    },
    /* heavy snowfall: three depths of flakes, big crystals tumbling in front, gusts of wind */
    frost() {
      // flakes and dots are drawn once into images, then stamped; crystals turn with one transform each
      const S = 96, crystal = document.createElement('canvas'); crystal.width = crystal.height = S;
      { const g = crystal.getContext('2d'), L = S * .42; g.translate(S / 2, S / 2); g.lineCap = 'round';
        for (const [col, w] of [['#FFFFFF', 9], ['#5C8DC0', 4.2]]) { g.strokeStyle = col; g.lineWidth = w;
          for (let k = 0; k < 6; k++) { g.rotate(TAU / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L); g.moveTo(0, -L * .5); g.lineTo(L * .3, -L * .78); g.moveTo(0, -L * .5); g.lineTo(-L * .3, -L * .78); g.stroke(); } } }
      const dot = document.createElement('canvas'); dot.width = dot.height = 32;
      { const g = dot.getContext('2d'); g.fillStyle = '#7FA6CF'; g.beginPath(); g.arc(16, 16, 15, 0, TAU); g.fill();
        const gr = g.createRadialGradient(16, 16, 0, 16, 16, 14); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
      const mk = init => { const z = Math.random(); return { x: rnd(0, W), y: init ? rnd(0, H) : -14, z, vy: 18 + z * 46, r: .8 + z * 3.6, ph: rnd(0, TAU), sw: rnd(10, 30), flake: z > .82, rot: rnd(0, TAU), vr: rnd(-.6, .6) }; };
      const fl = Array.from({ length: Math.min(480, Math.round(W * H / 2600) + 40) }, () => mk(true)).sort((a, b) => a.z - b.z);
      return dt => {
        const gust = Math.sin(t * .23) * 26 + Math.sin(t * .61) * 12;
        for (const f of fl) {
          f.y += f.vy * dt; f.x += gust * (.4 + f.z) * dt; f.rot += f.vr * dt;
          if (f.y > H + 16) Object.assign(f, mk(false));
          if (f.x > W + 20) f.x = -20; if (f.x < -20) f.x = W + 20;
          const x = f.x + Math.sin(t * .8 + f.ph) * f.sw;
          if (f.flake) {
            const sz = f.r * 7.6, c = Math.cos(f.rot) * dpr, s = Math.sin(f.rot) * dpr;
            ctx.globalAlpha = .92; ctx.setTransform(c, s, -s, c, x * dpr, f.y * dpr);
            ctx.drawImage(crystal, -sz / 2, -sz / 2, sz, sz);
          } else {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.globalAlpha = .45 + f.z * .5; ctx.drawImage(dot, x - f.r, f.y - f.r, f.r * 2, f.r * 2);
          }
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1;
      };
    },
    /* paper lanterns drifting up, each glowing warmly and flickering */
    lantern() {
      const halo = sprite(90, 'rgba(255, 160, 60, .55)'), core = sprite(26, 'rgba(255, 236, 170, .95)');
      const mk = init => ({ x: rnd(0, W), y: init ? rnd(0, H) : H + 80, vy: rnd(9, 22), s: rnd(.45, 1.35), ph: rnd(0, TAU), sw: rnd(6, 18), tilt: rnd(-.08, .08) });
      const ls = Array.from({ length: Math.round(W / 95) + 6 }, () => mk(true)).sort((a, b) => a.s - b.s);
      return dt => {
        for (const l of ls) {
          l.y -= l.vy * l.s * dt; if (l.y < -90) Object.assign(l, mk(false));
          const x = l.x + Math.sin(t * .5 + l.ph) * l.sw, w = 17 * l.s, h = 23 * l.s;
          const fl = .82 + .12 * Math.sin(t * 7 + l.ph * 3) + .06 * Math.sin(t * 13 + l.ph);
          const near = Math.min(1, .35 + l.s * .6) * Math.max(0, Math.min(1, (l.y - 70) / 160));   // fade out before reaching the header
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = .55 * fl * near; ctx.drawImage(halo, x - 95 * l.s, l.y - 95 * l.s, 190 * l.s, 190 * l.s);
          ctx.globalCompositeOperation = 'source-over';
          ctx.save(); ctx.translate(x, l.y); ctx.rotate(Math.sin(t * .6 + l.ph) * .06 + l.tilt);
          ctx.globalAlpha = .92 * near;
          const g = ctx.createRadialGradient(0, h * .15, 1, 0, 0, Math.max(w, h) * 1.05);
          g.addColorStop(0, `rgba(255, 230, 150, ${fl})`); g.addColorStop(.45, '#F59A3C'); g.addColorStop(1, '#B8362A');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(120, 30, 15, .35)'; ctx.lineWidth = .9;
          for (const k of [-.55, -.2, .2, .55]) { ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(w * k) + .01, h, 0, 0, TAU); ctx.stroke(); }
          ctx.fillStyle = '#3A1A12'; ctx.fillRect(-w * .5, -h - 2.5 * l.s, w, 3.5 * l.s); ctx.fillRect(-w * .5, h - 1 * l.s, w, 3.5 * l.s);
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .7 * fl * near; ctx.drawImage(core, -13 * l.s, h * .25 - 13 * l.s, 26 * l.s, 26 * l.s);
          ctx.restore(); ctx.globalCompositeOperation = 'source-over';
        }
        ctx.globalAlpha = 1;
      };
    },
    /* a steady blue downpour under heavy clouds: drop-shaped rain, crown splashes on the floor,
       and drops that land and bead up on the chessboard itself */
    rain() {
      const tint = '118, 182, 245';
      const clouds = cloudBank([['58, 74, 102', .6], ['92, 112, 148', .5], ['140, 162, 196', .32]], 18, .2);
      const fs = floorSplash('150, 205, 255');
      const mk = init => ({ x: rnd(-W * .2, W), y: init ? rnd(-H, H) : rnd(-120, -10), v: rnd(620, 900), z: rnd(.45, 1), l: rnd(16, 30) });
      const drops = Array.from({ length: Math.min(420, Math.round(W * H / 4200)) }, () => mk(true));
      const pud = ctx.createLinearGradient(0, H - 70, 0, H); pud.addColorStop(0, 'rgba(118, 182, 245, 0)'); pud.addColorStop(1, 'rgba(118, 182, 245, .16)');
      const fn = dt => {
        const floor = H - 8, wind = .12;
        ctx.globalAlpha = 1; ctx.fillStyle = pud; ctx.fillRect(0, H - 70, W, 70);
        clouds(dt);
        for (const d of drops) {
          d.y += d.v * d.z * dt; d.x += d.v * d.z * wind * dt;
          if (d.y >= floor) { if (Math.random() < .8) fs.hit(d.x, floor - rnd(0, 5), d.z); Object.assign(d, mk(false)); }
        }
        rainShower(drops, wind, tint);
        fs.draw(dt, floor);
        ctx.globalAlpha = 1;
      };
      fn.top = boardRain(7, tint);
      return fn;
    },
    /* a thunderstorm: towering cloud banks lit from inside, forked lightning, wind-driven rain,
       wet trees bending in the gusts, and drops landing on the board */
    thunder() {
      const lit = sprite(260, 'rgba(190, 205, 255, .6)');
      const clouds = cloudLayers([['44, 50, 70', .8], ['78, 88, 118', .66], ['124, 136, 170', .48]], 10, .3);
      const tint = '118, 182, 245';
      const fs = floorSplash('150, 205, 255');
      const mkDrop = init => ({ x: rnd(-W * .3, W), y: init ? rnd(-H, H) : rnd(-60, 0), v: rnd(760, 1050), l: rnd(18, 32), z: rnd(.45, 1) });
      const drops = Array.from({ length: Math.min(420, Math.round(W * H / 4000)) }, () => mkDrop(true));
      // trees: a few recursive silhouettes along the bottom, plus grass
      const grow = (len, depth) => ({ len, ang: depth ? rnd(-.55, .55) : 0, ph: rnd(0, TAU), kids: depth < 4 ? Array.from({ length: depth < 2 ? 2 : 2 + (Math.random() < .35 ? 1 : 0) }, () => grow(len * rnd(.66, .84), depth + 1)) : [], depth });
      const trees = Array.from({ length: Math.max(3, Math.round(W / 260)) }, (_, i) => ({ x: (i + rnd(.15, .85)) * W / Math.max(3, Math.round(W / 260)), h: rnd(.24, .36) * H, root: null, lean: rnd(-.05, .05) }));
      trees.forEach(tr => { tr.root = grow(tr.h * .42, 0); });
      const grass = Array.from({ length: Math.round(W / 6) }, () => ({ x: rnd(0, W), h: rnd(10, 34), ph: rnd(0, TAU) }));
      let bolts = [], flash = 0, sheet = null, next = rnd(1.5, 4), flick = [];
      const fork = (x, y, len, spread) => {
        const pts = [[x, y]], branches = [];
        while (pts.length < len) {
          const [px, py] = pts[pts.length - 1], nx = px + rnd(-spread, spread), ny = py + rnd(16, 34);
          pts.push([nx, ny]);
          if (Math.random() < .18 && pts.length < len - 3) branches.push(fork(nx, ny, 4 + (Math.random() * 7 | 0), spread * .8).pts);
        }
        return { pts, branches };
      };
      const strike = () => { const x = rnd(W * .1, W * .95); bolts.push({ ...fork(x, rnd(-10, H * .12), 14 + (Math.random() * 14 | 0), 34), life: 0, x }); flash = 1; flick = [.07, .16, .26].filter(() => Math.random() < .7); };
      const path = pts => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); };
      // trees are collected into one path per branch thickness plus one for all the leaves, then drawn
      // in a handful of strokes and fills instead of hundreds of separate ones
      const segs = Array.from({ length: 6 }, () => []), leaves = [];
      const branch = (b, x, y, ang, wind) => {
        const sway = Math.sin(t * (1.5 + b.depth * .35) + b.ph) * (.03 + b.depth * .025) * (1 + wind) + wind * .05 * (b.depth + 1);
        const a = ang + b.ang + sway, x2 = x + Math.sin(a) * b.len, y2 = y - Math.cos(a) * b.len;
        segs[Math.min(5, b.depth)].push(x, y, x2, y2);
        if (!b.kids.length) leaves.push(x2, y2, b.ph);
        for (const k of b.kids) branch(k, x2, y2, a, wind);
      };
      const drawTrees = (wind, f) => {
        segs.forEach(l => { l.length = 0; }); leaves.length = 0;
        for (const tr of trees) branch(tr.root, tr.x, H + 2, tr.lean, wind);
        ctx.globalAlpha = 1; ctx.strokeStyle = '#1A2A22'; ctx.lineCap = 'round';
        segs.forEach((l, d) => {
          if (!l.length) return;
          ctx.lineWidth = Math.max(1, 7 - d * 1.35); ctx.beginPath();
          for (let i = 0; i < l.length; i += 4) { ctx.moveTo(l[i], l[i + 1]); ctx.lineTo(l[i + 2], l[i + 3]); }
          ctx.stroke();
        });
        ctx.globalAlpha = .95; ctx.fillStyle = '#1C3026'; ctx.beginPath();
        for (let i = 0; i < leaves.length; i += 3) {
          const x = leaves[i], y = leaves[i + 1], ph = leaves[i + 2];
          for (let k = 0; k < 2; k++) { const cx = x + Math.sin(ph + k * 2) * 10, cy = y + Math.cos(ph + k) * 7, r = 15 + k * 6; ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, TAU); }
        }
        ctx.fill();
        ctx.globalAlpha = .35 + f * .5; ctx.fillStyle = f > .05 ? '#9FB4D8' : '#5E7F8E'; ctx.beginPath();
        for (let i = 0; i < leaves.length; i += 3) { const x = leaves[i] - 5, y = leaves[i + 1] - 8; ctx.moveTo(x + 2.2, y); ctx.arc(x, y, 2.2, 0, TAU); }
        ctx.fill(); ctx.globalAlpha = 1;
      };
      const sky = ctx.createLinearGradient(0, 0, 0, H * .6);
      sky.addColorStop(0, 'rgba(6, 8, 14, .6)'); sky.addColorStop(1, 'rgba(6, 8, 14, 0)');
      const fn = dt => {
        next -= dt;
        if (next <= 0) { if (Math.random() < .3) sheet = { x: rnd(0, W), life: 0 }; else strike(); next = rnd(2.5, 6); }
        ctx.globalAlpha = 1; ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H * .6);
        let f = flash;
        const lastB = bolts[bolts.length - 1];
        for (const at of flick) if (lastB && Math.abs(lastB.life - at) < .035) f = Math.max(f, .8);
        if (f > 0) { ctx.globalAlpha = f * .28; ctx.fillStyle = '#D8E2FF'; ctx.fillRect(0, 0, W, H); }
        flash = Math.max(0, flash - dt * 2.4);
        const glowX = lastB ? lastB.x : sheet ? sheet.x : -999;
        const glowA = Math.max(f, sheet ? Math.max(0, 1 - sheet.life / .7) * (.6 + .4 * Math.sin(sheet.life * 60)) : 0);
        drawCloudLayers(clouds, dt);
        // the clouds light up from inside around the lightning
        if (glowA > .02) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = glowA * .7; ctx.drawImage(lit, glowX - 520, -300, 1040, H * .3 + 520); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
        if (sheet) { sheet.life += dt; if (sheet.life > .7) sheet = null; }
        for (let i = bolts.length - 1; i >= 0; i--) {
          const b = bolts[i]; b.life += dt;
          let a = b.life < .06 ? 1 : Math.max(0, 1 - (b.life - .06) / .5);
          for (const at of flick) if (Math.abs(b.life - at) < .035) a = 1;
          if (b.life > .6) { bolts.splice(i, 1); continue; }
          ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgb(120, 150, 255)';
          ctx.globalAlpha = .14 * a; ctx.lineWidth = 16; path(b.pts);
          ctx.globalAlpha = .28 * a; ctx.lineWidth = 7; path(b.pts); b.branches.forEach(p => { ctx.lineWidth = 4; path(p); });
          ctx.strokeStyle = '#FFFBEA'; ctx.globalAlpha = a; ctx.lineWidth = 2.6; path(b.pts);
          ctx.globalAlpha = .8 * a; ctx.lineWidth = 1.2; b.branches.forEach(path);
          ctx.globalCompositeOperation = 'source-over';
        }
        const wind = .22 + Math.sin(t * .4) * .08 + Math.max(0, Math.sin(t * .17)) * .25;   // bends the trees
        const rainWind = .2 + Math.sin(t * .4) * .04 + Math.max(0, Math.sin(t * .17)) * .06;   // the wind pushes the rain to the right, harder in gusts
        const floor = H - 6;
        for (const d of drops) {
          d.y += d.v * d.z * dt; d.x += d.v * d.z * rainWind * dt;
          if (d.y > floor) { if (Math.random() < .18) fs.hit(d.x, floor - rnd(0, 4), d.z); Object.assign(d, mkDrop(false)); }
        }
        rainShower(drops, rainWind, tint);
        // wet trees and grass bending in the wind
        ctx.strokeStyle = '#1A2A22'; ctx.lineCap = 'round';
        drawTrees(wind * 2.2, f);
        ctx.fillStyle = '#16241D'; ctx.globalAlpha = 1; ctx.fillRect(0, H - 8, W, 8); ctx.strokeStyle = '#22382C';
        ctx.lineWidth = 1.6; ctx.beginPath();
        for (const g of grass) { const bend = (Math.sin(t * 2.1 + g.ph) * .25 + wind * 1.4) * g.h; ctx.moveTo(g.x, H - 4); ctx.quadraticCurveTo(g.x + bend * .3, H - g.h * .6, g.x + bend, H - g.h); }
        ctx.stroke();
        fs.draw(dt, floor);
        ctx.globalAlpha = 1;
      };
      fn.top = boardRain(14, tint);
      return fn;
    },
    /* a workshop wall: riveted, rust-streaked steel plates, a slow sheen, and grinder sparks
       showering down every second or two */
    metal() {
      const glint = sprite(8, 'rgba(255, 190, 110, .95)'), ember = sprite(40, 'rgba(255, 120, 40, .35)');
      const P = W < 860 ? 150 : 230;
      const plates = [];
      for (let y = 0; y < H + P; y += P) for (let x = ((y / P) % 2) * -P / 2; x < W + P; x += P) plates.push({ x, y, rust: Math.random() < .45 ? { u: rnd(.15, .85), w: rnd(.08, .2), h: rnd(.3, .8) } : null });
      const sparks = []; let burst = rnd(.3, .9);
      const rivet = (x, y) => {
        ctx.globalAlpha = .55; ctx.fillStyle = '#0B0908'; ctx.beginPath(); ctx.arc(x + 1, y + 1.5, 4.2, 0, TAU); ctx.fill();
        const g = ctx.createRadialGradient(x - 1.4, y - 1.6, .4, x, y, 4.2); g.addColorStop(0, '#D8D2C6'); g.addColorStop(.5, '#7A7268'); g.addColorStop(1, '#2E2924');
        ctx.globalAlpha = .7; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
      };
      // the plates never move, so draw them once into an offscreen canvas
      const off = document.createElement('canvas'); off.width = W * dpr; off.height = H * dpr;
      const real = ctx; ctx = off.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      {
        ctx.lineWidth = 2;
        for (const p of plates) {
          if (p.rust) {
            // rust weeping down from a rivet: thin uneven streaks that fade out
            const rx = p.x + (p.rust.u < .5 ? 14 : P - 14), top = p.y + 18;
            for (let k = 0; k < 9; k++) {
              const x = rx + rnd(-7, 7), len = P * p.rust.h * rnd(.35, 1), g = ctx.createLinearGradient(0, top, 0, top + len);
              g.addColorStop(0, `rgba(${rnd(130, 170) | 0}, ${rnd(55, 80) | 0}, 22, ${rnd(.25, .5)})`); g.addColorStop(1, 'rgba(150, 70, 25, 0)');
              ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = rnd(1, 3.2); ctx.beginPath(); ctx.moveTo(x, top); ctx.quadraticCurveTo(x + rnd(-4, 4), top + len / 2, x + rnd(-3, 3), top + len); ctx.stroke();
            }
            ctx.lineWidth = 2;
          }
          ctx.globalAlpha = .5; ctx.strokeStyle = '#0A0807'; ctx.strokeRect(p.x + 1, p.y + 1, P - 2, P - 2);
          ctx.globalAlpha = .12; ctx.strokeStyle = '#E8DCC8'; ctx.beginPath(); ctx.moveTo(p.x + 3, p.y + P - 2); ctx.lineTo(p.x + 3, p.y + 3); ctx.lineTo(p.x + P - 2, p.y + 3); ctx.stroke();
          for (const [u, v] of [[14, 14], [P - 14, 14], [14, P - 14], [P - 14, P - 14]]) rivet(p.x + u, p.y + v);
        }
      }
      ctx = real;
      return dt => {
        ctx.globalAlpha = 1; ctx.drawImage(off, 0, 0, W, H);
        const q = (t * .06) % 1.6 - .3, x0 = q * (W + H);
        const sh = ctx.createLinearGradient(x0 - 260, 0, x0 + 260, H * .4);
        sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(.5, 'rgba(240, 225, 200, .06)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = 1; ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
        burst -= dt;
        if (burst <= 0) {
          const sx = rnd(W * .05, W * .97), sy = rnd(H * .04, H * .45), n = 26 + (Math.random() * 30 | 0), dir = Math.random() < .5 ? -1 : 1;
          for (let k = 0; k < n; k++) { const an = -Math.PI / 2 + dir * rnd(.2, 1.4); const v = rnd(160, 480); sparks.push({ x: sx, y: sy, vx: Math.cos(an) * v, vy: Math.sin(an) * v, life: 0, span: rnd(.7, 1.6), bounced: 0 }); }
          sparks.push({ ember: true, x: sx, y: sy, life: 0, span: .5 });
          burst = rnd(.6, 1.8);
        }
        ctx.globalCompositeOperation = 'lighter';
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i]; s.life += dt;
          if (s.life > s.span) { sparks.splice(i, 1); continue; }
          if (s.ember) { ctx.globalAlpha = 1 - s.life / s.span; ctx.drawImage(ember, s.x - 40, s.y - 40); continue; }
          const px = s.x, py = s.y; s.vy += 560 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
          if (s.y > H - 4 && s.vy > 0 && s.bounced < 2) { s.vy *= -.32; s.vx *= .55; s.y = H - 4; s.bounced++; }
          const a = 1 - s.life / s.span;
          ctx.globalAlpha = a; ctx.strokeStyle = `rgba(255, ${150 + 90 * a | 0}, ${60 + 60 * a | 0}, ${a})`; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(s.x, s.y); ctx.stroke();
          ctx.drawImage(glint, s.x - 4, s.y - 4);
        }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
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
    dpr = Math.min(1.25, devicePixelRatio || 1);   // soft backgrounds don't need full screen resolution
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (name) scene = SCENES[name]();
    if (reduced) frame(0);
  }
  function frame(dt) {
    ctx.clearRect(0, 0, W, H); fade = Math.min(1, fade + dt / 1.2); cv.style.opacity = reduced ? 1 : fade;
    if (scene) scene(dt);
    // a second, see-through layer above the page, for weather that lands on the board itself
    if (scene && scene.top) {
      if (!tcv) { tcv = document.createElement('canvas'); tcv.className = 'fx fx-top'; tcv.setAttribute('aria-hidden', 'true'); document.body.appendChild(tcv); tctx = tcv.getContext('2d'); }
      if (tcv.width !== W * dpr || tcv.height !== H * dpr) { tcv.width = W * dpr; tcv.height = H * dpr; tctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
      tcv.hidden = false; tcv.style.opacity = cv.style.opacity;
      tctx.clearRect(0, 0, W, H); scene.top(dt, tctx);
    } else if (tcv) tcv.hidden = true;
  }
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
  /* For checking performance from the console: average milliseconds per frame over n frames. */
  function bench(n = 120) { const t0 = performance.now(); for (let i = 0; i < n; i++) { t += 1 / 60; frame(1 / 60); } return +((performance.now() - t0) / n).toFixed(2); }
  window.FX = { start, bench };
})();
