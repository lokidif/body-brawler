// Zoombrawl sound: a small chiptune engine on WebAudio. Every note and every effect is synthesized, no files.
// Music: a pulse-wave lead with a short echo (the 16-bit touch), a thin 12.5% pulse arpeggio, a triangle bass and a
// noise drum kit, run by a step sequencer. Effects are built from the same parts: blips, crunches, zaps, static.
// Levels: 2 music and effects, 1 effects only, 0 off (kept in localStorage).

const KEY = 'zb.sound', MUSIC = 0.38, SFX = 0.62;
let ctx = null, out, musicBus, sfxBus, echoIn, noise, waves = {}, level = 2;
try { const v = localStorage.getItem(KEY); if (v !== null && !isNaN(+v)) level = Math.max(0, Math.min(2, +v)); } catch (e) { /* private mode */ }

export const getLevel = () => level;
export function cycle() {
  level = (level + 2) % 3;
  try { localStorage.setItem(KEY, level); } catch (e) { /* private mode */ }
  apply(); return level;
}
function apply() {
  if (!ctx) return;
  musicBus.gain.setTargetAtTime(level === 2 ? MUSIC : 0, ctx.currentTime, 0.08);
  sfxBus.gain.setTargetAtTime(level ? SFX : 0, ctx.currentTime, 0.03);
}

// browsers only allow sound after a tap or key press: call this from one
export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.15;
    comp.connect(ctx.destination);
    out = gain(0.9, comp); musicBus = gain(0, out); sfxBus = gain(0, out);
    echoIn = ctx.createGain();                        // slap-back echo on the lead, a little darker each time
    const dl = ctx.createDelay(1), lp = ctx.createBiquadFilter(), fb = gain(0.3), wet = gain(0.38, musicBus);
    dl.delayTime.value = 0.2; lp.type = 'lowpass'; lp.frequency.value = 2400;
    echoIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet);
    // gritty noise: each random value is held for a few samples, like an 8-bit noise channel
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0, v = 0; i < d.length; i++) { if (i % 3 === 0) v = Math.random() * 2 - 1; d[i] = v; }
    waves = { p12: pulse(0.125), p25: pulse(0.25), p50: pulse(0.5) };
    apply();
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else ctx.resume(); });
    setInterval(pump, 25);
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
}

function gain(v, to) { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
// a pulse wave with the given duty cycle, from its Fourier series
function pulse(duty) {
  const n = 48, re = new Float32Array(n), im = new Float32Array(n);
  for (let k = 1; k < n; k++) { re[k] = Math.sin(2 * Math.PI * k * duty) / (Math.PI * k); im[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (Math.PI * k); }
  return ctx.createPeriodicWave(re, im);
}
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
function midi(tok) {                                  // 'C#5', 'Bb3'
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(tok);
  if (!m) return null;
  return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus: [0, 5, 7], 5: [0, 7, 12], dim: [0, 3, 6] };
function chord(tok) {                                 // 'Am', 'F', 'B7', 'Bb', 'A5' -> root semitone and intervals
  const m = /^([A-G])([#b]?)(.*)$/.exec(tok);
  return { root: SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0), iv: QUAL[m[3]] || QUAL[''] };
}

// ---------- the voices ----------
// one oscillator note: o.f1 slides the pitch, o.arp steps through frequencies, o.vib adds vibrato, o.send feeds the echo
function tone(bus, type, f0, t, dur, vol, o = {}) {
  const osc = ctx.createOscillator(), g = ctx.createGain();
  if (waves[type]) osc.setPeriodicWave(waves[type]); else osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.slide ?? dur));
  if (o.arp) for (let i = 0; i * o.rate < dur; i++) osc.frequency.setValueAtTime(o.arp[i % o.arp.length], t + i * o.rate);
  const a = o.a ?? 0.004, r = o.r ?? 0.04;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a);
  if (o.dec) g.gain.setTargetAtTime(vol * (o.sus ?? 0.5), t + a, o.dec);
  g.gain.setTargetAtTime(0.0001, t + Math.max(a, dur), r / 4);
  osc.connect(g); g.connect(bus); if (o.send) g.connect(o.send);
  if (o.vib) {
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = o.vibHz || 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f0 * o.vib, t + Math.min(dur, 0.3));
    l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dur + r + 0.05);
  }
  osc.start(t); osc.stop(t + dur + r + 0.05);
}
function hiss(bus, t, dur, vol, o = {}) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise; src.loop = true;
  f.type = o.type || 'highpass'; f.frequency.setValueAtTime(o.f0 || 1000, t); f.Q.value = o.q ?? 0.7;
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.a ?? 0.002));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(bus);
  src.start(t, Math.random() * 0.9); src.stop(t + dur + 0.05);
}

// ---------- music ----------
const DRUM = {
  k: t => { tone(musicBus, 'sine', 160, t, 0.11, 0.85, { f1: 42, slide: 0.09, r: 0.05 }); hiss(musicBus, t, 0.018, 0.2, { type: 'lowpass', f0: 3500 }); },
  s: t => { hiss(musicBus, t, 0.13, 0.36, { type: 'highpass', f0: 1500 }); tone(musicBus, 'triangle', 240, t, 0.05, 0.35, { f1: 150 }); },
  h: t => hiss(musicBus, t, 0.028, 0.12, { type: 'highpass', f0: 7500 }),
  o: t => hiss(musicBus, t, 0.14, 0.11, { type: 'highpass', f0: 6500 }),
  c: t => hiss(musicBus, t, 0.9, 0.17, { type: 'highpass', f0: 4800 }),
  t: t => tone(musicBus, 'triangle', 170, t, 0.16, 0.6, { f1: 80, r: 0.06 }),   // low tom, the taiko of the shrine
  u: t => tone(musicBus, 'triangle', 260, t, 0.12, 0.5, { f1: 130, r: 0.05 }),  // high tom
};
// bass lines from the bar's chord: R root, O octave up, F fifth, '.' hold, '-' rest
const BASS = {
  drive: 'R . O . R . O . R . O . R . O .',
  pump:  'R . R . R . R . R . R . R . R .',
  half:  'R . . . . . . . F . . . R . . .',
  walk:  'R . . R . . F . . O . . F . R .',
  synco: 'R . . R . . R . - . R . O . F .',
  hit:   'R . . . . . . . . . . . . . . .',
};
const toks = s => s.trim().split(/\s+/);
const lineBars = s => s.split('|').map(toks);

// a song: bpm; parts with chords (one per bar), lead bars, a one-bar drum loop (or one per bar) and a bass style;
// order: the parts to play; loop: where it starts again (null = play once)
const SONGS = {
  menu: { bpm: 96, lead: 'p25', leadVol: 0.12, arp: 0.045, loop: 1, order: 'IABAB', parts: {
    I: { ch: 'Am F C G', bass: 'drive', drum: 'k . . . s . . . k . k . s . . .' },
    A: { ch: 'Am F C G', bass: 'drive', drum: 'k . h . s . h . k . k . s . h .', lead:
      'E5 . . . C5 . . . A4 . . . B4 . C5 . | A4 . . . . . . . F4 . G4 . A4 . C5 . | G5 . . . E5 . . . C5 . . . D5 . E5 . | D5 . . . . . . . B4 . . . - . . .' },
    B: { ch: 'Am F C G', bass: 'drive', drum: 'k . h . s . h . k . k . s . h h', lead:
      'E5 . . . A5 . . . G5 . E5 . D5 . C5 . | C5 . . . A4 . . . F4 . A4 . C5 . F5 . | E5 . . . . . G5 . . . E5 . C5 . . . | D5 . . . B4 . . . G4 . . . - . . .' },
  } },
  street: { bpm: 140, lead: 'p25', leadVol: 0.12, arp: 0.04, loop: 1, order: ['I', 'A', 'A2', 'B', 'B', 'A', 'A2'], parts: {
    I: { ch: 'Dm Bb C A', bass: 'drive', drum: ['k . h . s . h . k . h . s . h .', 'k . h . s . h . k . h . s . h .', 'k . h . s . h . k . h . s . h .', 'k . s . s . s . s s s s s s s s'] },
    A: { ch: 'Dm Bb C A', bass: 'drive', drum: 'k . h k s . h . k . h k s . h h', lead:
      'D5 . . F5 . . A5 . G5 . F5 . E5 . D5 . | F5 . . D5 . . Bb4 . . . C5 . D5 . F5 . | E5 . . G5 . . C6 . Bb5 . A5 . G5 . E5 . | A5 . . . . . G5 . F5 . E5 . C#5 . E5 .' },
    A2: { ch: 'Dm Bb C A', bass: 'drive', drum: 'k . h k s . h . k . h k s . h h', lead:
      'D5 . . F5 . . A5 . G5 . F5 . E5 . D5 . | F5 . . D5 . . Bb4 . . . C5 . D5 . F5 . | E5 . . G5 . . C6 . Bb5 . A5 . G5 . E5 . | A5 . . . C#6 . . . E6 . . . - . . .' },
    B: { ch: 'Gm Dm Bb A', bass: 'synco', drum: 'k . h . s . h k . k h . s . h .', lead:
      'G5 . . . Bb5 . . . A5 . G5 . F5 . D5 . | F5 . . . A5 . . . D6 . . . C6 . A5 . | Bb5 . . . A5 . . . G5 . . . F5 . D5 . | E5 . . . C#5 . . . A4 . . . - . . .' },
  } },
  roof: { bpm: 128, lead: 'p50', leadVol: 0.1, arp: 0.035, loop: 1, order: ['I', 'A', 'A2', 'B', 'A2'], parts: {
    I: { ch: 'Em C D B7', bass: 'synco', drum: 'k . h . . . h . s . h . . k h .' },
    A: { ch: 'Em C D B7', bass: 'synco', drum: 'k . h . . . h . s . h . . k h .', lead:
      'B4 . . . . . E5 . . . G5 . . . F#5 . | E5 . . . . . . . G4 . . . C5 . D5 . | F#5 . . . . . A5 . . . F#5 . . . D5 . | D#5 . . . . . . . B4 . . . F#5 . . .' },
    A2: { ch: 'Em C D B7', bass: 'synco', drum: 'k . h . . . h . s . h . . k h h', lead:
      'B4 . . . . . E5 . . . G5 . . . F#5 . | E5 . . . . . . . G4 . . . C5 . D5 . | F#5 . . . . . A5 . . . F#5 . . . D5 . | D#5 . . . F#5 . . . A5 . . . B5 . . .' },
    B: { ch: 'Am Em C B7', bass: 'half', drum: 'k . h . s . h . k . h . s . h h', lead:
      'C6 . . . B5 . . . A5 . . . E5 . . . | G5 . . . F#5 . . . E5 . . . B4 . . . | C5 . . . E5 . . . G5 . . . B5 . A5 . | B5 . . . . . . . - . . . . . . .' },
  } },
  market: { bpm: 150, lead: 'p25', leadVol: 0.11, arp: 0.04, loop: 1, order: ['I', 'A', 'A', 'B', 'A'], parts: {
    I: { ch: 'Gm Eb F D', bass: 'walk', drum: 'k h s h k h s h k h s h k k s h' },
    A: { ch: 'Gm Eb F D', bass: 'walk', drum: 'k h s h k h s h k h s h k k s h', lead:
      'G5 . Bb5 . D6 . Bb5 . A5 . G5 . F5 . G5 . | G5 . . . Eb5 . . . Bb4 . . . Eb5 . G5 . | A5 . C6 . A5 . F5 . G5 . A5 . Bb5 . C6 . | D6 . . . . . C6 . Bb5 . A5 . F#5 . . .' },
    B: { ch: 'Cm Gm Eb D', bass: 'pump', drum: 'k h s h k h s h k h s h k h s o', lead:
      'Eb6 . . . D6 . C6 . . . G5 . . . Eb5 . | D5 . . . G5 . Bb5 . . . D6 . . . G5 . | G5 . . . Bb5 . G5 . Eb5 . . . G5 . Bb5 . | A5 . . . F#5 . . . D5 . . . - . . .' },
  } },
  sakura: { bpm: 118, lead: 'p50', leadVol: 0.1, arp: 0.03, pluck: true, loop: 1, order: 'IABAB', parts: {
    I: { ch: 'A5 Bb Dm E5', bass: 'half', drum: 't . . . k . . t . . t . k . . .' },
    A: { ch: 'A5 Bb Dm E5', bass: 'half', drum: 't . . . k . . t . . t . k . u .', lead:
      'A5 . . . . . Bb5 . A5 . . . E5 . . . | F5 . . . . . E5 . D5 . . . . . . . | D5 . . . F5 . . . A5 . . . Bb5 . A5 . | E5 . . . . . . . . . . . - . . .' },
    B: { ch: 'A5 Bb Dm E5', bass: 'half', drum: 't . h . k . h t . . t h k . u .', lead:
      'E6 . . . . . D6 . . . Bb5 . A5 . . . | F5 . . . A5 . . . Bb5 . . . D6 . . . | A5 . . . . . F5 . E5 . . . D5 . . . | E5 . . . F5 . . . E5 . . . . . . .' },
  } },
  win: { bpm: 168, lead: 'p25', leadVol: 0.14, arp: 0.04, loop: null, order: 'W', parts: {
    W: { ch: 'C G C', bass: 'hit', drum: ['k . . . s . . . k . k . s . s s', 'k . . . s . . . k . k . s s s s', 'c . . . . . . . . . . . . . . .'], lead:
      'C5 . E5 . G5 . C6 . . . G5 . C6 . . . | D6 . . . B5 . . . G5 . B5 . D6 . . . | E6 . . . . . . . . . . . . . . .' },
  } },
  lose: { bpm: 112, lead: 'p50', leadVol: 0.12, arp: 0, loop: null, order: 'L', parts: {
    L: { ch: 'Am Am', bass: 'hit', drum: ['- . . . . . . . . . . . . . . .', 'k . . . . . . . . . . . . . . .'], lead:
      'E5 . . . D#5 . . . D5 . . . C#5 . . . | C5 . . . . . . . A4 . . . . . . .' },
  } },
};

// turn a song into one list of steps, each with what starts on it
function compile(song) {
  const order = typeof song.order === 'string' ? [...song.order] : song.order, steps = [];
  let loopAt = 0;
  order.forEach((name, pi) => {
    const p = song.parts[name], chords = toks(p.ch), lead = p.lead ? lineBars(p.lead) : null;
    if (pi === song.loop) loopAt = steps.length;
    chords.forEach((cn, b) => {
      const c = chord(cn), bass = toks(BASS[p.bass] || BASS.drive), drum = toks(Array.isArray(p.drum) ? p.drum[b] : p.drum);
      const lb = lead ? lead[b] : null;
      for (let i = 0; i < 16; i++) {
        const ev = [];
        if (i === 0 && song.arp) ev.push({ v: 'arp', c, len: 16 });
        const bt = bass[i];
        if (bt && bt !== '.' && bt !== '-') {
          let len = 1; while (i + len < 16 && bass[i + len] === '.') len++;
          const m = 36 + c.root + (bt === 'O' ? 12 : bt === 'F' ? 7 : 0);
          ev.push({ v: 'bass', f: hz(m), len });
        }
        const dt = drum[i];
        if (dt && DRUM[dt]) ev.push({ v: 'drum', d: dt });
        const lt = lb && lb[i];
        if (lt && lt !== '.' && lt !== '-') {
          let len = 1; while (i + len < 16 && lb[i + len] === '.') len++;
          const m = midi(lt);
          if (m !== null) ev.push({ v: 'lead', f: hz(m), len });
        }
        steps.push(ev);
      }
    });
  });
  return { song, steps, loopAt, dt: 60 / song.bpm / 4 };
}
const compiled = {};
let cur = null, curName = null, idx = 0, next = 0;
export function music(name) {
  if (name === curName) return;
  curName = name;
  if (!name || !SONGS[name]) { cur = null; return; }
  cur = compiled[name] ||= compile(SONGS[name]);
  idx = 0; next = ctx ? ctx.currentTime + 0.06 : 0;
}
function pump() {                                     // schedule what falls in the next fraction of a second
  if (!ctx || !cur || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (next < now - 0.2) next = now + 0.02;           // came back from a pause: do not rush through what was missed
  while (next < now + 0.14) {
    if (idx >= cur.steps.length) {
      if (cur.song.loop === null) { cur = null; return; }
      idx = cur.loopAt;
    }
    if (level === 2) playStep(cur.steps[idx], next, cur);
    idx++; next += cur.dt;
  }
}
function playStep(evs, t, c) {
  const s = c.song, dt = c.dt;
  for (const e of evs) {
    if (e.v === 'drum') DRUM[e.d](t);
    else if (e.v === 'bass') tone(musicBus, 'triangle', e.f, t, e.len * dt * 0.9, 0.42, { r: 0.03 });
    else if (e.v === 'lead') tone(musicBus, s.lead, e.f, t, e.len * dt * (s.pluck ? 0.8 : 0.94), s.leadVol,
      { send: echoIn, vib: e.len >= 4 ? 0.012 : 0, dec: s.pluck ? 0.12 : 0.25, sus: s.pluck ? 0.25 : 0.65, r: 0.05 });
    else if (e.v === 'arp') {                          // the chord as a fast arpeggio for the whole bar
      const base = 60 + e.c.root, fs = e.c.iv.map(i => hz(base + i));
      tone(musicBus, 'p12', fs[0], t, e.len * dt * 0.98, s.arp, { arp: fs, rate: dt / 3, r: 0.02 });
    }
  }
}

export const debug = () => ({ state: ctx?.state, song: curName, step: idx, level });

// ---------- effects ----------
const pick = a => a[Math.random() * a.length | 0];
const FIRE = {
  nova:    t => tone(sfxBus, 'p25', 900, t, 0.14, 0.16, { arp: [900, 1350, 1800, 2400], rate: 0.03 }),         // data shard
  hollis:  t => { hiss(sfxBus, t, 0.06, 0.3, { type: 'bandpass', f0: 3000, f1: 900, q: 2 }); tone(sfxBus, 'sawtooth', 1400, t, 0.12, 0.1, { f1: 300 }); },  // crossbow
  rix:     t => { tone(sfxBus, 'triangle', 220, t, 0.25, 0.5, { f1: 55 }); hiss(sfxBus, t, 0.22, 0.25, { type: 'lowpass', f0: 1800, f1: 200 }); },  // shockwave
  luxe:    t => tone(sfxBus, 'sine', 700, t, 0.35, 0.22, { vib: 0.25, vibHz: 18, f1: 1100 }),                   // sonic ring
  kruemel: t => { hiss(sfxBus, t, 0.3, 0.3, { type: 'bandpass', f0: 600, f1: 2400, q: 3 }); tone(sfxBus, 'p50', 120, t, 0.3, 0.12, { f1: 380 }); },  // suction whirr
  oma:     t => { hiss(sfxBus, t, 0.35, 0.22, { type: 'highpass', f0: 3000 }); tone(sfxBus, 'triangle', 600, t, 0.08, 0.3, { f1: 900 }); },  // sizzle and a flung dumpling
  kanal:   t => { hiss(sfxBus, t, 0.28, 0.3, { type: 'bandpass', f0: 2000, q: 0.5 }); tone(sfxBus, 'p12', 1600, t, 0.28, 0.1, { arp: [1600, 400, 2400, 800], rate: 0.025 }); },  // TV static
  regent:  t => { tone(sfxBus, 'sawtooth', 300, t, 0.3, 0.16, { f1: 900, slide: 0.1 }); hiss(sfxBus, t, 0.3, 0.2, { type: 'bandpass', f0: 1200, f1: 3000, q: 1.5 }); },  // energy blast
};
export function sfx(kind, o = {}) {
  if (!ctx || !level || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.005, b = sfxBus;
  switch (kind) {
    case 'swing': hiss(b, t, o.heavy ? 0.16 : 0.09, o.heavy ? 0.42 : 0.32, { type: 'bandpass', f0: o.heavy ? 1400 : 2600, f1: o.heavy ? 350 : 700, q: 1.2 }); break;
    case 'hit':
      tone(b, 'p50', o.heavy ? 180 : 260, t, o.heavy ? 0.14 : 0.08, 0.32, { f1: o.heavy ? 45 : 70 });
      hiss(b, t, o.heavy ? 0.16 : 0.08, o.heavy ? 0.6 : 0.45, { type: 'lowpass', f0: o.heavy ? 2200 : 4000, f1: 400 });
      if (o.heavy) tone(b, 'sine', 90, t, 0.2, 0.5, { f1: 35 });
      break;
    case 'block': tone(b, 'p50', 1250, t, 0.06, 0.12); tone(b, 'p50', 1330, t, 0.07, 0.1); hiss(b, t, 0.05, 0.25, { type: 'highpass', f0: 3000 }); break;
    case 'land': tone(b, 'triangle', o.hard ? 140 : 110, t, o.hard ? 0.14 : 0.07, o.hard ? 0.55 : 0.3, { f1: 45 }); if (o.hard) hiss(b, t, 0.18, 0.3, { type: 'lowpass', f0: 900, f1: 150 }); break;
    case 'jump': tone(b, 'p25', 280, t, 0.12, 0.15, { f1: 640 }); break;
    case 'fire': (FIRE[o.by] || FIRE.nova)(t); if (o.big) { tone(b, 'sawtooth', 110, t, 0.5, 0.2, { f1: 40 }); hiss(b, t, 0.5, 0.3, { type: 'lowpass', f0: 3000, f1: 200 }); } break;
    case 'clash': tone(b, 'p50', 1800, t, 0.2, 0.12, { dec: 0.05, sus: 0.3 }); tone(b, 'p50', 2410, t, 0.25, 0.1, { dec: 0.05, sus: 0.3 }); hiss(b, t, 0.1, 0.3, { type: 'highpass', f0: 4000 }); break;
    case 'grab': tone(b, 'p25', 200, t, 0.05, 0.2); tone(b, 'p25', 150, t + 0.06, 0.06, 0.2); break;
    case 'ult': tone(b, 'sawtooth', 90, t, 0.7, 0.3, { f1: 1400, slide: 0.7 }); tone(b, 'p25', 45, t, 0.7, 0.25, { f1: 700, slide: 0.7 }); hiss(b, t, 0.8, 0.45, { type: 'bandpass', f0: 300, f1: 5000, q: 1, a: 0.5 }); break;
    case 'hack': for (let i = 0; i < 9; i++) tone(b, 'p12', pick([400, 600, 900, 1300, 1900, 2700]), t + i * 0.032, 0.028, 0.12); break;
    case 'prop':
      if (o.broke) { hiss(b, t, 0.5, 0.6, { type: 'lowpass', f0: 5000, f1: 300 }); tone(b, 'triangle', 120, t, 0.25, 0.5, { f1: 40 }); }
      else { tone(b, 'triangle', 200, t, 0.08, 0.45, { f1: 90 }); hiss(b, t, 0.06, 0.3, { type: 'bandpass', f0: 1200, q: 1 }); }
      break;
    case 'ramfull': [72, 76, 79, 84].forEach((m, i) => tone(b, 'p25', hz(m), t + i * 0.05, 0.05, 0.2)); break;
    case 'noram': tone(b, 'p50', 110, t, 0.09, 0.18); tone(b, 'p50', 104, t + 0.11, 0.12, 0.18); break;
    case 'round': tone(b, 'p25', hz(81), t, 0.09, 0.22); tone(b, 'p25', hz(81), t + 0.16, 0.09, 0.22); break;
    case 'fight': [57, 64, 69, 73].forEach(m => tone(b, 'p25', hz(m), t, 0.35, 0.09, { dec: 0.1, sus: 0.4 })); hiss(b, t, 0.3, 0.3, { type: 'highpass', f0: 3000 }); DRUMSFX(t); break;
    case 'ko': tone(b, 'p50', 660, t, 0.9, 0.16, { f1: 55, slide: 0.9 }); tone(b, 'sine', 70, t, 0.6, 0.6, { f1: 30 }); hiss(b, t, 0.7, 0.4, { type: 'lowpass', f0: 2500, f1: 100 }); break;
    case 'time': [88, 84, 81].forEach((m, i) => tone(b, 'triangle', hz(m), t + i * 0.14, 0.12, 0.3)); break;
    case 'move': tone(b, 'p25', 880, t, 0.03, 0.1); break;
    case 'glass': hiss(b, t, 0.3, 0.5, { type: 'highpass', f0: 5000 }); [3200, 4100, 5200, 2700].forEach((f, i) => tone(b, 'p12', f, t + i * 0.02, 0.1, 0.1, { f1: f * 0.8 })); break;
    case 'bump': tone(b, 'p50', 520, t, 0.05, 0.25, { f1: 380 }); tone(b, 'triangle', 1560, t + 0.02, 0.12, 0.2, { f1: 1200 }); hiss(b, t, 0.05, 0.25, { type: 'highpass', f0: 3500 }); break;
    case 'pick': tone(b, 'p25', 660, t, 0.05, 0.12); tone(b, 'p25', 990, t + 0.06, 0.08, 0.12); break;
  }
}
function DRUMSFX(t) { tone(sfxBus, 'sine', 160, t, 0.15, 0.7, { f1: 40 }); }
