/* TheoryBookChess sounds: soft, close-up wooden sounds made with Web Audio (no audio files).
   Every sound is built from a short filtered noise "tick" (the wood) and a low sine "body",
   with tiny random variations so no two moves sound exactly alike. */
(function () {
  let ctx = null, out = null, noiseBuf = null;
  const KEY = 'tbc-mute';
  const muted = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // warm, close room: gentle low-pass, a touch of compression and a short soft reverb
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 5200; tone.Q.value = .3;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = .002; comp.release.value = .12;
    const master = ctx.createGain(); master.gain.value = .9;
    const verb = ctx.createConvolver(), wet = ctx.createGain(); wet.gain.value = .14;
    const len = Math.floor(ctx.sampleRate * .32), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    verb.buffer = ir;
    out = ctx.createGain();
    out.connect(tone); tone.connect(comp); comp.connect(master); master.connect(ctx.destination);
    out.connect(verb); verb.connect(wet); wet.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = last * .6 + w * .4; d[i] = last * 1.6; } // slightly soft (pinkish) noise
    return ctx;
  }
  // Browsers only allow sound after a click or key press: wake the audio up on the first one.
  const wake = () => { if (muted()) return; init(); if (ctx && ctx.state === 'suspended') ctx.resume(); };
  addEventListener('pointerdown', wake, { passive: true });
  addEventListener('keydown', wake, { passive: true });

  const vary = (x, p = .05) => x * (1 + (Math.random() * 2 - 1) * p);
  const ready = () => !muted() && init() && ctx.state === 'running';

  /* one wooden contact: a filtered noise tick + a short pitched body */
  function knock({ t = 0, freq = 950, q = 4.5, len = .07, gain = .5, body = 150, bodyGain = .32, bodyLen = .11, air = 0 }) {
    const now = ctx.currentTime + t;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2800 + air;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(gain, now + .0015); g.gain.exponentialRampToValueAtTime(.0008, now + len);
    src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(out);
    src.start(now, Math.random() * .5); src.stop(now + len + .03);
    if (bodyGain > 0) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(body * 1.7, now); o.frequency.exponentialRampToValueAtTime(body, now + .025);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0, now); og.gain.linearRampToValueAtTime(bodyGain, now + .003); og.gain.exponentialRampToValueAtTime(.0008, now + bodyLen);
      o.connect(og); og.connect(out); o.start(now); o.stop(now + bodyLen + .03);
    }
  }
  /* a soft bell partial, for feedback chimes */
  function bell(t, f, gain = .07, len = .9) {
    const now = ctx.currentTime + t;
    [[1, 1], [2.01, .35], [3.02, .12]].forEach(([m, a]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * m;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(gain * a, now + .006); g.gain.exponentialRampToValueAtTime(.0005, now + len / m);
      o.connect(g); g.connect(out); o.start(now); o.stop(now + len + .05);
    });
  }

  const SFX = {
    /* a piece set down on a wooden board: soft tap with a warm thud */
    move() { if (!ready()) return; knock({ freq: vary(900), q: vary(4.5, .2), len: .07, gain: .8, body: vary(145), bodyGain: .55, bodyLen: .12 }); },
    /* a capture: the taken piece clicks, the capturing piece lands, then a tiny rattle */
    capture() {
      if (!ready()) return;
      knock({ freq: vary(1700), q: 6, len: .035, gain: .3, body: vary(260), bodyGain: .12, bodyLen: .05, air: 1800 });
      knock({ t: .05, freq: vary(980), q: 4, len: .08, gain: .5, body: vary(135), bodyGain: .36, bodyLen: .13 });
      for (let i = 0; i < 3; i++) knock({ t: .09 + i * .022 + Math.random() * .012, freq: vary(2600, .25), q: 9, len: .022, gain: .07 - i * .015, bodyGain: 0, air: 2400 });
    },
    castle() { if (!ready()) return; knock({ freq: vary(880), len: .06, gain: .7, body: vary(140), bodyGain: .45 }); knock({ t: .12, freq: vary(1020), len: .07, gain: .8, body: vary(155), bodyGain: .55 }); },
    check() { if (!ready()) return; bell(.04, 1046, .045, .6); },
    correct() { if (!ready()) return; bell(.06, 784, .06, .9); bell(.16, 1175, .055, 1.1); },
    wrong() { if (!ready()) return; knock({ freq: 420, q: 2, len: .1, gain: .25, body: 110, bodyGain: .32, bodyLen: .18 }); knock({ t: .13, freq: 380, q: 2, len: .1, gain: .2, body: 92, bodyGain: .28, bodyLen: .2 }); },
    done() { if (!ready()) return; bell(.05, 659, .05, 1.2); bell(.15, 988, .05, 1.2); bell(.27, 1319, .045, 1.5); },
    tick() { if (!ready()) return; knock({ freq: 2200, q: 8, len: .02, gain: .1, bodyGain: 0, air: 2000 }); },
    get muted() { return muted(); },
    setMuted(v) { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {} if (!v) { wake(); } }
  };
  window.SFX = SFX;
})();
