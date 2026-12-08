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
      return dt => {
        for (const st of stars) { ctx.globalAlpha = .3 + .5 * (.5 + .5 * Math.sin(t * .9 + st.ph)); ctx.fillStyle = '#E6F4FF'; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = .9 + .1 * Math.sin(t * .3); ctx.drawImage(glow, W * .55 - glow.width / 2, H * .1 - glow.height / 2);
        ctx.globalCompositeOperation = 'lighter';
        curtains.forEach(([c1, c2, yb, ph]) => {
          for (let x = -20; x < W + 20; x += 3) {
            const y = H * yb + Math.sin(x * .0035 + t * .22 + ph) * 60 + Math.sin(x * .009 - t * .35 + ph) * 24;
            const h = 170 + 110 * Math.sin(x * .006 + t * .27 + ph) + 40 * Math.sin(x * .031 + t * 2.1 + ph);
            const ray = .55 + .45 * Math.sin(x * .09 + t * 1.6 + ph) * Math.sin(x * .023 - t * .8);
            const g = ctx.createLinearGradient(0, y, 0, y + h);
            g.addColorStop(0, `rgba(${c2},0)`); g.addColorStop(.25, `rgba(${c2},${.10 * ray})`);
            g.addColorStop(.55, `rgba(${c1},${.30 * ray})`); g.addColorStop(.75, `rgba(${c1},${.12 * ray})`); g.addColorStop(1, `rgba(${c1},0)`);
            ctx.fillStyle = g; ctx.fillRect(x, y, 3.2, h);
          }
        });
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      };
    },
    /* heavy snowfall: three depths of flakes, big crystals tumbling in front, gusts of wind */
    frost() {
      const soft = sprite(8, 'rgba(255, 255, 255, .95)');
      const mk = init => { const z = Math.random(); return { x: rnd(0, W), y: init ? rnd(0, H) : -14, z, vy: 18 + z * 46, r: .8 + z * 3.6, ph: rnd(0, TAU), sw: rnd(10, 30), flake: z > .82, rot: rnd(0, TAU), vr: rnd(-.6, .6) }; };
      const fl = Array.from({ length: Math.round(W * H / 2600) + 40 }, () => mk(true)).sort((a, b) => a.z - b.z);
      return dt => {
        const gust = Math.sin(t * .23) * 26 + Math.sin(t * .61) * 12;
        for (const f of fl) {
          f.y += f.vy * dt; f.x += gust * (.4 + f.z) * dt; f.rot += f.vr * dt;
          if (f.y > H + 16) Object.assign(f, mk(false));
          if (f.x > W + 20) f.x = -20; if (f.x < -20) f.x = W + 20;
          const x = f.x + Math.sin(t * .8 + f.ph) * f.sw;
          if (f.flake) {
            ctx.save(); ctx.translate(x, f.y); ctx.rotate(f.rot); ctx.lineCap = 'round';
            const L = f.r * 3.2;
            for (const [col, w, a] of [['#FFFFFF', 3.2, .9], ['#5C8DC0', 1.5, .95]]) {
              ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = w;
              for (let k = 0; k < 6; k++) { ctx.rotate(TAU / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -L); ctx.moveTo(0, -L * .5); ctx.lineTo(L * .3, -L * .78); ctx.moveTo(0, -L * .5); ctx.lineTo(-L * .3, -L * .78); ctx.stroke(); }
            }
            ctx.restore();
          } else {
            ctx.globalAlpha = .35 + f.z * .5; ctx.fillStyle = '#7FA6CF'; ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, TAU); ctx.fill();
            ctx.globalAlpha = .9; ctx.drawImage(soft, x - f.r * .9, f.y - f.r * .9, f.r * 1.8, f.r * 1.8);
          }
        }
        ctx.globalAlpha = 1;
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
    /* a steady downpour: long bright streaks, and drops that splash and ring on the floor */
    rain() {
      const mk = init => ({ x: rnd(-W * .25, W), y: init ? rnd(-H, H) : rnd(-120, -10), v: rnd(700, 1050), l: rnd(18, 38), a: rnd(.3, .65), z: rnd(.5, 1) });
      const drops = Array.from({ length: Math.round(W * H / 3800) }, () => mk(true));
      const bits = [], rings = [];
      return dt => {
        const floor = H - 6;
        ctx.lineCap = 'round';
        for (const d of drops) {
          d.y += d.v * d.z * dt; d.x += d.v * d.z * .16 * dt;
          if (d.y >= floor) {
            if (Math.random() < .7) {
              rings.push({ x: d.x, y: floor - rnd(0, 4), life: 0, s: d.z });
              for (let k = 0; k < 3 + (Math.random() * 3 | 0); k++) bits.push({ x: d.x, y: floor, vx: rnd(-70, 70) * d.z, vy: -rnd(90, 210) * d.z, life: 0 });
            }
            Object.assign(d, mk(false));
          }
          ctx.globalAlpha = Math.min(1, d.a * d.z * 1.25); ctx.strokeStyle = '#C8E0F2'; ctx.lineWidth = 1.4 * d.z;
          ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * .16 * d.z, d.y - d.l * d.z); ctx.stroke();
        }
        ctx.fillStyle = '#DCEBF6';
        for (let i = bits.length - 1; i >= 0; i--) {
          const b = bits[i]; b.life += dt; b.vy += 600 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.y > floor + 2 || b.life > .8) { bits.splice(i, 1); continue; }
          ctx.globalAlpha = .75 * (1 - b.life / .8); ctx.beginPath(); ctx.arc(b.x, b.y, 1.3, 0, TAU); ctx.fill();
        }
        ctx.strokeStyle = '#A9C8DE'; ctx.lineWidth = 1.2;
        for (let i = rings.length - 1; i >= 0; i--) {
          const r = rings[i]; r.life += dt / .9; if (r.life >= 1) { rings.splice(i, 1); continue; }
          const R = (5 + r.life * 26) * r.s;
          ctx.globalAlpha = .6 * (1 - r.life); ctx.beginPath(); ctx.ellipse(r.x, r.y, R, R * .28, 0, 0, TAU); ctx.stroke();
          if (r.life < .5) { ctx.globalAlpha = .35 * (1 - r.life * 2); ctx.beginPath(); ctx.ellipse(r.x, r.y, R * .5, R * .14, 0, 0, TAU); ctx.stroke(); }
        }
        const g = ctx.createLinearGradient(0, H - 40, 0, H); g.addColorStop(0, 'rgba(169, 200, 222, 0)'); g.addColorStop(1, 'rgba(169, 200, 222, .12)');
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, H - 40, W, 40);
      };
    },
    /* a thunderstorm: a dark rolling cloud bank, wind-driven rain, and forked lightning that
       flickers, lights the clouds from inside and briefly brightens the whole room */
    thunder() {
      const puffDark = sprite(200, 'rgba(52, 60, 84, .6)'), puffMid = sprite(200, 'rgba(92, 104, 138, .42)'), lit = sprite(260, 'rgba(190, 205, 255, .55)');
      const clouds = [];
      for (let layer = 0; layer < 3; layer++) for (let k = 0; k < 12 + layer * 4; k++)
        clouds.push({ layer, x: rnd(-300, W + 100), y: rnd(-80, H * (.16 + layer * .07)), s: rnd(.9, 2.1) - layer * .15, v: 5 + layer * 6 + rnd(0, 5) });
      const mkDrop = init => ({ x: rnd(-W * .3, W), y: init ? rnd(-H, H) : rnd(-60, 0), v: rnd(850, 1250), l: rnd(18, 34), a: rnd(.18, .42) });
      const drops = Array.from({ length: Math.round(W * H / 4200) }, () => mkDrop(true));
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
      const strike = () => {
        const x = rnd(W * .1, W * .95), b = fork(x, rnd(-10, H * .12), 14 + (Math.random() * 14 | 0), 34);
        bolts.push({ ...b, life: 0, x }); flash = 1; flick = [.07, .16, .26].filter(() => Math.random() < .7);
      };
      const path = pts => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); };
      return dt => {
        next -= dt;
        if (next <= 0) {
          if (Math.random() < .3) sheet = { x: rnd(0, W), y: rnd(0, H * .25), life: 0 }; else strike();
          next = rnd(2.5, 6.5);
        }
        // sky darkens toward the top
        const sky = ctx.createLinearGradient(0, 0, 0, H * .6);
        sky.addColorStop(0, 'rgba(8, 10, 18, .55)'); sky.addColorStop(1, 'rgba(8, 10, 18, 0)');
        ctx.globalAlpha = 1; ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H * .6);
        // the room lights up with each flash
        let f = flash;
        for (const at of flick) { const b = bolts[bolts.length - 1]; if (b && Math.abs(b.life - at) < .035) f = Math.max(f, .8); }
        if (f > 0) { ctx.globalAlpha = f * .28; ctx.fillStyle = '#D8E2FF'; ctx.fillRect(0, 0, W, H); }
        flash = Math.max(0, flash - dt * 2.4);
        // clouds, lit from inside near the lightning
        const glowX = bolts.length ? bolts[bolts.length - 1].x : sheet ? sheet.x : -999;
        const glowA = Math.max(f, sheet ? Math.max(0, 1 - sheet.life / .7) * (.6 + .4 * Math.sin(sheet.life * 60)) : 0);
        for (const c of clouds) {
          c.x += c.v * dt; if (c.x > W + 300) { c.x = -400; c.y = rnd(-80, H * (.16 + c.layer * .07)); }
          const sz = 200 * c.s;
          ctx.globalAlpha = .95; ctx.drawImage(c.layer === 2 ? puffMid : puffDark, c.x - sz, c.y - sz, sz * 2, sz * 2);
          if (glowA > .02) {
            const d = Math.abs(c.x - glowX);
            if (d < 420) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = glowA * (1 - d / 420) * .55; ctx.drawImage(lit, c.x - sz * 1.1, c.y - sz * 1.1, sz * 2.2, sz * 2.2); ctx.globalCompositeOperation = 'source-over'; }
          }
        }
        if (sheet) { sheet.life += dt; if (sheet.life > .7) sheet = null; }
        // wind-driven rain
        const wind = .22 + Math.sin(t * .4) * .08;
        ctx.strokeStyle = '#AFC0DE'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
        for (const d of drops) {
          d.y += d.v * dt; d.x += d.v * wind * dt; if (d.y > H) Object.assign(d, mkDrop(false));
          ctx.globalAlpha = d.a + f * .3; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * wind, d.y - d.l); ctx.stroke();
        }
        // the bolts: a wide blue glow, then a white-hot core
        for (let i = bolts.length - 1; i >= 0; i--) {
          const b = bolts[i]; b.life += dt;
          let a = b.life < .06 ? 1 : Math.max(0, 1 - (b.life - .06) / .5);
          for (const at of flick) if (Math.abs(b.life - at) < .035) a = 1;
          if (b.life > .6) { bolts.splice(i, 1); continue; }
          ctx.lineJoin = 'round'; ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgb(120, 150, 255)';
          ctx.globalAlpha = .14 * a; ctx.lineWidth = 16; path(b.pts);
          ctx.globalAlpha = .28 * a; ctx.lineWidth = 7; path(b.pts); b.branches.forEach(p => { ctx.lineWidth = 4; path(p); });
          ctx.strokeStyle = '#FFFBEA'; ctx.globalAlpha = a; ctx.lineWidth = 2.6; path(b.pts);
          ctx.globalAlpha = .8 * a; ctx.lineWidth = 1.2; b.branches.forEach(path);
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.globalAlpha = 1;
      };
    },
    /* brushed steel: a slow sheen sweeping across, and sparks showering from a grinder */
    metal() {
      const glint = sprite(8, 'rgba(255, 190, 110, .95)');
      const sparks = []; let burst = rnd(1, 3), sx = W * .85, sy = H * .12;
      return dt => {
        const p = (t * .07) % 1.6 - .3, x0 = p * (W + H);
        const g = ctx.createLinearGradient(x0 - 220, 0, x0 + 220, H * .35);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(220, 230, 240, .07)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(200, 210, 220, .035)'; ctx.lineWidth = 1;
        for (let y = 0; y < H; y += 3) { ctx.beginPath(); ctx.moveTo(0, y + .5); ctx.lineTo(W, y + .5); ctx.stroke(); }
        burst -= dt;
        if (burst <= 0) { sx = rnd(W * .55, W * .97); sy = rnd(H * .05, H * .35); burst = rnd(2.5, 5.5); for (let k = 0; k < 34; k++) { const an = rnd(-2.6, -.4); const v = rnd(140, 420); sparks.push({ x: sx, y: sy, vx: Math.cos(an) * v, vy: Math.sin(an) * v, life: 0, span: rnd(.6, 1.4) }); } }
        ctx.globalCompositeOperation = 'lighter';
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i]; s.life += dt; if (s.life > s.span || s.y > H + 10) { sparks.splice(i, 1); continue; }
          const px = s.x, py = s.y; s.vy += 520 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
          if (s.y > H - 4 && s.vy > 0) { s.vy *= -.35; s.vx *= .6; s.y = H - 4; }
          const a = 1 - s.life / s.span;
          ctx.globalAlpha = a; ctx.strokeStyle = `rgba(255, ${170 + 60 * a | 0}, 90, ${a})`; ctx.lineWidth = 1.4;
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
