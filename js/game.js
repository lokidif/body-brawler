// Zoombrawl rules: two of eight fighters, player 1 against the computer or a friend online.
// Fixed 60 Hz steps in world units (2 units = 1 m). world.js draws, this file decides.
// Online is host-authoritative: the host simulates and sends snapshots, the guest only sends input and draws.
import * as W from './world.js?v=15';
import { initPose } from './pose.js?v=9';
import * as S from './sound.js?v=2';
import { CAB } from './car.js?v=2';

const $ = id => document.getElementById(id);
const FH = W.FH, STEP = 1000 / 60;
const GRAV = 0.018, JUMP = 0.3, GAP = 1.9, RAM = 6;
const SPECIAL_COST = 1;                              // one RAM cell per shot: earned by landing hits and blocking
const TURN = 4;                                      // steps a new direction must be held before the fighter turns round
// walk in units per second; power scales damage; chrome scales how long hacks hold on them; hack is the cell price
const CHARS = {
  nova:   { name: 'NOVA',   walk: 4.8, power: 0.92, chrome: 1,   hack: 2, idle: { hz: 1.45, dip: 0.015, sway: 0.006 } },
  hollis: { name: 'HOLLIS', walk: 4.0, power: 1.15, chrome: 0.5, hack: 3, idle: { hz: 0.55, dip: 0.011, sway: 0.005 } },
  rix:    { name: 'RIX',    walk: 4.6, power: 1.0,  chrome: 1,   hack: 3, idle: { hz: 1.1, dip: 0.013, sway: 0.006 } },
  luxe:   { name: 'LUXE',   walk: 4.3, power: 1.0,  chrome: 1.5, hack: 3, idle: { hz: 0.8, dip: 0.01, sway: 0.007 } },
  // h: drawn a little taller or shorter than the others (the rules keep everyone the same size)
  kruemel:{ name: 'KRÜMEL',  walk: 3.7, power: 1.12, chrome: 1.6, hack: 3, idle: { hz: 2.2, dip: 0.006, sway: 0.004, h: 1.04 } },  // a machine: hacks hold long on him
  oma:    { name: 'OMA WOK', walk: 4.4, power: 1.05, chrome: 1.1, hack: 3, idle: { hz: 0.7, dip: 0.012, sway: 0.008, h: 0.88 } },
  kanal:  { name: 'KANAL-9', walk: 4.5, power: 0.95, chrome: 0.7, hack: 2, idle: { hz: 1.3, dip: 0.014, sway: 0.006, h: 1.04 } },  // a broadcaster: cheap hacks
  regent: { name: 'REGENT',  walk: 4.7, power: 1.1,  chrome: 1,   hack: 3, idle: { hz: 0.5, dip: 0.008, sway: 0.003, h: 1.02 } },
};
const IDS = Object.keys(CHARS);
const MOVES = {
  punch:   { dur: 18, act: [5, 10], reach: 2.7, dmg: 7, high: true, hy: 0.74, ram: 0.4 },        // ducking dodges it
  kick:    { dur: 26, act: [8, 15], reach: 3.2, dmg: 11, launch: 5, hy: 0.5, ram: 0.6 },         // sends the other one flying
  airkick: { dur: 24, act: [4, 16], reach: 3.0, dmg: 9, launch: 5, hy: 0.45, dy: 3.0, ram: 0.5 },  // reaches down from the air
  cpunch:  { dur: 16, act: [4, 9], reach: 2.6, dmg: 6, hy: 0.38, dy: 1.0, ram: 0.4 },            // from the crouch: hits low
  sweep:   { dur: 30, act: [8, 15], reach: 3.3, dmg: 8, launch: 1.6, low: true, hy: 0.08, dy: 0.5, ram: 0.6 }, // under the guard; jump over it
};
// special A, the ranged attack: each fighter shoots something of their own
const SHOT = {
  nova:   { speed: 0.34, dmg: 8 },               // data shard
  hollis: { speed: 0.5, dmg: 9 },                // crossbow bolt: fast
  rix:    { speed: 0.28, dmg: 10, launch: 4 },   // chrome-fist shockwave: knocks away
  luxe:   { speed: 0.26, dmg: 7, wide: true },   // sonic ring: too big to duck under
  kruemel:{ speed: 0.24, dmg: 8, launch: 3 },    // a robot vacuum thrown like a disc: slow, knocks away
  oma:    { speed: 0.32, dmg: 9 },               // a scalding dumpling flung from the wok
  kanal:  { speed: 0.4, dmg: 7, wide: true },    // a tall wave of TV static: too big to duck under
  regent: { speed: 0.46, dmg: 10 },              // a golden energy blast: fast and hard
};
const ULT = { speed: 0.42, dmg: 24 };
const HACKS = { left: ['short', 'KURZSCHLUSS'], up: ['glitch', 'GLITCH'], right: ['blackout', 'BLACKOUT'] };
const DIFF = {
  easy:   { label: 'LEICHT', think: [28, 50], block: 0.15, duck: 0.08, attack: 0.35, speed: 0.75, dmg: 0.7, special: 0.15, throw: 0.06, hack: 0, ult: 0.3 },
  normal: { label: 'MITTEL', think: [14, 32], block: 0.4, duck: 0.15, attack: 0.55, speed: 0.9, dmg: 1, special: 0.25, throw: 0.12, hack: 0.05, ult: 0.7 },
  hard:   { label: 'SCHWER', think: [6, 16], block: 0.65, duck: 0.25, attack: 0.75, speed: 1.05, dmg: 1.25, special: 0.35, throw: 0.2, hack: 0.1, ult: 1 },
};
// the gym: one move after the other against a dummy; done() says when the player has managed it
// b: the body gesture, key / pad / tap: keyboard, controller, touch buttons; seq: the stick-figure poses that show it; foe: the dummy punches
const LESSONS = [
  { t: 'LAUFEN', b: 'Einen Schritt zur Seite gehen, mal links, mal rechts. Stehen bleiben stoppt', key: 'A / D', pad: 'Stick', tap: '◀ ▶', seq: ['leanL', 'leanR'], done: g => g.moved > 4 },
  { t: 'SCHLAG', b: 'Einen Arm schnell nach vorn strecken', key: 'J', pad: 'X', tap: 'SCHLAG', seq: ['guard', 'punch'], done: () => P.state === 'punch' },
  { t: 'TRITT', b: 'Ein Knie hoch bis auf Hüfthöhe', key: 'K', pad: 'A', tap: 'TRITT', seq: ['stand', 'kick'], done: () => P.state === 'kick' },
  { t: 'BLOCK', b: 'Beide Hände vors Gesicht. Der Dummy schlägt jetzt zu!', key: 'L halten', pad: 'RB', tap: 'BLOCK halten', seq: ['stand', 'block'], foe: true, done: g => g.blocked },
  { t: 'DUCKEN', b: 'In die Knie gehen: seine Schläge gehen drüber', key: 'S halten', pad: 'unten', tap: '▼ halten', seq: ['stand', 'duck'], foe: true, done: g => g.dodged || g.duckT > 90 },
  { t: 'AUS DER HOCKE', b: 'Geduckt schlagen trifft tief, geduckt ein Bein zur Seite fegt', key: 'S + J oder K', pad: 'unten + X oder A', tap: '▼ + SCHLAG oder TRITT', seq: ['duck', 'dpunch', 'duck', 'dsweep'], done: () => P.state === 'cpunch' || P.state === 'sweep' },
  { t: 'SPRUNG', b: 'Hochspringen', key: 'W / Leertaste', pad: 'oben', tap: '▲', seq: ['stand', 'jump'], done: () => P.state === 'jump' || P.state === 'airkick' },
  { t: 'SPECIAL', b: 'Mit Abstand: beide Hände nach vorn stoßen. Kostet eine RAM-Zelle', key: 'U', pad: 'B', tap: 'SPEZIAL', seq: ['guard', 'both'], ram: true, done: () => P.state === 'special' },
  { t: 'WERFEN', b: 'Nah ran, dann beide Hände nach vorn: packen und werfen', key: 'I', pad: 'Y', tap: 'WURF', seq: ['guard', 'both'], close: true, done: () => P.state === 'throw' },
  { t: 'HACK', b: 'RAM ist voll. Finger an die Schläfe, dann mit der anderen Hand zur Seite oder nach oben zeigen', key: 'H, dann A / W / D', pad: 'LT, dann Stick', tap: 'HACK, dann ◀ ▲ ▶', seq: ['stand', 'temple', 'point'], ram: true, done: g => g.hacked },
  { t: 'ULTIMATE', b: 'Arme über dem Kopf kreuzen', key: 'O', pad: 'RT', tap: 'ULTI', seq: ['stand', 'cross'], ram: true, done: () => P.state === 'ult' },
];
const LAUNCH = { reel: 1, fly: 1, land: 1, down: 1, getup: 1 };
const SAFE = { ...LAUNCH, ko: 1, held: 1 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = k => 1 - (1 - k) * (1 - k);

// ---------- state ----------
let mode = 'menu', diffKey = 'normal', stageIdx = 0, stageW = 64, props = [];
let myChar = 'nova', cpuChar = 'hollis', p2Char = 'hollis';
let P, C, timer, msg, sub, msgT, over, overT, winner, stop, slow, steps = 0, gym = null;
let wins = [0, 0], round = 1, matchDone = false;     // best of three: two round wins take the match
const shots = [], events = []; let evId = 0;
const fighter = (slot, ch, x, face, mul) => ({ slot, ch, name: CHARS[ch].name, x, y: 0, vx: 0, vy: 0, face, hp: 100, ram: 0, mul,
  state: 'idle', t: 0, cool: 0, hitDone: false, flash: 0, zap: 0, glitch: 0, bo: 0, step: 0, rot: 0, ko: false, air: false, lastWant: 0, dirT: 0 });
// full: a new match (round wins, RAM and broken props start over); otherwise just the next round
function reset(full = true) {
  const c2 = mode === 'cpu' || mode === 'gym' ? cpuChar : mode === 'host' ? p2Char : C?.ch ?? cpuChar;
  const ram = full ? [0, 0] : [P.ram, C.ram];
  P = fighter(0, myChar, -3.5, 1, 1); C = fighter(1, c2, 3.5, -1, mode === 'cpu' ? DIFF[diffKey].dmg : mode === 'gym' ? 0.4 : 1);
  P.ram = ram[0]; C.ram = ram[1];
  if (mode === 'bonus') { P.x = -5.5; C.x = 60; C.hidden = true; }   // alone with the car; the other slot waits out of sight
  if (full) { wins = [0, 0]; round = 1; props.forEach(p => (p.hits = 0)); W.setProps(props.map(() => 0)); }
  timer = mode === 'bonus' ? 60 : 99; msg = mode === 'gym' ? 'GYM' : mode === 'bonus' ? 'AUTO ZERLEGEN!' : 'RUNDE ' + round; sub = ''; msgT = 100; over = false; matchDone = false; overT = 0; winner = null; stop = 0; slow = 0; shots.length = 0;
  rite = null; riteDone = false; if (full && mode !== 'gym' && mode !== 'menu' && mode !== 'bonus') { startRite(false); msg = ''; msgT = 0; }
  ai = {}; aiT = 0; for (const k of SHOTS) pend[k] = false;
  gym = mode === 'gym' ? { i: 0, t: 0, ok: 0, moved: 0, px: P.x, duckT: 0, blocked: false, dodged: false, hacked: false, cur: -1, curT: 0, pre: -1, sel: -1, selT: 0 } : null;
  W.snapCamera(0); dressSlots(P.ch, C.ch);
}
const lim = () => stageW / 2 - 1.5;
const maxSep = () => 2 * W.halfW() - 3.4;          // both fighters always stay in the picture
const setState = (f, s) => { f.state = s; f.t = 0; f.hitDone = false; };
const faceFoe = (f, o) => { if (Math.abs(o.x - f.x) > 0.3) f.face = Math.sign(o.x - f.x); };
// punches and kicks only turn round for a foe close enough to hit; walking away and swinging hits the air ahead
const keepNear = (f, o) => { f.x = mode === 'bonus' ? clamp(f.x, -lim(), lim()) : clamp(clamp(f.x, -lim(), lim()), o.x - maxSep(), o.x + maxSep()); };
const power = f => CHARS[f.ch].power * f.mul;
const invuln = o => SAFE[o.state] || o.state === 'throw' || o.state === 'hack' || (o.state === 'ult' && o.t < 32);
const GRAB = 3.4;                                    // grab reach; the grabber lunges the rest of the way
const canGrab = (f, o) => Math.abs(o.x - f.x) < GRAB && o.y <= 0.05 && !invuln(o) && f.y <= 0.05;
function gainRam(f, n) {
  if (!f || f.ram >= RAM) return;
  f.ram = Math.min(RAM, f.ram + n);
  if (f.ram >= RAM) call(f, 'RAM VOLL');
}
const call = (f, text) => emit({ k: 'call', text, slot: f.slot });

function emit(e) {
  e.id = ++evId; e.s = steps; events.push(e);
  if (events.length > 40) events.shift();
  play(e);
}
function play(e) {                                  // runs on the host and, from the snapshots, on the guest
  if (e.k === 'hit') { W.fx.hit(e.x, e.y, e.dir, e.by, e.heavy); S.sfx('hit', e); }
  else if (e.k === 'block') { W.fx.block(e.x, e.y, e.dir); S.sfx('block'); }
  else if (e.k === 'land') { W.fx.land(e.x, e.hard); S.sfx('land', e); }
  else if (e.k === 'prop') { W.propHit(e.i, e.dir, e.broke); S.sfx('prop', e); }
  else if (e.k === 'fire') { W.fx.fire(e.x, e.y, e.dir, e.by, e.big); S.sfx('fire', e); }
  else if (e.k === 'clash') { W.fx.clash(e.x, e.y); S.sfx('clash'); }
  else if (e.k === 'grab') { W.fx.grab(e.x, e.y); S.sfx('grab'); }
  else if (e.k === 'ult') { W.fx.ult(e.x, e.by); S.sfx('ult'); }
  else if (e.k === 'hack') { W.fx.hack(e.x, e.y, e.by); S.sfx('hack'); }
  else if (e.k === 'swing' || e.k === 'jump') S.sfx(e.k, e);
  else if (e.k === 'bump') { W.fx.bump(e.x, e.y); S.sfx('bump'); }
  else if (e.k === 'car') { W.carHit(e.x, e.y, e.dir, e.glass); S.sfx(e.glass ? 'glass' : e.id ? 'prop' : 'hit', { broke: e.n >= 3, heavy: e.n >= 3 }); }
  else if (e.k === 'call') { showCall(e.text, e.slot); if (e.text === 'RAM VOLL') S.sfx('ramfull'); else if (e.text === 'ZU WENIG RAM') S.sfx('noram'); }
}

// ---------- one fighter, one step ----------
function update(f, o, c, mul) {
  f.t++;
  if (f.flash > 0) f.flash--;
  if (f.zap > 0) f.zap--;
  if (f.cool > 0) f.cool--;
  if (f.bo > 0) f.bo--;
  const raw = c; f.py = f.y; f.px = f.x;
  if (f.glitch > 0) { f.glitch--; c = { ...c, left: c.right, right: c.left }; }   // glitched: left and right swapped
  if (LAUNCH[f.state]) return flight(f, o);
  switch (f.state) {
    case 'ko': case 'win': case 'held': return;
    case 'stun':                                     // frozen by a short circuit
      if (f.t >= f.stunT) { if (f.y > 0) { setState(f, 'jump'); f.air = true; f.vx = f.vy = 0; } else setState(f, 'idle'); }
      return;
    case 'hit':
      f.x = clamp(f.x + f.vx, -lim(), lim()); f.vx *= 0.82;
      if (f.t >= 16) setState(f, 'idle');
      return;
    case 'punch': case 'kick': case 'cpunch': case 'sweep': {
      const m = MOVES[f.state];
      if (f.t >= m.act[0] && f.t <= m.act[1] && !f.hitDone) strike(f, o, m);
      if (f.t >= m.dur) setState(f, 'idle');
      return;
    }
    case 'special': if (f.t === 9) fire(f, false); if (f.t >= 26) setState(f, 'idle'); return;
    case 'ult': if (f.t === 32) fire(f, true); if (f.t >= 48) setState(f, 'idle'); return;
    case 'grab':
      if (f.t < 4 && Math.abs(o.x - f.x) > GAP + 0.2) { f.x += f.face * 0.18; keepNear(f, o); }
      if (f.t === 4) tryGrab(f, o, c); else if (f.t >= 24) setState(f, 'idle');
      return;
    case 'throw': return throwing(f, o, c);
    case 'hack': return hacking(f, o, raw);
    case 'jump': case 'airkick': {
      if (f.state === 'jump' && (c.kick || c.punch) && !f.air) { setState(f, 'airkick'); f.air = true; faceFoe(f, o); emit({ k: 'swing', heavy: true }); }
      if (f.state === 'airkick') { const m = MOVES.airkick; if (f.t >= m.act[0] && f.t <= m.act[1] && !f.hitDone) strike(f, o, m); }
      f.vy -= GRAV; f.y += f.vy; f.x += f.vx; keepNear(f, o);
      const fl = floorAt(f.x, f.py);                 // the ground, or the cab's hull and roof in the bonus
      if (f.y <= fl && f.vy <= 0) { f.y = fl; f.vy = f.vx = 0; setState(f, 'idle'); emit({ k: 'land', x: f.x, hard: false }); }
      return;
    }
  }
  // free to act: idle, walk, block, duck
  const want = c.left === c.right ? 0 : c.left ? -1 : 1, sp = (c.speed ?? 1) * CHARS[f.ch].walk / 60;
  // turning round needs the new direction held for a moment: a twitch of the body (or of a key) leaves the fighter as they were
  f.dirT = want && want === f.lastWant ? f.dirT + 1 : want ? 1 : 0; f.lastWant = want;
  const go = want && (want === f.face || f.dirT >= TURN) ? want : 0;
  if (c.ult && f.ram >= RAM) {
    setState(f, 'ult'); f.ram = 0; faceFoe(f, o); emit({ k: 'ult', x: f.x, by: f.ch }); call(f, 'ULTIMATE'); return;
  }
  if (c.hack && mode !== 'bonus' && f.ram >= CHARS[f.ch].hack) {         // the world stops while the hacker picks a hack
    setState(f, 'hack'); f.hk = { left: !raw.left, up: !raw.up, right: !raw.right };
    emit({ k: 'hack', x: f.x, y: FH * 0.9, by: f.ch }); return;
  }
  if (c.throw || (c.special && canGrab(f, o))) { faceFoe(f, o); setState(f, 'grab'); return; }
  if (c.jump) { emit({ k: 'jump' }); setState(f, 'jump'); f.air = false; f.vy = JUMP; f.vx = want * sp * 1.1; if (go) f.face = go; return; }
  if (c.special && f.cool <= 0 && !shots.some(s => s.o === f.slot)) {
    if (f.ram < SPECIAL_COST) { call(f, 'ZU WENIG RAM'); f.cool = 40; }
    else { f.ram -= SPECIAL_COST; faceFoe(f, o); setState(f, 'special'); f.cool = 34; return; }
  }
  if ((c.punch || c.kick) && f.cool <= 0) {
    const low = c.duck || f.state === 'duck';
    const k = c.kick ? (low ? 'sweep' : 'kick') : (low ? 'cpunch' : 'punch');
    faceFoe(f, o); setState(f, k); f.cool = MOVES[k].dur + 4; emit({ k: 'swing', heavy: !!c.kick }); return;
  }
  // facing follows the feet and stays put afterwards; only attacks and the block turn toward the foe
  if (c.block) { if (f.state !== 'block') setState(f, 'block'); faceFoe(f, o); return; }
  if (c.duck) { if (f.state !== 'duck') setState(f, 'duck'); return; }
  // the computer backs off the way fighters do, guard up and still facing you (c.back); people turn and walk
  const dir = c.back ? want : go;
  if (dir) {
    if (c.back) faceFoe(f, o); else f.face = dir;
    const x0 = f.x; f.x += dir * sp * (c.back ? 0.8 : 1); keepNear(f, o);
    if (Math.abs(f.x - x0) > 1e-4) {
      const st = dir === f.face ? 'walk' : 'back';
      if (f.state !== st) setState(f, st);
      f.step += Math.abs(f.x - x0); return;
    }
  }
  if (f.state !== 'idle') setState(f, 'idle');
}

function strike(f, o, m) {
  if (mode === 'bonus') { carStrike(f, m); return; }
  const dx = (o.x - f.x) * f.face;
  if (dx < -0.3 || dx > m.reach || Math.abs(o.y - f.y) > (m.dy ?? 1.9) || invuln(o)) return;
  if (m.high && o.state === 'duck') { if (gym && o === P) gym.dodged = true; return; }
  f.hitDone = true;
  const hx = o.x - f.face * 0.45, hy = o.y + FH * m.hy, dmg = Math.round(m.dmg * power(f));
  if (o.state === 'block' && !m.low) {               // guarded: a little damage, a little push, no stagger (a sweep goes under)
    if (gym && o === P) gym.blocked = true;
    o.hp = Math.max(0, o.hp - Math.round(dmg * 0.2));
    o.x = clamp(o.x + f.face * 0.3, -lim(), lim()); o.flash = 6; stop = 3; gainRam(o, 0.5);
    emit({ k: 'block', x: hx, y: hy, dir: f.face });
    if (o.hp <= 0) { launch(o, f.face, 5, f); ko(o, f); }
    return;
  }
  o.hp = Math.max(0, o.hp - dmg); o.flash = 8; stop = m.launch ? 6 : 4; gainRam(f, m.ram); gainRam(o, 0.2);
  emit({ k: 'hit', x: hx, y: hy, dir: f.face, by: f.ch, heavy: !!m.launch });
  if (o.hp <= 0) { launch(o, f.face, 5, f); ko(o, f); }
  else if (m.launch || o.y > 0.3 || o.state === 'stun') launch(o, f.face, m.launch || 4, f);
  else { setState(o, 'hit'); o.vx = f.face * 0.07; o.face = -f.face; }
}

// ---------- ranged attacks ----------
function fire(f, big) {
  const sp = big ? ULT : SHOT[f.ch], x = f.x + f.face * 1.1, y = FH * (big ? 0.55 : 0.62);
  shots.push({ o: f.slot, ch: f.ch, x, y, vx: f.face * sp.speed, dmg: Math.round(sp.dmg * power(f)), launch: big ? 8 : sp.launch || 0,
    big, wide: big || !!sp.wide, life: 150 });
  emit({ k: 'fire', x, y, dir: f.face, by: f.ch, big });
}
function updateShots() {
  for (const s of shots) {
    if (s.dead) continue;
    s.x += s.vx; s.life--;
    if (mode === 'bonus') {                         // in the bonus a shot hits the car and nothing else
      if (carTest(s.x, s.y)) { s.dead = true; carDamage(s.x, s.y, Math.sign(s.vx), s.big ? 4 : 2); }
      else if (s.life <= 0 || Math.abs(s.x) > stageW / 2 + 4) s.dead = true;
      continue;
    }
    const tgt = s.o === 0 ? C : P, own = s.o === 0 ? P : C;
    const q = shots.find(q => q !== s && !q.dead && q.o !== s.o && Math.abs(q.x - s.x) < 0.9);
    if (q) {                                          // two shots meet: they cancel, an ultimate eats a normal one
      if (!s.big || q.big) s.dead = true;
      if (!q.big || s.big) q.dead = true;
      emit({ k: 'clash', x: (s.x + q.x) / 2, y: s.y });
      if (s.dead) continue;
    }
    if (Math.abs(tgt.x - s.x) < (s.big ? 1.3 : 0.8) && s.y > tgt.y - 0.3 && s.y < tgt.y + FH && !invuln(tgt)
        && !(tgt.state === 'duck' && !s.wide)) { s.dead = true; shotHit(s, tgt, own); continue; }
    if (s.life <= 0 || Math.abs(s.x) > stageW / 2 + 4) s.dead = true;
  }
  for (let i = shots.length - 1; i >= 0; i--) if (shots[i].dead) shots.splice(i, 1);
}
function shotHit(s, tgt, own) {
  const dir = Math.sign(s.vx);
  if (tgt.state === 'block' && tgt.face === -dir) {
    tgt.hp = Math.max(0, tgt.hp - Math.round(s.dmg * (s.big ? 0.33 : 0.2)));
    tgt.x = clamp(tgt.x + dir * 0.4, -lim(), lim()); tgt.flash = 6; stop = 3; gainRam(tgt, 0.5);
    emit({ k: 'block', x: s.x, y: s.y, dir });
    if (tgt.hp <= 0) { launch(tgt, dir, 6, own); ko(tgt, own); }
    return;
  }
  tgt.hp = Math.max(0, tgt.hp - s.dmg); tgt.flash = 8; stop = s.big ? 8 : 4; gainRam(own, 0.3); gainRam(tgt, 0.2);
  emit({ k: 'hit', x: s.x, y: s.y, dir, by: s.ch, heavy: s.big || !!s.launch });
  if (tgt.hp <= 0) { launch(tgt, dir, 6, own); ko(tgt, own); }
  else if (s.launch || tgt.y > 0.3 || tgt.state === 'stun') launch(tgt, dir, s.launch || 4, own);
  else { setState(tgt, 'hit'); tgt.vx = dir * 0.06; tgt.face = -dir; }
}

// ---------- grab and throw: up over the shoulder, behind you, or wherever you lean ----------
function tryGrab(f, o, c) {
  if (!canGrab(f, o)) return;
  setState(o, 'held'); o.vx = o.vy = 0;
  f.side = Math.sign(o.x - f.x) || f.face;
  f.tdir = c.left !== c.right ? (c.left ? -1 : 1) : -f.side;
  setState(f, 'throw'); f.face = -f.tdir;
  emit({ k: 'grab', x: (f.x + o.x) / 2, y: FH * 0.6 });
}
// grab (the other one squirms at the side), then up over the head and across, turning over, and the slam
function throwing(f, o, c) {
  const G = 8, L = 22;
  if (f.t < G) {
    if (c.left !== c.right) { f.tdir = c.left ? -1 : 1; f.face = -f.tdir; }
    o.x = f.x + f.side * 1.1; o.y = 0.15 + 0.08 * Math.sin(f.t * 1.3); o.rot = f.side * 0.15 * Math.sin(f.t * 2.1); o.face = -f.side;
  } else if (f.t <= L) {
    if (f.t < G + 4 && c.left !== c.right) { f.tdir = c.left ? -1 : 1; f.face = -f.tdir; }
    const k = (f.t - G) / (L - G), x0 = f.x + f.side * 1.1, x1 = f.x + f.tdir * 0.9;
    o.x = x0 + (x1 - x0) * ease(k); o.y = 0.15 + (FH * 0.95 - 0.15) * Math.sin(Math.PI * Math.min(1, k * 0.92));
    o.rot = f.tdir * k * 2.6; o.face = -f.tdir;
    if (f.t === G + 1) emit({ k: 'swing', heavy: true });
  }
  if (f.t === L) {
    o.hp = Math.max(0, o.hp - Math.round(12 * power(f))); o.flash = 8; stop = 5;
    emit({ k: 'hit', x: o.x, y: o.y + FH * 0.4, dir: f.tdir, by: f.ch, heavy: true }); call(f, 'GEWORFEN!');
    gainRam(f, 0.7); gainRam(o, 0.2);
    launch(o, f.tdir, 7.5, f, true);
    if (o.hp <= 0) ko(o, f);
  }
  if (f.t >= 34) { setState(f, 'idle'); faceFoe(f, o); }
}

// ---------- the ritual: before the first round and after the match both step up and bump fists ----------
// with the camera on (against the computer) the player has to hold out a fist; the computer waits up to six seconds
let rite = null, riteDone = false;
function startRite(after) {
  rite = { phase: 'walk', t: 0, after, mid: after ? (P.x + C.x) / 2 : 0 };
  for (const f of [P, C]) { f.vx = f.vy = 0; f.rot = 0; if (f.y > 0) f.y = 0; if (['down', 'ko', 'fly', 'land', 'reel', 'held', 'hit', 'stun'].includes(f.state)) { setState(f, 'getup'); f.ko = false; } else if (f.state !== 'getup') setState(f, 'idle'); }
}
function walkTo(f, x, back = false) {
  if (f.state === 'getup') { if (++f.t < 24) return false; setState(f, 'idle'); }
  const d = x - f.x, sp = CHARS[f.ch].walk / 60 * (back ? 0.7 : 0.85);
  if (Math.abs(d) <= sp) { f.x = x; if (f.state !== 'idle') setState(f, 'idle'); return true; }
  if (!back) f.face = Math.sign(d);
  const st = back ? 'back' : 'walk'; if (f.state !== st) setState(f, st);
  f.x += Math.sign(d) * sp; f.step += sp; return false;
}
function riteStep(c1) {
  const r = rite; r.t++;
  for (const k of SHOTS) pend[k] = remote[k] = false;   // taps during the ritual do not fire afterwards
  if (r.phase === 'walk') {
    const a = walkTo(P, r.mid - 1.15), b = walkTo(C, r.mid + 1.15);
    if (a && b) { r.phase = 'wait'; r.t = 0; faceFoe(P, C); faceFoe(C, P); if (poseIn.on && mode === 'cpu') { msg = 'FAUST RAUS!'; msgT = 1e9; } }
  } else if (r.phase === 'wait') {
    const cam = poseIn.on && mode === 'cpu';
    if (!cam || c1.bump || r.t > 60 * 6) { r.phase = 'bump'; r.t = 0; if (cam) { msg = ''; msgT = 0; } }
  } else if (r.phase === 'bump') {
    if (r.t === 1) { setState(P, 'punch'); setState(C, 'punch'); }
    if (r.t === 6) { emit({ k: 'bump', x: r.mid, y: FH * 0.64 }); call(P, r.after ? 'GUTER KAMPF!' : 'RESPEKT!'); }
    if (r.t > 1) P.t = C.t = Math.min(r.t, 8);        // hold the fists out (update() does not run during the ritual)
    if (r.t === 26) { r.phase = r.after ? 'done' : 'back'; r.t = 0; setState(P, 'idle'); setState(C, 'idle'); }
  } else if (r.phase === 'back') {
    const a = walkTo(P, -3.5, true), b = walkTo(C, 3.5, true);
    if (a && b) r.phase = 'done';
  }
  if (r.phase === 'done') { rite = null; if (!r.after) { msg = 'RUNDE ' + round; msgT = 100; } }
}

// ---------- bonus: a parked car to take apart, after the gym and every second fight against the computer ----------
// parts: [hits it takes, x, y, z] in the cab's own frame (car.js); it stands turned three-quarters toward the camera
// and scaled up, so carX() turns a cab position into a stage x
const Yc = CAB.HOVER, Dz = CAB.D / 2;
const CAR_PARTS = { glassF: [1, 1.3, Yc + 1.9, 0], glassS: [1, -0.5, Yc + 1.9, Dz], glassB: [1, -2.0, Yc + 1.9, Dz], doorF: [2, 0.6, Yc + 0.7, Dz], doorB: [2, -1.7, Yc + 0.7, Dz],
  hood: [2, 2.95, Yc + 1.9, 0], trunk: [2, -3.3, Yc + 1.7, 0], lightF: [1, 4.0, Yc + 1.1, 0], lightB: [1, -4.0, Yc + 1.15, 0], podF: [2, 2.3, Yc, Dz - 0.5], podB: [2, -2.3, Yc, Dz - 0.5], body: [14, 0, Yc + 0.7, 0] };
const carX = (lx, lz = 0) => bonus.x + (lx * Math.cos(CAB.ROT) + lz * Math.sin(CAB.ROT)) * CAB.SCALE;
// where you can stand on the cab: [x0, x1, top] on the stage, for how it floats or sits right now
function cabPlatforms() {
  if (!bonus) return [];
  const s = CAB.SCALE, pods = (bonus.hp.podF <= 0) + (bonus.hp.podB <= 0), dead = bonus.view.dead;
  const base = (-CAB.HOVER * (dead ? 1 : 0.3 * pods) + (dead ? -0.1 : 0)) * s;
  const hull = base + (Yc + CAB.HULL) * s, roof = base + (Yc + CAB.ROOF) * s, nose = base + (Yc + 2.45) * s;
  return [[carX(-4.1), carX(-2.3), hull], [carX(1.1), carX(1.9), hull], [carX(-2.3), carX(1.1), roof], [carX(1.9), carX(4.1), nose]];   // tail, the step before the nose, the roof, the nose: no gaps
}
function floorAt(x, yFrom) { let best = 0; if (mode !== 'bonus') return 0; for (const [x0, x1, top] of cabPlatforms()) if (x >= x0 && x <= x1 && top <= yFrom + 0.06 && top > best) best = top; return best; }
const CAR_CALL = { glass: 'SCHEIBE!', door: 'PLATTE AB!', hood: 'NASE AB!', trunk: 'HECK AB!', light: 'LICHT AUS!', pod: 'DÜSE AB!', body: 'ZERLEGT!' };
let bonus = null, chain = 0;                        // chain: fights in a row against the computer; every second one earns the car
function startBonus(from) {
  mode = 'bonus'; bonus = { from, x: 0, hp: {}, score: 0, done: false, gone: 0, view: { x: 0, n: {}, dir: {}, dead: false } };
  for (const k in CAR_PARTS) { bonus.hp[k] = CAR_PARTS[k][0]; bonus.view.n[k] = 0; }
  reset(); hideMenu();
}
const carTest = (x, y) => !!bonus && Math.abs(x - bonus.x) < 4.6 && y > 0.1 && y < 3.8;
function carStrike(f, m) {
  const hx = f.x + f.face * (0.5 + m.reach * 0.55), hy = f.y + FH * m.hy;
  if (!carTest(hx, hy)) return;
  f.hitDone = true; carDamage(hx, hy, f.face, m.launch ? 2 : 1); gainRam(f, m.ram * 0.5);
}
function carDamage(x, y, dir, dmg) {
  if (!bonus || bonus.done) return;
  let id = null, best = 1.6;
  for (const k in CAR_PARTS) { if (k === 'body' || bonus.hp[k] <= 0) continue; const [, px, py, pz] = CAR_PARTS[k], d = Math.hypot(carX(px, pz) - x, py * CAB.SCALE - y); if (d < best) { best = d; id = k; } }
  if (!id) {                                          // the body only gives way once most of the car is torn off
    if (bonus.gone < 7) { emit({ k: 'car', id: null, n: 0, x, y, dir, glass: false }); stop = 1; if (!bonus.hinted) { bonus.hinted = true; call(P, 'ERST ALLES ABREISSEN!'); } return; }
    id = 'body';
  }
  const glass = id.startsWith('glass');
  bonus.hp[id] = Math.max(0, bonus.hp[id] - dmg);
  const n = bonus.hp[id] <= 0 ? 3 : id === 'body' ? Math.min(2, Math.floor(3 * (1 - bonus.hp[id] / CAR_PARTS[id][0]))) : CAR_PARTS[id][0] - bonus.hp[id];   // 3 = gone; the body dents in two steps first
  bonus.view.n[id] = n; bonus.view.dir[id] = dir;
  emit({ k: 'car', id, n, x, y, dir, glass });
  bonus.score += n >= 3 ? (id === 'body' ? 500 : 100) : 25; stop = n >= 3 ? 5 : 2;
  if (n >= 3) { bonus.gone++; call(P, CAR_CALL[id.replace(/[FBS]$/, '')]); if (id === 'body') bonusEnd(true); }
}
function bonusEnd(wrecked) {
  bonus.done = true; bonus.view.dead = wrecked; over = true; matchDone = true; msgT = 1e9;
  if (wrecked) { bonus.score += Math.ceil(timer) * 10; msg = 'ZERLEGT!'; slow = 40; } else msg = 'ZEIT!';
  sub = `${bonus.score} PUNKTE` + (wrecked ? ` · ${Math.ceil(timer)} S ÜBRIG` : '');
}
// standing on the cab: step off an edge and you fall; the cabin and the nose are walls when you stand lower
function cabStand(f) {
  if (f.state === 'jump' || f.state === 'airkick' || f.y <= 0) {
    if (f.y > 0 || f.state === 'jump' || f.state === 'airkick') return;
  }
  for (const [x0, x1, top] of cabPlatforms()) if (f.x >= x0 && f.x <= x1 && top > f.y + 0.2 && f.y > 0) { f.x = f.px; break; }
  const fl = floorAt(f.x, f.y);
  if (f.y > 0 && fl < f.y - 0.02) { setState(f, 'jump'); f.vy = 0; f.vx = 0; f.air = false; }
}
function bonusTick() { for (const k in ai) delete ai[k]; if (P.ram < RAM) P.ram = Math.min(RAM, P.ram + 0.03); }   // RAM refills: practise the specials

// ---------- hacks: pick left, up or right while the world stands still ----------
function hacking(f, o, c) {
  for (const k of ['left', 'up', 'right']) {
    if (!c[k]) f.hk[k] = true;                       // a direction must be pressed fresh, not still held from before
    else if (f.hk[k]) { applyHack(f, o, k); return; }
  }
  if (f.t >= 150) setState(f, 'idle');              // nothing picked: no cost
}
function applyHack(f, o, dir) {
  const [kind, label] = HACKS[dir], m = CHARS[o.ch].chrome;
  f.ram = Math.max(0, f.ram - CHARS[f.ch].hack);
  if (kind === 'short') {
    if (!SAFE[o.state]) { setState(o, 'stun'); o.stunT = Math.round(60 * m); o.zap = o.stunT; o.vx = 0; }
    else o.zap = Math.round(60 * m);
  } else if (kind === 'glitch') o.glitch = Math.round(180 * m);
  else o.bo = Math.round(120 * m);
  emit({ k: 'hack', x: o.x, y: FH * 0.6, by: f.ch }); call(f, label);
  setState(f, 'idle');
  if (gym && f === P) gym.hacked = true;
}

// knocked away: reel, fly, slam into the nearest breakable behind (or just land), lie, get up
function launch(o, dir, dist, by, thrown = false) {
  setState(o, thrown ? 'fly' : 'reel'); o.face = -dir; o.dir = dir; o.vx = o.vy = 0; o.x0 = o.x; o.y0 = o.y; o.by = by;
  let tg = -1, best = 1e9;
  props.forEach((b, i) => {
    const d = (b.x - o.x) * dir;
    if (b.hits < b.hp && d > 0.5 && d < dist + 0.6 + b.w * 0.5 && d < best) { best = d; tg = i; }
  });
  o.tg = tg;
  let x1 = tg >= 0 ? props[tg].x - dir * Math.max(0.3, flyW[o.slot] * 0.5 - props[tg].w * 0.3) : o.x + dir * dist;
  if ((x1 - o.x) * dir < 0.4) x1 = o.x + dir * 0.4;
  o.x1 = clamp(x1, -lim(), lim());
  o.slide = Math.min(0.45, Math.abs(o.x1 - o.x0) * 0.3);
  if (thrown) { o.xa = o.x; o.fd = Math.round(10 + Math.abs(o.x1 - o.xa) * 2.4); }
}
const PROP_DMG = { cab: [3, 6], vend: [3, 5], cr: [2, 2] };
function flight(f, o) {
  const dir = f.dir;
  if (f.state === 'reel') {
    const k = Math.min(1, f.t / 8);
    f.x = f.x0 + dir * f.slide * ease(k); f.y = f.y0;
    if (k >= 1) { setState(f, 'fly'); f.xa = f.x; f.fd = Math.round(10 + Math.abs(f.x1 - f.xa) * 2.4); }
  } else if (f.state === 'fly') {
    const k = Math.min(1, f.t / f.fd);
    f.x = f.xa + (f.x1 - f.xa) * k;
    f.y = FH * (0.1 + 0.32 * Math.sin(Math.PI * Math.min(1, k * 1.15))) + f.y0 * (1 - k);
    f.rot = dir * (0.5 - k) * 0.3;
    if (k < 1) return;
    f.ly = f.y; let broke = false;
    if (f.tg >= 0) {                                 // crashed into a prop: it takes a hit, and so does the fighter
      const b = props[f.tg]; b.hits++; broke = b.hits >= b.hp;
      emit({ k: 'prop', i: f.tg, dir, broke });
      f.hp = Math.max(0, f.hp - PROP_DMG[b.kind][broke ? 1 : 0]); f.flash = 6; stop = broke ? 7 : 5;
      if (b.kind === 'cab' && broke) f.zap = 54;     // a breaking power cabinet shocks whoever broke it
      if (broke) gainRam(f.by, 1);                   // wrecking the stage pays the one who did the throwing
      if (f.hp <= 0 && !f.ko) ko(f, o);
    }
    f.bounce = f.tg >= 0 && !broke;                  // bounce off what holds, crash through what breaks
    f.xb = clamp(f.x + dir * (f.bounce ? -0.9 : broke ? 1.3 : 0.7), -lim(), lim());
    f.ld = f.bounce ? 18 : broke ? 14 : 11;
    setState(f, 'land');
  } else if (f.state === 'land') {
    const k = Math.min(1, f.t / f.ld);
    f.x = f.x1 + (f.xb - f.x1) * ease(k);
    f.y = f.ly * (1 - k * k) + (f.bounce ? FH * 0.08 * Math.sin(Math.PI * k) : 0);
    f.rot = -dir * 0.18 * k;
    if (k >= 1) { setState(f, 'down'); f.y = 0; f.rot = 0; f.dd = f.zap > 0 ? 70 : 45; emit({ k: 'land', x: f.x, hard: true }); }
  } else if (f.state === 'down') {
    const k = f.t / f.dd;
    f.y = k < 0.12 ? Math.sin(k / 0.12 * Math.PI) * 0.12 : 0;
    if (f.t >= f.dd) { f.y = 0; setState(f, f.ko ? 'ko' : 'getup'); }
  } else if (f.state === 'getup' && f.t >= 20) { setState(f, 'idle'); faceFoe(f, o); }
}
function separate() {
  const ok = f => !LAUNCH[f.state] && !['ko', 'held', 'throw'].includes(f.state);
  if (!ok(P) || !ok(C) || Math.abs(P.y - C.y) > 1.5) return;
  const d = C.x - P.x;
  if (Math.abs(d) >= GAP) return;
  const s = Math.sign(d) || P.face, push = (GAP - Math.abs(d)) / 2, L = lim();
  P.x = clamp(P.x - s * push, -L, L); C.x = clamp(C.x + s * push, -L, L);
  if (Math.abs(C.x - P.x) < GAP - 1e-3) {           // pinned at the stage end: the other one gives way
    if (Math.abs(P.x) >= L - 1e-6) C.x = P.x + s * GAP; else P.x = C.x - s * GAP;
  }
}
function ko(loser, by) {
  if (mode === 'gym') { loser.hp = 100; return; }    // nobody goes down in the gym
  loser.ko = true;
  if (over) return;
  over = true; winner = by; msg = 'K.O.'; msgT = 1e9; slow = 60; endRound();
}
function timeUp() {
  if (mode === 'bonus') { bonusEnd(false); return; }
  over = true; msg = 'ZEIT!'; msgT = 1e9;
  winner = P.hp === C.hp ? null : P.hp > C.hp ? P : C; endRound();
}
function endRound() {
  if (winner) wins[winner.slot]++;
  matchDone = wins[0] >= 2 || wins[1] >= 2 || round >= 5;   // five drawn-out rounds at most
  if (!matchDone) sub = winner ? `${winner.name} GEWINNT RUNDE ${round}` : `RUNDE ${round}: UNENTSCHIEDEN`;
  else if (wins[0] === wins[1]) sub = 'UNENTSCHIEDEN';
  else sub = `${(wins[0] > wins[1] ? P : C).name} GEWINNT ${Math.max(...wins)}:${Math.min(...wins)}`;
}
function nextRound() { round++; reset(false); }

// ---------- computer opponent ----------
let ai = {}, aiT = 0;
function cpu() {
  for (const k of SHOTS) ai[k] = false;
  const d = DIFF[diffKey];
  if (C.state === 'hack') {
    if (C.t > 24 && !ai.left && !ai.up && !ai.right) { const r = Math.random(); ai[r < 0.45 ? 'left' : r < 0.7 ? 'up' : 'right'] = true; }
    return;
  }
  if (--aiT > 0) return;
  aiT = ((d.think[0] + Math.random() * (d.think[1] - d.think[0])) * (C.bo > 0 ? 3 : 1)) | 0;   // blacked out: slow to react
  const dist = Math.abs(P.x - C.x), toward = P.x < C.x ? 'left' : 'right', away = toward === 'left' ? 'right' : 'left';
  for (const k in ai) delete ai[k];                  // in place: step() already holds this object as the CPU's input
  ai.speed = d.speed;
  if (SAFE[C.state]) return;
  if (SAFE[P.state] && dist < 4.5) { aiT = 10; return; }          // no point hitting someone who is down
  const r = Math.random();
  const inc = shots.find(s => s.o === 0 && Math.sign(s.vx) === Math.sign(C.x - s.x) && Math.abs(C.x - s.x) < 6);
  if (inc && r < d.block + 0.15) {
    const q = Math.random();
    if (q < 0.4) ai.jump = true; else if (q < 0.7 && !inc.wide) ai.duck = true; else ai.block = true;
    aiT = 14; return;
  }
  if (C.ram >= RAM && dist < 10 && Math.random() < d.ult) { ai.ult = true; return; }
  if (C.ram >= CHARS[C.ch].hack && Math.random() < d.hack) { ai.hack = true; return; }
  if (P.state === 'sweep' && dist < 3.8 && r < d.block + 0.1) { ai.jump = true; aiT = 16; return; }   // hop over a sweep
  if ((MOVES[P.state] || P.state === 'grab') && dist < 3.6) {
    if (r < d.block && P.state !== 'grab') { ai.block = true; aiT = 18; return; }
    if (P.state === 'punch' && r < d.block + d.duck) { ai.duck = true; aiT = 16; return; }
  }
  if (dist > 4.5) {
    if (C.ram >= SPECIAL_COST && Math.random() < d.special && !shots.some(s => s.o === 1)) { ai.special = true; return; }
    ai[toward] = true; if (Math.random() < 0.06) ai.jump = true; return;
  }
  if (dist > 3.0) { ai[toward] = true; if (Math.random() < 0.06) ai.jump = true; return; }
  if (dist < 2.6 && Math.random() < d.throw) { ai.throw = true; if (Math.random() < 0.5) ai[away] = ai.back = true; return; }
  if (P.state === 'duck' && r < d.attack) { ai.duck = true; ai[Math.random() < 0.5 ? 'kick' : 'punch'] = true; return; }   // low attacks for a ducker
  if (r < d.attack) { if (dist > 2.4 || Math.random() < 0.4) ai.kick = true; else ai.punch = true; if (Math.random() < 0.15) ai.duck = true; }
  else if (r < d.attack + 0.15) ai[away] = ai.back = true;
  else if (r < d.attack + 0.22) ai.duck = true;
  else ai.block = true;
}

// ---------- the gym dummy and the lesson checks ----------
function dummy() {
  for (const k in ai) delete ai[k];
  const L = LESSONS[gym.i];
  if (!L || gym.ok || SAFE[C.state] || SAFE[P.state]) return;
  const dist = Math.abs(P.x - C.x), toward = P.x < C.x ? 'left' : 'right', away = toward === 'left' ? 'right' : 'left';
  ai.speed = 0.6;
  if (L.t === 'SPECIAL' && dist < 5.5) { ai[away] = ai.back = true; return; }   // the special needs room, or it turns into a grab
  if ((L.foe || L.close) && dist > 2.8) { ai[toward] = true; return; }
  if (L.foe && --aiT <= 0) { aiT = 75; ai.punch = true; }
}
function nextLesson() {
  Object.assign(gym, { i: gym.i + 1, t: 0, ok: 0, moved: 0, px: P.x, duckT: 0, blocked: false, dodged: false, hacked: false, cur: -1, curT: 0, pre: -1, sel: -1, selT: 0 });
  if (!LESSONS[gym.i]) call(P, 'GESCHAFFT!');
}
// free practice: which lesson the player's state belongs to, so the move list can light it up
const MOVE_OF = { walk: 0, back: 0, punch: 1, kick: 2, block: 3, duck: 4, cpunch: 5, sweep: 5, jump: 6, airkick: 6, special: 7, grab: 8, throw: 8, hack: 9, ult: 10 };
function gymTick(live) {
  if (!live) return;
  if (P.hp < 40) P.hp = 100;
  if (C.hp < 30) C.hp = 100;
  const L = LESSONS[gym.i], busy = P.state === 'hack' || P.state === 'ult';
  if (!L) {                                          // free practice afterwards: the RAM refills, every move shows what it was
    gym.doneT = (gym.doneT || 0) + 1;
    if (gym.doneT === 100) call(P, 'JETZT: DAS AUTO!');
    if (gym.doneT === 260) { startBonus('gym'); return; }
    if (!busy) P.ram = Math.min(RAM, P.ram + 0.02);
    const m = MOVE_OF[P.state];
    if (m !== undefined) { gym.cur = m; gym.curT = 75; } else if (gym.curT > 0) gym.curT--; else gym.cur = -1;
    // half-done body gestures: the hand already at the temple, the arms already crossing
    const pl = poseIn.label;
    gym.pre = pl === 'HACK' && P.state !== 'hack' ? 9 : pl === 'ULTIMATE' && P.state !== 'ult' ? 10 : -1;
    if (gym.selT > 0) gym.selT--;
    return;
  }
  if (gym.ok > 0) { if (--gym.ok === 0) nextLesson(); return; }
  if (L.ram && !busy) P.ram = RAM;
  gym.t++;
  if (P.state === 'walk' || P.state === 'back') gym.moved += Math.abs(P.x - gym.px);
  gym.px = P.x;
  if (P.state === 'duck') gym.duckT++;
  if (L.done(gym)) { gym.ok = 50; call(P, 'SAUBER!'); }
  else if (gym.t > 60 * 30) nextLesson();            // stuck for half a minute: on to the next one
}
function skipLesson() {
  if (mode !== 'gym' || !gym) return;
  if (LESSONS[gym.i]) nextLesson(); else reset();   // after the last one: start over
}

// ---------- input: keyboard, gamepad, body; one-shots wait in pend until a step uses them ----------
const keys = {}, pad = {}, poseIn = {}, tch = {}, remote = {}, pend = {}, latch = {};   // latch: a held key tapped between two steps still counts once
const SHOTS = ['punch', 'kick', 'jump', 'special', 'throw', 'hack', 'ult', 'bump'];
const HELD = ['left', 'right', 'up', 'block', 'duck'];
function gather() {
  const S = [keys, pad, poseIn, tch], c = {};
  for (const s of S) for (const k of SHOTS) if (s[k]) { pend[k] = true; s[k] = false; }
  for (const k of HELD) { c[k] = S.some(s => s[k]) || !!latch[k]; latch[k] = false; }
  for (const k of SHOTS) c[k] = pend[k];
  return c;
}
const KEYS = { a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right', w: 'up', arrowup: 'up', l: 'block', s: 'duck', arrowdown: 'duck' };
const TAPS = { j: 'punch', k: 'kick', w: 'jump', ' ': 'jump', arrowup: 'jump', u: 'special', i: 'throw', h: 'hack', o: 'ult' };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (KEYS[k]) keys[KEYS[k]] = latch[KEYS[k]] = true;
  if (!e.repeat) {
    if (TAPS[k]) keys[TAPS[k]] = true;
    if (postShown && postKey(k)) { e.preventDefault(); return; }
    if (k === 'escape' && mode !== 'menu') { if (mode === 'cpu' || mode === 'gym' || mode === 'bonus') setPause(!paused); else showMenu(); }
    if (paused) { if (k === 'enter' || k === ' ') setPause(false); e.preventDefault(); return; }
    if (k === 'm') soundCycle();
    if (k === 'f') toggleFs();
    if (k === 'n') skipLesson();
  }
  if (mode !== 'menu' && (k === ' ' || k.startsWith('arrow'))) e.preventDefault();
});
addEventListener('keyup', e => { const k = KEYS[e.key.toLowerCase()]; if (k) keys[k] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; for (const k in tch) tch[k] = false; });
// touch buttons (phones): data-h is held while the finger is down, data-t fires once per tap
const TOUCH = matchMedia('(pointer: coarse)').matches;
document.querySelectorAll('#pad [data-h], #pad [data-t]').forEach(b => {
  const h = b.dataset.h, t = b.dataset.t;
  const up = () => { b.classList.remove('on'); if (h) tch[h] = false; };
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); b.classList.add('on');
    try { b.setPointerCapture(e.pointerId); } catch (err) { /* no capture: pointerup still releases */ }
    if (h) tch[h] = latch[h] = true;
    if (t) tch[t] = true;
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, up);
  b.addEventListener('contextmenu', e => e.preventDefault());
});
// Xbox layout: X punch, A kick, B special, Y or LB throw, RB block, LT hack (stick picks), RT ultimate, up jumps
const padPrev = [];
let padUp = false, padNav = 0;
function pollPad() {
  const gp = [...(navigator.getGamepads?.() || [])].find(g => g && g.connected);
  if (!gp) { pad.left = pad.right = pad.up = pad.block = pad.duck = false; return; }
  const b = i => !!gp.buttons[i]?.pressed, ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  pad.left = ax < -0.4 || b(14); pad.right = ax > 0.4 || b(15);
  pad.up = ay < -0.6 || b(12); pad.duck = ay > 0.6 || b(13); pad.block = b(5);
  if (pad.up && !padUp) pad.jump = true;
  padUp = pad.up;
  const edge = (i, fn) => { const now = b(i); if (now && !padPrev[i]) fn(); padPrev[i] = now; };
  edge(2, () => (pad.punch = true)); edge(0, () => (postShown ? postPick() : (pad.kick = true))); edge(1, () => (pad.special = true));
  edge(12, () => postShown && postMove(-1)); edge(13, () => postShown && postMove(1));
  const nav = ay < -0.6 ? -1 : ay > 0.6 ? 1 : 0;      // the stick moves through the menu after the match too
  if (postShown && nav && nav !== padNav) postMove(nav);
  padNav = nav;
  edge(3, () => (pad.throw = true)); edge(4, () => (pad.throw = true));
  edge(6, () => (pad.hack = true)); edge(7, () => (pad.ult = true));
  edge(9, () => { if (mode === 'menu') startCpu('normal'); else if (postShown) postPick(); else if (mode === 'cpu' || mode === 'gym' || mode === 'bonus') setPause(!paused); });
  edge(8, () => { if (mode !== 'menu') showMenu(); });
}

// ---------- the fixed step ----------
const NONE = {};
function step() {
  steps++;
  const c1 = gather();
  if (mode === 'guest') { sendInput(c1); return; }
  if (mode === 'menu') { for (const k of SHOTS) pend[k] = false; return; }
  if (rite) { riteStep(c1); if (mode === 'host') net.send({ t: 's', s: snap() }); return; }
  if (msgT > 0 && !over) { msgT--; if (msgT === 40 && mode !== 'gym') msg = 'FIGHT!'; }
  const live = !over && msgT < 40;
  const c2 = mode === 'cpu' || mode === 'gym' ? ai : remote;
  const hk = P.state === 'hack' ? P : C.state === 'hack' ? C : null;
  if (hk && live) {                                  // hack: only the hacker moves
    if (hk === C && mode === 'cpu') cpu();
    update(hk, hk === P ? C : P, hk === P ? c1 : c2, 1);
    clearShots();
  } else if (stop > 0) stop--;
  else if (slow > 0 && slow-- % 2) { /* K.O. slow motion: every other step stands still */ }
  else {
    if (mode === 'cpu') cpu(); else if (mode === 'gym') dummy(); else if (mode === 'bonus') bonusTick();
    update(P, C, live ? c1 : NONE);
    if (mode !== 'bonus') { update(C, P, live ? c2 : NONE); separate(); } else cabStand(P);
    updateShots();
    clearShots();
    if (live && mode !== 'gym') { timer -= 1 / 60; if (timer <= 0) { timer = 0; timeUp(); } }
    if (over && ++overT > 50 && winner && ['idle', 'walk', 'block', 'duck'].includes(winner.state) && winner.y <= 0) setState(winner, 'win');
    if (over && !matchDone && overT > 170 && mode !== 'guest') nextRound();
    if (over && matchDone && overT === 150 && mode !== 'gym' && mode !== 'bonus' && !riteDone) { riteDone = true; startRite(true); }
  }
  if (gym) gymTick(live);
  if (mode === 'host') net.send({ t: 's', s: snap() });
}
function clearShots() { for (const k of SHOTS) pend[k] = remote[k] = false; }

// ---------- what gets drawn ----------
function frameOf(f) {
  switch (f.state) {
    case 'walk': return Math.floor(f.step / W.WALK_STEP) % 2 ? 'walk2' : 'walk';    // the legs move in between (world.js)
    case 'back': return Math.floor(f.step / W.WALK_STEP) % 2 ? 'back2' : 'back';
    case 'cpunch': return f.t >= 2 && f.t <= 12 ? 'cpunch' : 'crouch';
    case 'sweep': return f.t >= 4 && f.t <= 22 ? 'sweep' : 'crouch';
    case 'block': return 'block';
    case 'duck': return 'crouch';
    case 'punch': return f.t >= 2 && f.t <= 13 ? 'punch' : 'idle';
    case 'kick': return f.t >= 4 && f.t <= 20 ? 'kick' : 'idle';
    case 'jump': return 'jump';
    case 'airkick': return f.t <= MOVES.airkick.dur ? 'airkick' : 'jump';
    case 'held': return f.y > FH * 0.45 ? 'fly' : 'hit';     // lifted overhead: the flying picture, upside down via rot
    case 'hit': case 'reel': case 'stun': return 'hit';
    case 'fly': case 'land': return 'fly';
    case 'down': case 'ko': return 'down';
    case 'getup': return 'getup';
    case 'win': return 'win';
    case 'special': return f.t >= 6 ? 'special' : 'idle';
    case 'ult': return f.t < 32 ? 'ult' : 'special';
    case 'grab': return 'grab';
    case 'throw': return f.t < 8 ? 'grab' : 'throw';
    case 'hack': return 'hack';
    default: return 'idle';
  }
}
const r3 = v => Math.round(v * 1000) / 1000;
const look = f => ({ ch: f.ch, x: r3(f.x), y: r3(f.y), face: f.face, frame: frameOf(f), rot: r3(f.rot || 0), flash: f.flash, zap: f.zap,
  glitch: f.glitch, bo: f.bo, moving: f.state === 'walk' || f.state === 'back', st: r3(f.step), hp: f.hp, ram: r3(f.ram), hd: f.hidden ? 1 : 0 });
const shotLook = () => shots.map(s => ({ x: r3(s.x), y: r3(s.y), ch: s.ch, big: s.big, d: Math.sign(s.vx) }));
const hackSlot = () => (P.state === 'hack' ? 0 : C.state === 'hack' ? 1 : -1);
const snap = () => ({ P: look(P), C: look(C), sh: shotLook(), hk: hackSlot(), tm: r3(timer), msg, sub, mt: msgT, over, w: wins, dn: matchDone, st: STAGES[stageIdx][0],
  h: props.map(p => p.hits), ev: events.filter(e => steps - e.s < 20), n: evId });

// ---------- online (PeerJS, host-authoritative) ----------
const PREFIX = 'zoombrawl-v1-';
const net = { peer: null, conn: null, code: '', send(m) { if (this.conn && this.conn.open) this.conn.send(m); } };
const netInfo = $('netInfo'), linkEl = $('link');
let gs = null, lastEv = -1, lost = false;           // guest: latest snapshot, last played event
const gc = SHOTS.map(() => 0), rc = SHOTS.map(() => 0);
function sendInput(c) {
  SHOTS.forEach((k, i) => { if (c[k]) gc[i]++; pend[k] = false; });
  net.send({ t: 'i', l: c.left, r: c.right, u: c.up, b: c.block, d: c.duck, c: gc });
}
function takeInput(m) {                             // counters survive lost packets: a press counts once, late or not
  remote.left = !!m.l; remote.right = !!m.r; remote.up = !!m.u; remote.block = !!m.b; remote.duck = !!m.d;
  SHOTS.forEach((k, i) => { if ((m.c?.[i] ?? 0) > rc[i]) { remote[k] = true; rc[i] = m.c[i]; } });
}
function applySnap(s) {
  gs = s;
  if (s.st !== STAGES[stageIdx][0] || stagePending) {
    if (!stagePending) { stageIdx = STAGES.findIndex(x => x[0] === s.st); loadStage(s.st); }
    lastEv = s.n; return;
  }
  if (lastEv < 0) lastEv = s.n;
  for (const e of s.ev) if (e.id > lastEv) { play(e); lastEv = e.id; }
  lastEv = Math.max(lastEv, s.n);
  const ps = W.propStates();
  if (s.h.some((h, i) => h !== ps[i])) W.setProps(s.h);
  dressSlots(s.P.ch, s.C.ch);
}
const newCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random() * 32 | 0]).join('');
function closeNet() { try { net.conn?.close(); net.peer?.destroy(); } catch (e) { /* already gone */ } net.conn = net.peer = null; }
function hostRoom() {
  if (!window.Peer) { netInfo.textContent = 'Das Online-Modul konnte nicht laden. Prüf deine Internetverbindung.'; return; }
  closeNet(); const code = newCode();
  netInfo.textContent = 'Erstelle Raum…'; linkEl.textContent = '';
  net.peer = new Peer(PREFIX + code);
  net.peer.on('open', () => {
    net.code = code;
    netInfo.textContent = `Raumcode ${code}. Schick deinem Freund den Link oder den Code und warte hier.`;
    linkEl.textContent = location.origin + location.pathname + '?room=' + code;
  });
  net.peer.on('connection', c => {
    if (net.conn) { c.close(); return; }
    net.conn = c;
    c.on('open', () => { rc.fill(0); mode = 'host'; p2Char = myChar === 'hollis' ? 'nova' : 'hollis'; reset(); hideMenu(); });
    c.on('data', m => {
      if (m.t === 'i') takeInput(m);
      if (m.t === 'h' && CHARS[m.ch]) { p2Char = m.ch; reset(); }
      if (m.t === 'r' && matchDone) reset();
    });
    c.on('close', () => { net.conn = null; if (mode === 'host' && !matchDone) { over = matchDone = true; msg = 'VERBINDUNG WEG'; sub = ''; msgT = 1e9; } });
  });
  net.peer.on('error', e => { netInfo.textContent = 'Fehler: ' + e.type + '. Versuch es nochmal.'; });
}
function joinRoom(code) {
  if (!window.Peer) { netInfo.textContent = 'Das Online-Modul konnte nicht laden. Prüf deine Internetverbindung.'; return; }
  code = (code || '').toUpperCase().trim();
  if (code.length !== 5) { netInfo.textContent = 'Der Raumcode hat 5 Zeichen.'; return; }
  closeNet(); netInfo.textContent = `Verbinde mit Raum ${code}…`;
  net.peer = new Peer();
  net.peer.on('open', () => {
    const c = net.peer.connect(PREFIX + code, { reliable: false, serialization: 'json' });
    c.on('open', () => { net.conn = c; net.code = code; mode = 'guest'; gs = null; lastEv = -1; lost = false; c.send({ t: 'h', ch: myChar }); hideMenu(); });
    c.on('data', m => { if (m.t === 's') applySnap(m.s); });
    c.on('close', () => { net.conn = null; lost = true; });
  });
  net.peer.on('error', e => { netInfo.textContent = e.type === 'peer-unavailable' ? `Raum ${code} nicht gefunden. Code prüfen.` : 'Fehler: ' + e.type; });
}

// ---------- menu, fighters, stages, restart ----------
const STAGES = W.STAGES, menu = $('menu'), hudEl = $('hud'), stageBtn = $('stageBtn'), box = $('stageBox');
let stageQ = Promise.resolve(), stagePending = 0;    // stage loads run one after another
function loadStage(key) {
  stagePending++;
  stageQ = stageQ.then(async () => {
    const info = await W.setStage(key);
    stageW = info.W; props = info.props.map(p => ({ ...p, hits: 0 }));
    if (mode !== 'guest') reset();
  }).catch(e => console.error(e)).finally(() => { stagePending--; });
  return stageQ;
}
const isOver = () => (mode === 'guest' ? !!(gs?.dn ?? gs?.over) || lost : matchDone);   // the match, not just a round
function restart() {
  if (mode === 'guest') { if (!lost) net.send({ t: 'r' }); return; }
  if (mode === 'cpu' || mode === 'host') reset();
  else if (mode === 'bonus') startBonus(bonus.from);
}
function startCpu(d) { diffKey = d; mode = 'cpu'; chain = 0; reset(); hideMenu(); }
function startGym() { mode = 'gym'; reset(); hideMenu(); }
function hideMenu() {
  menu.hidden = true; hudEl.hidden = false; document.activeElement?.blur();
  document.body.classList.remove('inmenu'); document.body.classList.add('fight');
}
function showMenu() {
  if (paused) setPause(false);
  closeNet(); mode = 'menu'; gs = null; lost = false; reset();
  menu.hidden = false; hudEl.hidden = true; netInfo.textContent = ''; linkEl.textContent = '';
  document.body.classList.add('inmenu'); document.body.classList.remove('fight');
  for (const k in tch) tch[k] = false;
}
function pickChar(row, id) {
  if (row === 1) { myChar = id; if (cpuChar === id) cpuChar = IDS.find(x => x !== id); }
  else cpuChar = id;
  document.querySelectorAll('[data-p1]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p1 === myChar)));
  document.querySelectorAll('[data-p2]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p2 === cpuChar)));
  if (mode === 'menu') reset();
}
document.querySelectorAll('[data-p1]').forEach(b => (b.onclick = () => pickChar(1, b.dataset.p1)));
document.querySelectorAll('[data-p2]').forEach(b => (b.onclick = () => pickChar(2, b.dataset.p2)));
document.querySelectorAll('[data-d]').forEach(b => (b.onclick = () => startCpu(b.dataset.d)));
$('gymBtn').onclick = startGym;
$('bonusBtn').onclick = () => startBonus('menu');
$('gymSkip').onclick = skipLesson;
$('padMenu').onclick = () => { if (mode === 'cpu' || mode === 'gym' || mode === 'bonus') setPause(!paused); else if (mode !== 'menu') showMenu(); };
// pause (Esc, Start, the MENÜ pad button): the fight stands still, the city goes on
let paused = false;
function setPause(v) {
  if (v === paused || (v && (isOver() || mode === 'menu'))) return;
  paused = v; $('pause').hidden = !v; box.classList.toggle('post', v); document.activeElement?.blur();
  for (const k in keys) keys[k] = false; for (const k in tch) tch[k] = false;
  S.sfx('pick');
}
$('pauseGo').onclick = () => setPause(false);
$('pauseMenu').onclick = () => { setPause(false); showMenu(); };

// ---------- after the match: a small menu instead of starting over at once ----------
// it comes up once the winner has struck a pose; keys, stick, taps or holding both hands up (camera) pick
const post = $('post'), postBtns = [$('postAgain'), $('postNext'), $('postMenu')];
let postT = 0, postShown = false, postHold = false, postSel = 0;
function postMark() { postBtns.forEach((b, i) => { b.classList.toggle('sel', i === postSel); b.style.setProperty('--k', 0); }); }
function postMove(d) {
  S.sfx('move');
  const live = postBtns.filter(b => !b.hidden);
  postSel = postBtns.indexOf(live[(live.indexOf(postBtns[postSel]) + d + live.length) % live.length]); postMark();
}
function postPick(i = postSel) { postBtns[i].click(); }
function postKey(k) {
  if (k === 'arrowup' || k === 'w') postMove(-1);
  else if (k === 'arrowdown' || k === 's') postMove(1);
  else if (k === 'enter' || k === ' ' || k === 'j') postPick();
  else return false;
  return true;
}
function setPost(v) {
  if (v === postShown) return;
  postShown = v; post.hidden = !v; box.classList.toggle('post', v);
  if (!v) return;
  document.activeElement?.blur();
  const me = mode === 'guest' ? 1 : 0, w = mode === 'guest' ? gs?.w || [0, 0] : wins, res = $('postRes');
  res.textContent = mode === 'bonus' ? (bonus.view.dead ? 'BONUS GESCHAFFT' : 'ZEIT UM') : lost ? 'VERBINDUNG WEG' : w[me] > w[1 - me] ? 'SIEG' : w[me] < w[1 - me] ? 'NIEDERLAGE' : 'UNENTSCHIEDEN';
  res.classList.toggle('lose', mode === 'bonus' ? !bonus.view.dead : !lost && w[me] < w[1 - me]);
  $('postWin').textContent = (mode === 'guest' ? gs?.sub : sub) || '';
  $('postAgain').hidden = lost || (mode === 'host' && !net.conn?.open);
  $('postNext').hidden = !(mode === 'cpu' || (mode === 'bonus' && bonus.from === 'chain'));
  postSel = postBtns.findIndex(b => !b.hidden); postMark();
  $('postHint').textContent = TOUCH ? 'ANTIPPEN ZUM WÄHLEN' : '↑ ↓ UND ENTER · CONTROLLER: STEUERKREUZ UND A · KAMERA: BEIDE HÄNDE HOCH HALTEN = NOCHMAL';
}
let jingle = 'win';
const THEME = { plaza: 'street', roof: 'roof', market: 'market', sakura: 'sakura' };
function postTick(dt) {                              // called every frame from the loop
  const done = mode !== 'menu' && mode !== 'gym' && isOver();
  if (!done) postHold = false;
  if (done && postT === 0) {                         // the match just ended: a fanfare or a sad little tune
    const me = mode === 'guest' ? 1 : 0, w = mode === 'guest' ? gs?.w || [0, 0] : wins;
    jingle = mode === 'bonus' ? (bonus.view.dead ? 'win' : 'lose') : w[me] > w[1 - me] ? 'win' : 'lose';
  }
  postT = done ? postT + dt : 0;
  setPost(done && postT > (mode === 'bonus' ? 4.5 : 2.4) && !postHold && !rite);
  // music: the menu tune in the menus, each stage its own fight tune, the jingle when the match is decided
  S.music(mode === 'menu' ? 'menu' : done ? (postT < 5.5 ? jingle : 'menu') : THEME[STAGES[stageIdx][0]] || 'street');
}
function postHands(k) { if (postShown) postBtns[0].style.setProperty('--k', Math.min(1, k).toFixed(2)); }
$('postAgain').onclick = () => { postHold = true; setPost(false); restart(); };
$('postMenu').onclick = () => { setPost(false); showMenu(); };
$('postNext').onclick = () => {                       // a new opponent on the next stage; every second fight the car comes first
  postHold = true; setPost(false);
  if (mode === 'cpu' && ++chain % 2 === 0) { startBonus('chain'); return; }
  mode = 'cpu';
  const others = IDS.filter(x => x !== myChar && x !== cpuChar);
  pickChar(2, others[Math.random() * others.length | 0] || cpuChar);
  stageBtn.onclick();
};
// sound: browsers only start audio after a tap or key; every button click blips (not the touch pad)
const sndBtn = $('sndBtn'), SND = ['TON: AUS', 'TON: NUR EFFEKTE', 'TON: MUSIK + EFFEKTE'];
function soundCycle() { S.unlock(); sndBtn.textContent = SND[S.cycle()]; S.sfx('pick'); }
sndBtn.textContent = SND[S.getLevel()];
sndBtn.onclick = soundCycle;
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => S.unlock(), { capture: true });
document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && b !== sndBtn && !b.closest('#pad')) S.sfx('pick'); });
// full screen (F or the menu button) and the help panel (the ? button; remembered)
const fsBtn = $('fsBtn'), FS = document.documentElement;
function toggleFs() {
  const req = FS.requestFullscreen || FS.webkitRequestFullscreen, exit = document.exitFullscreen || document.webkitExitFullscreen;
  if (document.fullscreenElement || document.webkitFullscreenElement) exit.call(document);
  else if (req) req.call(FS).catch(() => document.body.classList.toggle('fs'));
  else document.body.classList.toggle('fs');          // iPhone: no API, just the layout
}
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => document.body.classList.toggle('fs', !!(document.fullscreenElement || document.webkitFullscreenElement)));
fsBtn.onclick = toggleFs;
const sideBtn = $('sideBtn');
function showSide(v) { document.body.classList.toggle('noside', !v); sideBtn.setAttribute('aria-expanded', String(v)); sideBtn.textContent = v ? '×' : '?'; try { localStorage.setItem('zb.side', v ? '1' : '0'); } catch (e) { /* private mode */ } }
sideBtn.onclick = () => showSide(document.body.classList.contains('noside'));
try { if (localStorage.getItem('zb.side') === '0') showSide(false); } catch (e) { /* private mode */ }
$('host').onclick = hostRoom;
$('join').onclick = () => joinRoom($('code').value);
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom($('code').value); });
stageBtn.onclick = () => {
  stageIdx = (stageIdx + 1) % STAGES.length;
  stageBtn.textContent = 'STAGE: ' + STAGES[stageIdx][1];
  loadStage(STAGES[stageIdx][0]);
};
const qRoom = new URLSearchParams(location.search).get('room');
if (qRoom) { $('code').value = qRoom.toUpperCase(); netInfo.textContent = `Einladung zu Raum ${qRoom.toUpperCase()}. Kämpfer wählen, dann BEITRETEN drücken.`; }

// ---------- HUD ----------
const H = {}; for (const id of ['h1', 'h2', 'g1', 'g2', 't1', 't2', 'n1', 'n2', 'r1', 'r2', 'w1', 'w2', 'time', 'msg', 'sub', 'hint', 'call', 'hackMenu', 'gym', 'gymFig', 'gymN', 'gymT', 'gymB', 'gymK', 'gymSkip']) H[id] = $(id);
// gym stick figure, 13 points in a 100 x 112 box: head, shoulders L/R, elbows, hands, hips, knees, feet (L/R as seen on screen)
const FIG = {
  stand:  [[50, 14], [40, 28], [60, 28], [36, 43], [64, 43], [37, 57], [63, 57], [44, 58], [56, 58], [43, 79], [57, 79], [42, 100], [58, 100]],
  guard:  [[50, 14], [40, 28], [60, 28], [34, 42], [66, 42], [43, 27], [57, 27], [44, 58], [56, 58], [42, 79], [58, 79], [40, 100], [60, 100]],
  punch:  [[50, 14], [40, 28], [60, 28], [34, 42], [78, 28], [43, 27], [95, 27], [44, 58], [56, 58], [42, 79], [58, 79], [40, 100], [60, 100]],
  kick:   [[50, 14], [40, 28], [60, 28], [34, 42], [66, 42], [43, 27], [57, 27], [44, 58], [56, 58], [42, 79], [68, 60], [40, 100], [72, 80]],
  block:  [[50, 14], [40, 28], [60, 28], [37, 28], [63, 28], [46, 13], [54, 13], [44, 58], [56, 58], [43, 79], [57, 79], [42, 100], [58, 100]],
  duck:   [[50, 42], [40, 54], [60, 54], [34, 66], [66, 66], [43, 54], [57, 54], [43, 78], [57, 78], [30, 86], [70, 86], [38, 100], [62, 100]],
  dpunch: [[50, 42], [40, 54], [60, 54], [34, 66], [78, 54], [43, 54], [95, 53], [43, 78], [57, 78], [30, 86], [70, 86], [38, 100], [62, 100]],
  dsweep: [[48, 42], [38, 54], [58, 54], [32, 66], [64, 66], [41, 54], [55, 54], [41, 78], [55, 78], [30, 86], [76, 94], [38, 100], [97, 100]],
  jump:   [[50, -2], [40, 12], [60, 12], [33, 2], [67, 2], [36, -8], [64, -8], [44, 42], [56, 42], [37, 58], [63, 58], [42, 78], [58, 78]],
  both:   [[50, 14], [40, 28], [60, 28], [23, 29], [77, 29], [6, 28], [94, 28], [44, 58], [56, 58], [42, 79], [58, 79], [40, 100], [60, 100]],
  temple: [[50, 14], [40, 28], [60, 28], [28, 22], [64, 43], [41, 10], [63, 57], [44, 58], [56, 58], [43, 79], [57, 79], [42, 100], [58, 100]],
  point:  [[50, 14], [40, 28], [60, 28], [28, 22], [77, 28], [41, 10], [95, 24], [44, 58], [56, 58], [43, 79], [57, 79], [42, 100], [58, 100]],
  cross:  [[50, 14], [40, 28], [60, 28], [33, 9], [67, 9], [60, -6], [40, -6], [44, 58], [56, 58], [43, 79], [57, 79], [42, 100], [58, 100]],
};
const lean = dx => FIG.stand.map(([x, y], i) => [x + dx * (i < 7 ? 1 : i < 9 ? 0.5 : 0.15), y]);
FIG.leanL = lean(-11); FIG.leanR = lean(11);
const BONES = [[1, 2], [1, 3], [3, 5], [2, 4], [4, 6], [1, 7], [2, 8], [7, 8], [7, 9], [9, 11], [8, 10], [10, 12]];
const figCtx = H.gymFig.getContext('2d');
function drawFig(seq, t) {                           // loops through the poses: a quick move, then a hold
  const n = seq.length, u = (t / 0.9) % n, i = Math.floor(u), k = Math.min(1, (u - i) / 0.3), e = k * k * (3 - 2 * k);
  const a = FIG[seq[(i + n - 1) % n]], b = FIG[seq[i]], p = a.map((q, j) => [q[0] + (b[j][0] - q[0]) * e, q[1] + (b[j][1] - q[1]) * e + 12]);
  const g = figCtx; g.clearRect(0, 0, 100, 124);
  g.lineCap = 'round'; g.lineWidth = 5; g.strokeStyle = '#36e2cf';
  g.beginPath();
  for (const [s, d] of BONES) { g.moveTo(p[s][0], p[s][1]); g.lineTo(p[d][0], p[d][1]); }
  g.moveTo(p[0][0], p[0][1] + 7); g.lineTo((p[1][0] + p[2][0]) / 2, (p[1][1] + p[2][1]) / 2);
  g.stroke();
  g.beginPath(); g.arc(p[0][0], p[0][1], 7.5, 0, Math.PI * 2); g.fillStyle = '#36e2cf'; g.fill();
  g.fillStyle = '#ffb13b'; for (const j of [5, 6, 11, 12]) { g.beginPath(); g.arc(p[j][0], p[j][1], 4, 0, Math.PI * 2); g.fill(); }
}
let gymShown = '';
const keyText = L => (TOUCH ? 'Knopf: ' + L.tap : `Taste ${L.key} · Controller ${L.pad}`);
const PRE = { 9: 'Hand bleibt an der Schläfe. Jetzt mit der anderen Hand nach links, oben oder rechts zeigen', 10: 'Arme gekreuzt über dem Kopf halten…' };
// the move list of free practice: one tile per lesson, lit while that move happens; a tap shows how it goes
const gymList = $('gymList');
gymList.innerHTML = LESSONS.map((L, i) => `<button type="button" data-i="${i}">${L.t}</button>`).join('');
const tiles = [...gymList.children];
tiles.forEach(b => (b.onclick = () => { if (gym) { gym.sel = +b.dataset.i; gym.selT = 360; } }));
function gymHud() {
  const on = mode === 'gym' && !!gym;
  H.gym.hidden = !on;
  if (!on) { gymShown = ''; return; }
  const L = LESSONS[gym.i];
  const show = L ? -1 : gym.pre >= 0 ? gym.pre : gym.cur >= 0 ? gym.cur : gym.selT > 0 ? gym.sel : -1;
  const why = L ? '' : gym.pre >= 0 ? 'pre' : gym.cur >= 0 ? 'cur' : show >= 0 ? 'sel' : 'idle';
  const key = L ? gym.i + (gym.ok ? 'ok' : '') : why + show;
  if (key !== gymShown) {
    gymShown = key;
    H.gym.classList.toggle('ok', !!(L && gym.ok) || why === 'cur');
    H.gym.classList.toggle('free', !L);
    gymList.hidden = !!L;
    tiles.forEach((b, i) => { b.classList.toggle('on', i === show && why === 'cur'); b.classList.toggle('pre', i === show && why === 'pre'); b.classList.toggle('sel', i === show && why === 'sel'); });
    if (L) {
      H.gymN.textContent = gym.ok ? '✓ SAUBER!' : `ÜBUNG ${gym.i + 1} VON ${LESSONS.length}`;
      H.gymT.textContent = L.t; H.gymB.textContent = L.b; H.gymK.textContent = keyText(L);
      H.gymSkip.textContent = 'WEITER ▶';
    } else if (show >= 0) {
      const M = LESSONS[show];
      H.gymN.textContent = why === 'cur' ? 'DU MACHST GERADE' : why === 'pre' ? 'GLEICH…' : "SO GEHT'S";
      H.gymT.textContent = M.t + (why === 'cur' ? '!' : '');
      H.gymB.textContent = why === 'pre' ? PRE[show] : M.b; H.gymK.textContent = keyText(M);
      H.gymSkip.textContent = 'ÜBUNGEN NOCHMAL';
    } else {
      H.gymN.textContent = 'GESCHAFFT · FREIES TRAINING'; H.gymT.textContent = 'MACH WAS!';
      H.gymB.textContent = 'Jede Bewegung leuchtet unten auf. Tipp auf ein Feld, um zu sehen, wie sie geht. Die RAM lädt sich von selbst.';
      H.gymK.textContent = TOUCH ? 'MENÜ-Knopf = zurück' : 'ESC = Menü · N = Übungen nochmal';
      H.gymSkip.textContent = 'ÜBUNGEN NOCHMAL';
    }
  }
  drawFig(L ? L.seq : show >= 0 ? LESSONS[show].seq : ['guard', 'punch', 'guard', 'kick'], clock);
}
let winsShown = '';
function winPips(w) {                                // two diamonds per fighter: round wins
  const key = mode === 'gym' || mode === 'bonus' ? 'gym' : w.join();
  if (key === winsShown) return;
  winsShown = key;
  [H.w1, H.w2].forEach((el, s) => (el.innerHTML = mode === 'gym' || mode === 'bonus' ? '' : [0, 1].map(i => `<i class="${w[s] > i ? 'on' : ''}"></i>`).join('')));
}
for (const r of [H.r1, H.r2]) r.innerHTML = '<i>RAM</i>' + '<b></b>'.repeat(RAM);
let lag1 = 100, lag2 = 100, shownMsg = '', callT = 0;
function showCall(text, slot) { H.call.textContent = text; H.call.dataset.side = slot; H.call.classList.remove('pop'); void H.call.offsetWidth; H.call.classList.add('pop'); callT = 1.4; }
function ramCells(el, ram, cost) {                 // the label says what the RAM is good for right now
  const lab = ram >= RAM ? 'ULTI' : ram >= cost ? 'HACK' : ram >= SPECIAL_COST ? 'SPEZ' : 'RAM';
  if (el.firstChild.textContent !== lab) el.firstChild.textContent = lab;
  el.classList.toggle('ready', ram >= cost);
  el.querySelectorAll('b').forEach((b, i) => { b.className = ram >= i + 1 ? 'on' : ram > i ? 'part' : ''; if (ram > i && ram < i + 1) b.style.setProperty('--p', (ram - i).toFixed(2)); });
  el.classList.toggle('full', ram >= RAM);
}
function hud(a, b, tm, m, s, mt, ov, hk, dt) {
  if (mode === 'bonus') {                            // the car's bar: the loose parts are the first half, the body the second
    const ids = Object.keys(CAR_PARTS).filter(k => k !== 'body'), parts = ids.reduce((q, k) => q + bonus.hp[k], 0) / ids.reduce((q, k) => q + CAR_PARTS[k][0], 0);
    b = { ...b, hp: bonus.hp.body <= 0 ? 0 : 50 * parts + 50 * bonus.hp.body / CAR_PARTS.body[0], ram: 0 };
  }
  lag1 = Math.max(a.hp, lag1 - 0.35); lag2 = Math.max(b.hp, lag2 - 0.35);
  H.h1.style.width = a.hp + '%'; H.h2.style.width = b.hp + '%'; H.g1.style.width = lag1 + '%'; H.g2.style.width = lag2 + '%';
  H.n1.textContent = CHARS[a.ch].name; H.n2.textContent = mode === 'bonus' ? 'AUTO' : CHARS[b.ch].name;
  ramCells(H.r1, a.ram, CHARS[a.ch].hack); ramCells(H.r2, b.ram, CHARS[b.ch].hack);
  const tt = mode === 'gym' ? 'GYM' : String(Math.ceil(tm));
  if (H.time.textContent !== tt) { H.time.textContent = tt; H.time.classList.toggle('word', mode === 'gym'); }
  winPips(mode === 'guest' ? gs?.w || [0, 0] : wins);
  gymHud();
  const text = mt > 0 ? m : '';
  if (text !== shownMsg) {
    shownMsg = text; H.msg.textContent = text; H.msg.classList.remove('pop'); void H.msg.offsetWidth; if (text) H.msg.classList.add('pop');
    const say = text.startsWith('RUNDE') ? 'round' : { 'FIGHT!': 'fight', 'K.O.': 'ko', 'ZEIT!': 'time' }[text];
    if (say) S.sfx(say);
  }
  H.sub.textContent = ov ? s : '';
  if (callT > 0 && (callT -= dt) <= 0) H.call.textContent = '';
  const me = mode === 'guest' ? 1 : 0, on = net.conn?.open;
  H.hackMenu.hidden = hk !== me;                   // only the hacker sees the three choices
  box.classList.toggle('hackview', hk >= 0);
  const myBo = (me ? b : a).bo > 0;
  box.classList.toggle('bo', myBo && Math.random() < 0.4);
  if (mode === 'cpu') { H.t1.textContent = 'DU'; H.t2.textContent = 'CPU · ' + DIFF[diffKey].label; }
  else if (mode === 'gym') { H.t1.textContent = 'DU'; H.t2.textContent = 'DUMMY'; }
  else if (mode === 'bonus') { H.t1.textContent = 'DU'; H.t2.textContent = 'BONUS'; }
  else if (mode === 'host') { H.t1.textContent = 'DU'; H.t2.textContent = on ? 'ONLINE' : 'GETRENNT'; }
  else if (mode === 'guest') { H.t1.textContent = on ? 'ONLINE' : 'GETRENNT'; H.t2.textContent = 'DU'; }
}

// ---------- start ----------
await W.preload([...new Set([myChar, cpuChar])]);   // the rest load in the background
W.preload(IDS);
const slots = [await W.makeSlot(myChar, CHARS[myChar].idle), await W.makeSlot(cpuChar, CHARS[cpuChar].idle)];
const flyW = [0, 0];
let dressed = '';
function dressSlots(a, b) {                          // put the right characters into the two sprites
  const key = a + '|' + b;
  if (key === dressed) return;
  dressed = key;
  Promise.all([W.setChar(slots[0], a, CHARS[a].idle), W.setChar(slots[1], b, CHARS[b].idle, a === b)])
    .then(() => { flyW[0] = W.flyWidth(slots[0]); flyW[1] = W.flyWidth(slots[1]); });
}
reset();
await loadStage(STAGES[0][0]);
pickChar(1, myChar);
initPose({ button: [$('camBtn'), $('camMenu')], status: [$('status'), $('camInfo')], meter: $('meter'), video: $('cam'), overlay: $('overlay'), out: poseIn, hooks: { isOver: () => postShown, restart: () => postPick(0), hold: postHands } });
document.body.classList.add('ready');
window.zb = { get P() { return P; }, get C() { return C; }, get props() { return props; }, get shots() { return shots; }, get mode() { return mode; }, get over() { return over; }, get steps() { return steps; } }; // for testing in the console

let acc = 0, last = performance.now(), clock = 0;
function loop(now) {
  const ms = Math.max(0, Math.min(100, now - last)); last = now; acc += ms; clock += ms / 1000;   // the first rAF stamp can lie before `last`
  pollPad();
  while (acc >= STEP) { if (!paused) step(); acc -= STEP; }
  let a, b, sh, hk;
  if (mode === 'guest' && gs) { a = gs.P; b = gs.C; sh = gs.sh || []; hk = gs.hk ?? -1; }
  else { a = look(P); b = look(C); sh = shotLook(); hk = hackSlot(); }
  W.showFighter(slots[0], a); W.showFighter(slots[1], b); W.showShots(sh); W.showCar(mode === 'bonus' ? bonus.view : null);
  W.frame(ms / 1000, mode === 'menu' ? Math.sin(clock * 0.07) * 14 : mode === 'bonus' ? a.x : (a.x + b.x) / 2);
  const dt = ms / 1000;
  if (mode === 'guest') {
    if (lost) hud(a, b, gs?.tm ?? 99, 'VERBINDUNG WEG', '', 1, true, -1, dt);
    else if (gs) hud(a, b, gs.tm, gs.msg, gs.sub, gs.mt, gs.over, hk, dt);
    else hud(a, b, 99, 'VERBINDE…', '', 1, false, -1, dt);
  } else if (mode !== 'menu') hud(a, b, timer, msg, sub, msgT, over, hk, dt);
  postTick(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
