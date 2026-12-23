// Pliki audio/*.mp3 oraz proste dźwięki syntetyzowane
const SND = (() => {
  const files = ['kot', 'kot-odpowiedz', 'pies', 'gleba', 'owlos', 'szczekasz', 'leziesz', 'serniczek', 'kolano', 'zwezil', 'pchasz', 'dziura', 'gonisz', 'gapicie', 'muzyka'];
  let ctx, out, wind, windG, muted = false, musicSrc; const buf = {};
  function start() {
    if (ctx) { ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume();
    out = ctx.createGain(); out.gain.value = muted ? 0 : 1; out.connect(ctx.destination);
    const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    buf.noise = n; wind = ctx.createBufferSource(); wind.buffer = n; wind.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = .5; windG = ctx.createGain(); windG.gain.value = 0;
    wind.connect(f); f.connect(windG); windG.connect(out); wind.start();
    for (const k of files) fetch('audio/' + k + '.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(a => new Promise((y, z) => ctx.decodeAudioData(a, y, z))).then(b => { buf[k] = b; if (k === 'muzyka') music(); }).catch(() => {});
  }
  function music() { if (musicSrc || !buf.muzyka) return; musicSrc = ctx.createBufferSource(); musicSrc.buffer = buf.muzyka; musicSrc.loop = true; const g = ctx.createGain(); g.gain.value = .26; musicSrc.connect(g); g.connect(out); musicSrc.start(); }
  function play(k, vol = 1, rate = 1) { if (!ctx || !buf[k]) return 0; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[k]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(out); s.start(); return buf[k].duration; }
  function tone(f, t = .12, vol = .2, type = 'sine', when = 0, f2) { if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(), n = ctx.currentTime + when; o.type = type; o.frequency.setValueAtTime(f, n); if (f2) o.frequency.exponentialRampToValueAtTime(f2, n + t); g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(.001, n + t); o.connect(g); g.connect(out); o.start(n); o.stop(n + t); }
  let tick = 0;
  return {
    start, play, tone,
    bell() { for (const w of [0, .13]) { tone(2350, .5, .16, 'sine', w); tone(3710, .35, .08, 'sine', w); } },
    pick(n = 0) { tone(620 + n * 70, .1, .16, 'triangle'); tone(930 + n * 105, .16, .16, 'triangle', .07); },
    good() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .2, .13, 'triangle', i * .08)); },
    thud() { tone(130, .2, .5, 'sine', 0, 45); },
    ride(dt, v, coast, rough) { if (!ctx) return; windG.gain.setTargetAtTime(Math.min(.2, v * v * .0008) + (rough ? .16 : 0), ctx.currentTime, .1); if (coast && v > 1.5) { tick -= dt; if (tick <= 0) { tone(2700, .012, .05, 'square'); tick = .55 / v; } } },
    mute(m) { muted = m; if (out) out.gain.value = m ? 0 : 1; },
    hold(p) { if (ctx) p ? ctx.suspend() : ctx.resume(); }
  };
})();
