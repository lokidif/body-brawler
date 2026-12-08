// Zoombrawl side-scrolling 2.5D demo.
// The fight runs on a real 3D walkway (y = 0, fighters on z = 0, 2 units = 1 m). Behind them stand a railing and props
// at their real size, further back building clusters and a skyline panorama. The camera follows the fighters along a
// stage about two and a half screens wide, so every layer slides at its own speed. Everything is rendered on a coarse
// pixel grid, bloom goes on the lights, and sparks and debris are laid on top as hard pixels.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ASSETS } from './stages.js?v=8';
const VER = 'v8';                                     // bump with every published change so no browser keeps old pictures

const box = document.getElementById('hero');
const canvas = document.getElementById('gl');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const FH = 3.6;                                        // fighter height: 1.8 m
const FOV = 35, CAM_Z = 20, CAM_Y = 2.3, LOOK_Y = 2.9;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b1820, 0.011);
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 700);
camera.position.set(0, CAM_Y, CAM_Z);
const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const viewH = z => 2 * (CAM_Z - z) * tan;              // visible height at depth z
const halfW = (z = 0) => viewH(z) * camera.aspect / 2; // half the visible width at depth z
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;

const loader = new THREE.TextureLoader();
const cache = new Map();
const tex = src => {
  if (!cache.has(src)) cache.set(src, new Promise((ok, bad) => loader.load(`${src}?${VER}`, t => {
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; ok(t);
  }, undefined, bad)));
  return cache.get(src);
};

// ---------- stage layouts: [prop, x, z, mirrored] ----------
const LAYOUT = {
  plaza: {
    W: 64, fog: 0x0b1820, sky: 0x0d1724, railZ: -5.2, front: 9, edge: 'bridge', strip: 0xff9a3c,
    props: [['tree', -30, -4.4], ['vending', -23, -4.0], ['lamp', -17.5, -4.2], ['bench', -12, -3.8], ['tree', -5, -4.6, true],
            ['lamp', 3, -4.2, true], ['stall', 10.5, -3.9], ['vending', 18, -4.0, true], ['bench', 23, -3.8, true], ['tree', 30, -4.4, true]],
    breakables: [['cab', 7], ['cr', -8.5], ['cr', 25], ['cab', -21]],
    vents: [[10.5, 4.6, -3.5, 0.8]], drips: [[2.15, -5.0, 0], [0, 9.5, -30]],
  },
  roof: {
    W: 64, fog: 0x170f0c, sky: 0x1a100d, railZ: -5.2, front: 9, edge: 'facade', strip: 0xff4a3a,
    props: [['dish', -29, -4.4], ['shed', -21.5, -4.2], ['ac', -14, -3.9], ['tank', -6, -4.5], ['bar', 8.5, -3.9],
            ['ac', 17, -3.9, true], ['tank', 23.5, -4.5, true], ['dish', 30, -4.4, true]],
    breakables: [['cab', 6.5], ['cr', -9], ['cr', 26], ['cab', -24]],
    vents: [[8.5, 4.4, -3.5, 0.8], [-14, 3.8, -3.6, 0.6]], drips: [[1.9, -5.0, 0], [0, 9.5, -30]],
  },
  market: {
    W: 64, fog: 0x170c14, sky: 0x1a0d18, railZ: -5.8, front: 16, edge: null, train: true,
    props: [['lanterns', -27, -4.2], ['tech', -19, -4.0], ['pillar', -11, -4.8], ['food', 7, -4.0], ['lanterns', 14, -4.2, true],
            ['pillar', 21, -4.8, true], ['tech', 28, -4.0, true], ['barrels', -2, -4.0]],
    breakables: [['cab', 6.5], ['cr', -8], ['cr', 24], ['cab', -22]],
    vents: [[7, 4.2, -3.5, 0.9]], drips: [[5.6, -5.5, 0]],
  },
};

// ---------- sprites: world size follows pixel size, so every pose of a character keeps one scale ----------
const DIM = 0.72;                                      // sit the fighters into the night so only real lights bloom
// idle life without extra frames: the vertex shader lowers and sways only the upper body, the feet stay planted
function bobShader(m) {
  const bob = { value: new THREE.Vector3(0, 0, 1) };
  m.material.onBeforeCompile = s => {
    s.uniforms.uBob = bob;
    s.vertexShader = 'uniform vec3 uBob;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float bw = smoothstep(0.28, 1.0, clamp(position.y / uBob.z, 0.0, 1.0));
      transformed.y -= uBob.x * bw * uBob.z;
      transformed.x += uBob.y * bw * uBob.z;`);
  };
  m.userData.bob = bob.value;
}
function sprite(t, heightWorld, { dim = DIM, bob = false, upp } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5 }));
  m.material.color.setScalar(dim);
  if (bob) bobShader(m);
  m.userData.upp = upp ?? heightWorld / t.image.height;   // world units per sprite pixel
  fit(m, t);
  return m;
}
function fit(m, t) {
  const u = m.userData.upp, w = t.image.width * u, h = t.image.height * u;
  m.material.map = t; m.geometry.dispose();
  m.geometry = new THREE.PlaneGeometry(w, h, 1, m.userData.bob ? 12 : 1); m.geometry.translate(0, h / 2, 0); // feet at the origin
  m.userData.w = w; m.userData.h = h;
  if (m.userData.bob) m.userData.bob.z = h;
}
const setSprite = (m, t) => { if (m.material.map !== t) fit(m, t); };
const UPP = FH / 118;                                  // the props were cut to the fighters' pixel density

function blobShadow(w) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.scale.set(w, 0.55, 1); m.position.y = 0.03; m.renderOrder = 1;
  return m;
}

// ---------- 3D flying cars ----------
function makeCar(paint, scale) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: paint, roughness: 0.35, metalness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0b0f14, roughness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a2a2a, emissive: 0x36e2cf, emissiveIntensity: 0.5 });
  const head = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.6, 2.6) });
  const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.4) });
  const under = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.6, 2.4) });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.42, 2.4), metal);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.5), metal); nose.position.set(0, -0.06, 1.35);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.36, 1.1), glass); cab.position.set(0, 0.36, -0.1);
  const pods = [-0.62, 0.62].map(x => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 1.7), dark); p.position.set(x, -0.18, 0); return p; });
  const glow = [-0.62, 0.62].map(x => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 1.4), under); p.position.set(x, -0.32, 0); return p; });
  const hl = [-0.32, 0.32].map(x => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.05), head); p.position.set(x, 0, 1.61); return p; });
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.05), tail); tl.position.set(0, 0.06, -1.21);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.4, 7, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.rotation.x = -Math.PI / 2; beam.position.set(0, -0.1, 5.1);
  g.add(body, nose, cab, ...pods, ...glow, ...hl, tl, beam);
  g.scale.setScalar(scale);
  scene.add(g);
  return g;
}
const cars = [];
function lane(points, speed, paint, scale, offset = 0) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  cars.push({ car: makeCar(paint, scale), curve, speed, t: offset });
}
function updateCars(dt) {
  for (const c of cars) {
    c.t = (c.t + dt * c.speed) % 1;
    const p = c.curve.getPointAt(c.t), q = c.curve.getPointAt(Math.min(c.t + 0.002, 1));
    c.car.position.copy(p);
    if (c.t < 0.998) c.car.lookAt(q);
    c.car.rotateZ(Math.sin(c.t * 9) * 0.04);
  }
}
lane([[-160, 20, -95], [-40, 18, -88], [60, 21, -92], [160, 19, -86]], 0.02, 0x2a3140, 2.2, 0.0);
lane([[160, 24, -100], [40, 22, -90], [-60, 23, -96], [-160, 21, -98]], 0.018, 0x302a2a, 2.2, 0.5);
lane([[120, 28, -110], [40, 16, -60], [0, 10, -28], [-30, 8.5, -16], [-120, 9, -14]], 0.035, 0xd97a1f, 1.5, 0.2);
lane([[-120, 8, -11], [-20, 7.4, -9], [30, 8.2, -10], [120, 9, -12]], 0.04, 0x1f4a7a, 1.2, 0.65);
lane([[-160, 13, -55], [0, 14, -50], [160, 13, -52]], 0.025, 0x40303a, 1.6, 0.35);

// ---------- steam (soft, it is vapour) ----------
function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const SOFT = softTex();
function steamVent(group, pos, size, tint = 0xd8e8f0, count = 22) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: SOFT, color: tint, transparent: true, depthWrite: false, opacity: 0 }));
    s.userData = { life: Math.random(), seed: Math.random() };
    group.add(s); parts.push(s);
  }
  return { pos, size, parts };
}
function updateSteam(v, dt, wind) {
  for (const s of v.parts) {
    const u = s.userData; u.life += dt / (3.2 + u.seed);
    if (u.life > 1) { u.life = 0; u.seed = Math.random(); }
    const k = u.life;
    s.position.set(v.pos.x + (u.seed - 0.5) * v.size * 0.4 + wind * k * v.size * 2.2, v.pos.y + k * v.size * 4, v.pos.z);
    s.scale.setScalar(v.size * (0.5 + k * 2.2));
    s.material.opacity = Math.sin(Math.PI * k) * 0.26;
  }
}

// ---------- sparks and debris: hard pixels, laid over the bloomed image ----------
const fxScene = new THREE.Scene();
const MAXP = 900, parts = [];
const buf = n => ({ pos: new Float32Array(MAXP * n), col: new Float32Array(MAXP * n) });
const lineB = buf(6), glowB = buf(3), chunkB = buf(3);
function geo(b) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(b.col, 3));
  g.setDrawRange(0, 0); return g;
}
// glowing bits add light and leave alpha alone; solid shards write alpha 1 and cover what is behind them
const ADD = { vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const sparkLines = new THREE.LineSegments(geo(lineB), new THREE.LineBasicMaterial(ADD));
const glowPts = new THREE.Points(geo(glowB), new THREE.PointsMaterial({ ...ADD, size: 2, sizeAttenuation: false }));
const chunkPts = new THREE.Points(geo(chunkB), new THREE.PointsMaterial({ vertexColors: true, size: 2, sizeAttenuation: false }));
for (const o of [sparkLines, glowPts, chunkPts]) { o.frustumCulled = false; fxScene.add(o); }

const C = (r, g, b) => new THREE.Color(r, g, b);
const ELECTRIC = [C(2.2, 2.0, 1.3), C(2.0, 1.4, 0.4), C(0.6, 1.9, 2.2)];
const HOT = [C(2.0, 1.6, 0.7), C(1.8, 0.8, 0.2)];
const CYAN = [C(0.5, 1.9, 2.1), C(1.2, 2.1, 2.2)];
const METAL = [0x5c636b, 0x3a4048, 0xb8a03a, 0x22272d].map(h => new THREE.Color(h));
const PLASTIC = [0xc4581a, 0x8a3a12, 0xe08a2a, 0x5a2610, 0x2bb3a8].map(h => new THREE.Color(h));
const DUST = [C(0.2, 0.22, 0.25), C(0.14, 0.16, 0.18)];
const pick = a => a[Math.floor(Math.random() * a.length)];

function emit(kind, p, v, color, life, grav = 22, drag = 0) {
  if (parts.length < MAXP) parts.push({ kind, p: p.clone(), v, c: color.clone(), life, max: life, grav, drag });
}
function sparks(at, away, n, pal, speed = 11) {
  for (let i = 0; i < n; i++) {
    const s = rnd(0.3, 1) * speed;
    emit('spark', at, new THREE.Vector3(away * s * rnd(0.1, 0.9) + rnd(-0.45, 0.45) * s, rnd(-0.1, 1) * s, rnd(-0.2, 0.6) * s), pick(pal), rnd(0.25, 0.7));
  }
}
function embers(at, n, pal) {
  for (let i = 0; i < n; i++) emit('glow', at, new THREE.Vector3(rnd(-3, 3), rnd(0, 5), rnd(-1, 1.5)), pick(pal), rnd(0.4, 0.9), 9);
}
function shards(at, away, n, pal, speed = 7) {
  for (let i = 0; i < n; i++) {
    const s = rnd(0.3, 1) * speed;
    emit('chunk', at, new THREE.Vector3(away * s * rnd(0, 0.8) + rnd(-0.4, 0.4) * s, rnd(0.2, 1) * s, rnd(-0.2, 0.7) * s), pick(pal), rnd(1.4, 2.6), 20);
  }
}
function dust(at, n) {
  for (let i = 0; i < n; i++) emit('glow', at, new THREE.Vector3(rnd(-2.2, 2.2), rnd(0.2, 1.2), rnd(-0.5, 0.8)), pick(DUST), rnd(0.4, 0.8), -0.8, 2.5);
}
function updateParts(dt) {
  let nl = 0, ng = 0, nc = 0;
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i];
    q.life -= dt;
    if (q.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
    q.v.y -= q.grav * dt;
    if (q.drag) q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt));
    q.p.addScaledVector(q.v, dt);
    if (q.p.y < 0 && q.v.y < 0) { q.p.y = 0; q.v.y *= -0.3; q.v.x *= 0.5; q.v.z *= 0.5; } // bounce on the walkway
    const k = q.life / q.max;
    if (q.kind === 'spark') {
      const f = (0.35 + 0.65 * k) * (Math.random() > 0.15 ? 1 : 0.4), o = nl * 6, t = 0.022;
      lineB.pos[o] = q.p.x; lineB.pos[o + 1] = q.p.y; lineB.pos[o + 2] = q.p.z;
      lineB.pos[o + 3] = q.p.x - q.v.x * t; lineB.pos[o + 4] = q.p.y - q.v.y * t; lineB.pos[o + 5] = q.p.z - q.v.z * t;
      lineB.col[o] = q.c.r * f; lineB.col[o + 1] = q.c.g * f; lineB.col[o + 2] = q.c.b * f;
      lineB.col[o + 3] = q.c.r * f * 0.45; lineB.col[o + 4] = q.c.g * f * 0.45; lineB.col[o + 5] = q.c.b * f * 0.45;
      nl++;
    } else {
      const B = q.kind === 'glow' ? glowB : chunkB, n = q.kind === 'glow' ? ng++ : nc++, o = n * 3;
      const f = q.kind === 'glow' ? k : 1;
      B.pos[o] = q.p.x; B.pos[o + 1] = q.p.y; B.pos[o + 2] = q.p.z;
      B.col[o] = q.c.r * f; B.col[o + 1] = q.c.g * f; B.col[o + 2] = q.c.b * f;
    }
  }
  for (const [o, n] of [[sparkLines, nl * 2], [glowPts, ng], [chunkPts, nc]]) {
    o.geometry.setDrawRange(0, n);
    o.geometry.attributes.position.needsUpdate = o.geometry.attributes.color.needsUpdate = true;
  }
}

// ---------- water: rain, drips off the railing and the walkway edge, splashes ----------
let stage = null, building = null;
const RAIN = 1800, rainPos = new Float32Array(RAIN * 6), drops = [];
for (let i = 0; i < RAIN; i++) drops.push({ x: rnd(-50, 50), y: rnd(-8, 32), z: rnd(-70, 14), v: rnd(22, 32) });
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.3, depthWrite: false }));
rain.frustumCulled = false; scene.add(rain);
function updateRain(dt) {
  const cx = camera.position.x, front = stage ? stage.C.front : 5, z0 = stage ? stage.C.railZ - 0.8 : -6;
  for (let i = 0; i < RAIN; i++) {
    const d = drops[i];
    d.y -= d.v * dt; d.x -= d.v * 0.18 * dt;
    const onDeck = d.z > z0 && d.z < front;
    if (d.y < (onDeck ? 0 : -30)) {
      if (onDeck && Math.random() < 0.35) splash(d.x, d.z);
      d.y = 32; d.x = cx + rnd(-50, 50);
    }
    if (Math.abs(d.x - cx) > 55) d.x = cx + rnd(-50, 50);
    const o = i * 6, len = 0.045 * d.v;
    rainPos[o] = d.x; rainPos[o + 1] = d.y; rainPos[o + 2] = d.z;
    rainPos[o + 3] = d.x + len * 0.18; rainPos[o + 4] = d.y + len; rainPos[o + 5] = d.z;
  }
  rainGeo.attributes.position.needsUpdate = true;
}
// tiny water pixels in the main scene: dim enough to stay out of the bloom
const WMAX = 1200, wPos = new Float32Array(WMAX * 3), water = [];
const wGeo = new THREE.BufferGeometry(); wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3)); wGeo.setDrawRange(0, 0);
const wPts = new THREE.Points(wGeo, new THREE.PointsMaterial({ color: new THREE.Color(0.6, 0.73, 0.84), size: 1, sizeAttenuation: false, fog: false }));
wPts.frustumCulled = false; scene.add(wPts);
function splash(x, z) {
  for (let i = 0; i < 3 && water.length < WMAX - 60; i++)
    water.push({ p: new THREE.Vector3(x, 0.02, z), v: new THREE.Vector3(rnd(-1.4, 1.4), rnd(1.2, 2.6), rnd(-0.4, 0.4)), life: rnd(0.12, 0.22) });
}
let dripLines = [];
function updateWater(dt) {
  const cx = camera.position.x;
  let n = 0;
  for (const L of dripLines) {                     // drops gather on the rail, hang for a moment, then let go
    const hw = halfW(L.z) * 1.1;
    for (const d of L.drops) {
      d.t -= dt;
      if (d.t <= 0 && !d.falling) { d.falling = true; d.vy = 0; }
      if (d.falling) {
        d.vy -= 26 * dt; d.y += d.vy * dt;
        if (d.y <= L.floor) {
          if (L.floor === 0) splash(d.x, d.z);
          Object.assign(d, { x: cx + rnd(-hw, hw), y: L.y, t: rnd(0.3, 2.2), falling: false });
        }
      }
      if (Math.abs(d.x - cx) > hw * 1.3) d.x = cx + rnd(-hw, hw);
      if (d.falling) {                             // a falling drop is a short 3-pixel streak
        for (let k = 0; k < 3; k++) { wPos[n * 3] = d.x; wPos[n * 3 + 1] = d.y + k * 0.06; wPos[n * 3 + 2] = d.z; n++; }
      } else { wPos[n * 3] = d.x; wPos[n * 3 + 1] = d.y - 0.05 * (1 - Math.min(1, d.t)); wPos[n * 3 + 2] = d.z; n++; }
    }
  }
  for (let i = water.length - 1; i >= 0; i--) {
    const w = water[i]; w.life -= dt;
    if (w.life <= 0) { water[i] = water[water.length - 1]; water.pop(); continue; }
    w.v.y -= 18 * dt; w.p.addScaledVector(w.v, dt);
    if (n < WMAX) { wPos[n * 3] = w.p.x; wPos[n * 3 + 1] = Math.max(0.02, w.p.y); wPos[n * 3 + 2] = w.p.z; n++; }
  }
  wGeo.setDrawRange(0, n); wGeo.attributes.position.needsUpdate = true;
}

// ---------- post: scene on a coarse pixel grid, bloom on lights, then hard-pixel sparks ----------
class PixelScenePass extends Pass {
  constructor() {
    super();
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.quad = new FullScreenQuad(new THREE.MeshBasicMaterial({ map: this.rt.texture }));
  }
  setGrid(w, h) { this.rt.setSize(w, h); }
  render(r, write) {
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
    r.setRenderTarget(this.renderToScreen ? null : write); this.quad.render(r);
  }
}
class PixelFxPass extends Pass {
  constructor() {
    super(); this.needsSwap = false;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.quad = new FullScreenQuad(new THREE.MeshBasicMaterial({ map: this.rt.texture, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); // premultiplied: glow adds, shards cover
    this.cc = new THREE.Color();
  }
  setGrid(w, h) { this.rt.setSize(w, h); }
  render(r, write, read) {
    const ac = r.autoClear, ca = r.getClearAlpha(); r.getClearColor(this.cc);
    r.setRenderTarget(this.rt); r.setClearColor(0x000000, 0); r.clear(); r.render(fxScene, camera);
    r.autoClear = false; r.setRenderTarget(this.renderToScreen ? null : read); this.quad.render(r);
    r.autoClear = ac; r.setClearColor(this.cc, ca);
  }
}
const composer = new EffectComposer(renderer);
const pix = new PixelScenePass();
const bloom = new UnrealBloomPass(new THREE.Vector2(960, 540), 0.85, 0.55, 0.74);
const fx = new PixelFxPass();
composer.addPass(pix); composer.addPass(bloom); composer.addPass(fx); composer.addPass(new OutputPass());
function resize() {
  const w = box.clientWidth, h = box.clientHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  const ps = Math.max(2, Math.round(w / 400)), gw = (w / ps) | 0, gh = (h / ps) | 0;
  pix.setGrid(gw, gh); fx.setGrid(gw, gh);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}

// ---------- fighters ----------
const T = {};
const POSES = ['idle', 'walk', 'punch', 'hit', 'fly', 'down', 'getup'];
const files = { novaKick: 'img/nova_kick.png' };
for (const id of ['nova', 'hollis']) for (const p of POSES) files[id + p[0].toUpperCase() + p.slice(1)] = `img/${id}_${p}.png`;
for (const k of ['cabinet_0', 'cabinet_2', 'crate']) files[k] = `img/${k}.png`;
await Promise.all(Object.entries(files).map(async ([k, v]) => { T[k] = await tex(v); }));

function makeFighter(id, x, face, attack, idle) {
  const P = {};
  for (const p of POSES) P[p] = T[id + p[0].toUpperCase() + p.slice(1)];
  P.attack = T[attack];
  const m = sprite(P.idle, FH, { bob: true }); m.position.set(x, 0, 0); m.scale.x = face; scene.add(m);
  const shadow = blobShadow(m.userData.w * 0.42); scene.add(shadow);
  return { m, P, face, idle, shadow, seq: null, flash: 0, zap: 0, step: 0, moving: false, phase: Math.random() * 6 };
}
// idle character: Nova bounces light on her toes, Hollis breathes slow and heavy and shifts his weight
const nova = makeFighter('nova', -3.5, 1, 'novaKick', { hz: 1.45, dip: 0.015, sway: 0.006 });
const hollis = makeFighter('hollis', 3.5, -1, 'hollisPunch', { hz: 0.55, dip: 0.011, sway: 0.005 });
const other = f => (f === nova ? hollis : nova);

// ---------- stage building ----------
function facadeTex() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'); x.fillStyle = '#121418'; x.fillRect(0, 0, 32, 32);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const r = Math.random(); x.fillStyle = r > 0.8 ? '#e0a050' : r > 0.7 ? '#3fb0b0' : '#1c2128';
    x.fillRect(2 + i * 8, 2 + j * 8, 4, 5);
  }
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
async function buildStage(key) {
  const A = ASSETS[key], C = LAYOUT[key];
  const need = [A.far.src, A.ground, A.rail.src, 'img/ly_front.png', ...A.mid.map(m => m.src), ...Object.values(A.props).map(p => p.src)];
  const L = {}; await Promise.all(need.map(async s => { L[s] = await tex(s); }));
  const g = new THREE.Group(), S = { key, C, g, mids: [], breakables: [], vents: [], W: C.W, shadows: [nova.shadow, hollis.shadow] };

  const fh = viewH(-130) * 1.05;
  const farM = new THREE.Mesh(new THREE.PlaneGeometry(fh * A.far.aspect, fh), new THREE.MeshBasicMaterial({ map: L[A.far.src], fog: false }));
  farM.material.color.setScalar(0.85); farM.position.set(0, 7, -130); g.add(farM);

  const mh = 46;                                      // building clusters, repeated (and mirrored) along the stage
  for (let i = -1; i <= 1; i++) {
    const a = A.mid[(i + 1) % A.mid.length], w = mh * a.aspect;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, mh), new THREE.MeshBasicMaterial({ map: L[a.src], alphaTest: 0.5 }));
    m.position.set(i * w, -1, -45); if (i === 1 && A.mid.length === 1) m.scale.x = -1;
    g.add(m); S.mids.push(m);
  }

  // the walkway: a wet mirror with the ground texture laid over it, so neon, rain and fighters reflect in it
  const z0 = C.railZ - 0.8, z1 = C.front, depth = z1 - z0, gw = C.W + 120;
  const mirror = new Reflector(new THREE.PlaneGeometry(gw, depth), { textureWidth: 512, textureHeight: 288, color: 0x76848f, clipBias: 0.003 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.set(0, -0.01, (z0 + z1) / 2); g.add(mirror);
  const gt = L[A.ground]; gt.wrapS = gt.wrapT = THREE.MirroredRepeatWrapping; gt.repeat.set(gw / 8, depth / 8); gt.needsUpdate = true;
  const groundM = new THREE.Mesh(new THREE.PlaneGeometry(gw, depth), new THREE.MeshBasicMaterial({ map: gt, transparent: true, opacity: 0.74, depthWrite: false }));
  groundM.material.color.setScalar(0.62); groundM.rotation.x = -Math.PI / 2; groundM.position.set(0, 0, (z0 + z1) / 2); g.add(groundM);
  const ob = mirror.onBeforeRender;                   // keep the overlay and the shadows out of the reflection
  mirror.onBeforeRender = (...a) => {
    groundM.visible = false; S.shadows.forEach(s => (s.visible = false));
    ob.apply(mirror, a);
    groundM.visible = true; S.shadows.forEach(s => (s.visible = true));
  };

  if (C.edge) {                                       // front edge of the walkway / roof, with a light strip
    const lip = new THREE.Mesh(new THREE.BoxGeometry(gw, 1.4, 0.8), new THREE.MeshBasicMaterial({ color: 0x161c22 }));
    lip.position.set(0, -0.7, z1 + 0.4); g.add(lip);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.04, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.strip).multiplyScalar(0.95) }));
    strip.position.set(0, -0.3, z1 + 0.83); g.add(strip);
    if (C.edge === 'bridge') {
      for (let x = -64; x <= 64; x += 16) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.4, 40, 1.4), new THREE.MeshBasicMaterial({ color: 0x10151a }));
        p.position.set(x, -21.4, z1 - 1.2); g.add(p);
      }
    } else {
      const ft = facadeTex(); ft.repeat.set(gw / 4, 10);
      const fac = new THREE.Mesh(new THREE.PlaneGeometry(gw, 40), new THREE.MeshBasicMaterial({ map: ft }));
      fac.position.set(0, -21.4, z1 + 0.8); g.add(fac);
    }
  }

  const rh = A.rail.h, rw = rh * A.rail.aspect;       // back strip, mirrored every other tile so the joins match
  for (let x = -C.W / 2 - 30, i = 0; x < C.W / 2 + 30; x += rw, i++) {
    const m = sprite(L[A.rail.src], rh, { dim: 0.7 }); m.position.set(x + rw / 2, 0, C.railZ); if (i % 2) m.scale.x = -1; g.add(m);
  }
  for (const [pk, x, z, flip] of C.props) {
    const a = A.props[pk], m = sprite(L[a.src], a.h, { dim: 0.8 });
    m.position.set(x, 0, z); if (flip) m.scale.x = -1; g.add(m);
  }
  for (const [kind, x] of C.breakables) {             // destructible props stand just behind the fight line
    const st = kind === 'cab' ? [T.cabinet_0, T.cabinet_2] : [T.crate];   // each picture is one hit; one more and it breaks apart
    const m = sprite(st[0], 0, { upp: UPP, dim: 0.78 }); m.position.set(x, 0, -1.0); g.add(m);
    const sh = blobShadow(m.userData.w * 0.5); sh.position.set(x, 0.03, -0.9); g.add(sh); S.shadows.push(sh);
    S.breakables.push({ kind, m, sh, states: st, state: 0, x, w: m.userData.w, h: m.userData.h, gone: false, goneAt: 0 });
  }
  const FZ = 11, ft = L['img/ly_front.png'], fhh = viewH(FZ) * 1.3, fw = fhh * ft.image.width / ft.image.height;
  const PV = 0.55, pb = CAM_Y - 0.5 - fhh / 2;          // only the plants from the lower part of the picture, sparse so they just peek in
  for (let x = -C.W / 2 - 16, i = 0; x < C.W / 2 + 16; x += fw * 1.7, i++) {
    const geo = new THREE.PlaneGeometry(fw, fhh * PV), uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * PV);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: ft, alphaTest: 0.5, fog: false }));
    m.position.set(x, pb + fhh * PV / 2, FZ); if (i % 2) m.scale.x = -1; g.add(m);
  }
  // overhead cables: one unbroken line each across the whole stage, sagging between hooks just above the frame
  const cableM = new THREE.MeshBasicMaterial({ color: 0x05060a, fog: false }), TH = 0.07, x0c = -C.W / 2 - 30, x1c = C.W / 2 + 30;
  for (const [top, sag, span, ph] of [[5.0, 0.5, 31, 4], [5.6, 1.4, 14, 0], [6.0, 1.9, 19, 7], [6.6, 2.7, 23, 15]]) {
    const n = Math.ceil((x1c - x0c) / 0.2) + 1, pos = new Float32Array(n * 6), idx = [];
    for (let i = 0; i < n; i++) {
      const x = x0c + i * 0.2, u = ((((x + ph) % span) + span) % span) / span, y = top - sag * 4 * u * (1 - u);
      pos.set([x, y + TH / 2, 0, x, y - TH / 2, 0], i * 6);
      if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, cableM); m.position.z = FZ; m.frustumCulled = false; g.add(m);
  }
  for (const [x, y, z, s] of C.vents) S.vents.push(steamVent(g, new THREE.Vector3(x, y, z), s));
  if (C.train) {                                      // night market: a monorail thunders past now and then
    const tr = new THREE.Group(), body = new THREE.MeshBasicMaterial({ color: 0x1b2026 }), win = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.8) });
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(9, 2.6, 2.4), body); c.position.x = i * 9.4; tr.add(c);
      const w = new THREE.Mesh(new THREE.BoxGeometry(8, 0.5, 0.05), win); w.position.set(i * 9.4, 0.3, 1.23); tr.add(w);
    }
    const track = new THREE.Mesh(new THREE.BoxGeometry(400, 0.8, 1.6), body); track.position.set(0, 12.6, -26); g.add(track);
    tr.position.set(-300, 14.3, -26); g.add(tr); S.train = { tr, t: 6 };
  }
  S.drips = C.drips.map(([y, z, floor]) => ({ y, z, floor, drops: Array.from({ length: 26 }, () => ({ x: rnd(-halfW(z), halfW(z)), y, z, t: rnd(0, 2), falling: false, vy: 0 })) }));
  return S;
}
async function setStage(key) {
  if (building) return; building = key;
  try {
    const S = await buildStage(key);
    if (stage) { scene.remove(stage.g); stage.g.traverse(o => { o.geometry?.dispose(); if (o.material?.map?.isCanvasTexture) o.material.map.dispose(); o.material?.dispose?.(); }); }
    stage = S; scene.add(S.g); dripLines = S.drips; pieces.length = 0;
    scene.fog.color.set(S.C.fog); scene.background = new THREE.Color(S.C.sky);
    for (const [f, x, face] of [[nova, -3.5, 1], [hollis, 3.5, -1]]) { f.seq = null; f.m.position.set(x, 0, 0); f.m.rotation.z = 0; f.face = face; f.m.scale.x = face; pose(f, 'idle'); }
    busy = false; blackout = 0; camera.position.x = 0; auto.x = null;
    document.querySelectorAll('[data-stage]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.stage === key)));
  } finally { building = null; }
}

// ---------- move sequences ----------
let stop = 0, shake = 0, blackout = 0, busy = false;
const pose = (f, k) => setSprite(f.m, f.P[k]);
function play(f, steps) { f.seq = { steps, i: 0, t: 0 }; steps[0].on?.(f); }
function tickSeq(f, dt) {
  const s = f.seq; if (!s) return;
  const st = s.steps[s.i]; s.t += dt;
  const k = Math.min(1, s.t / st.dur);
  st.tick?.(f, k);
  if (k < 1) return;
  st.end?.(f);
  if (f.seq !== s) return;
  if (++s.i >= s.steps.length) { f.seq = null; f.m.rotation.z = 0; f.m.position.y = 0; pose(f, 'idle'); return; }
  s.t = 0; s.steps[s.i].on?.(f);
}
const ease = k => 1 - (1 - k) * (1 - k);
function walkTo(f, x1, speed = 3.4) {
  let x0;
  return { dur: 0.01 + Math.abs(x1 - f.m.position.x) / speed, on: g => { x0 = g.m.position.x; },
    tick: (g, k) => { g.m.position.x = x0 + (x1 - x0) * k; pose(g, Math.floor(k * 8) % 2 ? 'walk' : 'idle'); g.m.position.y = Math.abs(Math.sin(k * Math.PI * 4)) * 0.06; } };
}
function novaKick() {
  if (busy || nova.seq || !stage) return;
  play(nova, [
    { dur: 0.07, on: f => pose(f, 'attack') },
    { dur: 0.26, on: f => {
        const dx = hollis.m.position.x - f.m.position.x;
        if (!hollis.seq && Math.abs(dx) < 3.9 && Math.sign(dx) === f.face) { busy = true; knockback(hollis, f.face, nova); }
      } },
    { dur: 0.05, on: f => pose(f, 'idle') },
  ]);
}
// close in if needed, strike, send the other one flying
function rush(a, b) {
  if (busy || a.seq || b.seq || !stage) return;
  busy = true;
  const dir = Math.sign(b.m.position.x - a.m.position.x) || a.face;
  a.face = dir; a.m.scale.x = dir;
  const steps = [];
  if (Math.abs(b.m.position.x - a.m.position.x) > 3.0) steps.push(walkTo(a, b.m.position.x - dir * 2.7, 7));
  steps.push({ dur: 0.06, on: f => { pose(f, 'attack'); f.m.position.y = 0; } },
             { dur: 0.3, on: () => knockback(b, dir, a) },
             { dur: 0.1, on: f => pose(f, 'idle') });
  play(a, steps);
}
// knocked back: reel, fly backwards, slam into whatever destructible stands in the way (or just land), lie, get up
function knockback(f, dir, by) {
  f.face = -dir; f.m.scale.x = f.face;
  sparks(f.m.position.clone().add(new THREE.Vector3(-dir * 0.4, FH * 0.62, 0.3)), dir, 16, by === nova ? CYAN : HOT, 9);
  stop = 0.07; shake = Math.max(shake, 0.18); f.flash = 0.08;
  const x0 = f.m.position.x, flyW = f.P.fly.image.width * f.m.userData.upp, lim = stage.W / 2 - 1.5;
  let target = null, best = 1e9;
  for (const b of stage.breakables) {
    const d = (b.x - x0) * dir;
    if (!b.gone && d > 0.5 && d < 5.6 + b.w * 0.5 && d < best) { best = d; target = b; }
  }
  const x1 = target ? target.x - dir * Math.max(0.3, flyW * 0.5 - target.w * 0.3) : clamp(x0 + dir * 5, -lim, lim);
  const slide = Math.min(0.45, Math.abs(x1 - x0) * 0.3);
  let xa, y1, xb, broke = false;
  const land = { dur: 0.18, tick: (g, k) => {           // bounce off what holds, crash through what breaks
      g.m.position.x = x1 + (xb - x1) * ease(k);
      g.m.position.y = y1 * (1 - k * k) + (target && !broke ? FH * 0.08 * Math.sin(Math.PI * k) : 0);
      g.m.rotation.z = -dir * 0.18 * k;
    } };
  play(f, [
    { dur: 0.14, on: g => pose(g, 'hit'), tick: (g, k) => { g.m.position.x = x0 + dir * slide * ease(k); } },
    { dur: 0.16 + Math.abs(x1 - x0) * 0.04, on: g => { pose(g, 'fly'); xa = g.m.position.x; },
      tick: (g, k) => {
        g.m.position.x = xa + (x1 - xa) * k;
        g.m.position.y = FH * (0.1 + 0.32 * Math.sin(Math.PI * Math.min(1, k * 1.15)));
        g.m.rotation.z = dir * (0.5 - k) * 0.3;
      },
      end: g => {
        y1 = g.m.position.y; broke = target ? hitProp(target, g, dir) : false;
        xb = clamp(g.m.position.x + dir * (target && !broke ? -0.9 : broke ? 1.3 : 0.7), -lim, lim);
        land.dur = target && !broke ? 0.3 : broke ? 0.24 : 0.18;
      } },
    land,
    { dur: 0.75, on: g => { pose(g, 'down'); g.m.rotation.z = 0; g.m.position.y = 0; shake = Math.max(shake, 0.25); dust(g.m.position.clone().add(new THREE.Vector3(0, 0.05, 0.3)), 16); },
      tick: (g, k) => { g.m.position.y = k < 0.12 ? Math.sin(k / 0.12 * Math.PI) * 0.12 : 0; } },
    { dur: 0.32, on: g => pose(g, 'getup') },
    { dur: 0.1, on: g => pose(g, 'idle'), end: () => { busy = false; } },
  ]);
}
function hitProp(b, f, dir) {
  const face = new THREE.Vector3(b.x - dir * b.w * 0.3, b.h * 0.55, 0.2), broke = ++b.state >= b.states.length;
  stop = broke ? 0.11 : 0.09;
  if (b.kind === 'cab') {
    sparks(face, -dir, 70, ELECTRIC, 13); embers(face, 14, HOT); shards(face, -dir, 10, METAL, 6);
    if (broke) { blackout = 1.4; f.zap = 0.9; sparks(face, dir, 60, ELECTRIC, 12); embers(face, 20, HOT); }
    shake = broke ? 0.6 : 0.5;
  } else {
    shards(face, dir, 26, PLASTIC, 7); dust(new THREE.Vector3(b.x, 0.1, 0), 12);
    shake = 0.4;
  }
  if (broke) shatter(b, dir); else setSprite(b.m, b.states[b.state]);
  return broke;
}
// breaking apart: the prop's own picture is cut into jagged triangles that fly, tumble, bounce, settle and blink out
const pieces = [];
function shatter(b, dir) {
  const t = b.m.material.map, w = b.w, h = b.h, z0 = b.m.position.z;
  const cols = b.kind === 'cab' ? 4 : 3, rows = b.kind === 'cab' ? 5 : 3;
  const mat = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide });
  mat.color.copy(b.m.material.color); mat.userData.n = 0;
  const P = [];                                       // jittered grid over the picture, border points stay on the border
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++)
    P.push([(i + (i > 0 && i < cols ? rnd(-0.35, 0.35) : 0)) / cols, (j + (j > 0 && j < rows ? rnd(-0.35, 0.35) : 0)) / rows]);
  const at = (i, j) => P[j * (cols + 1) + i], r = 0.35 * Math.min(w / cols, h / rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = at(i, j), c = at(i + 1, j), e = at(i + 1, j + 1), d = at(i, j + 1);
    for (const tri of Math.random() < 0.5 ? [[a, c, e], [a, e, d]] : [[a, c, d], [c, e, d]]) {
      const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
      const pos = new Float32Array(9), uv = new Float32Array(6);
      tri.forEach(([u, v], k) => { pos[k * 3] = (u - cx) * w; pos[k * 3 + 1] = (v - cy) * h; uv[k * 2] = u; uv[k * 2 + 1] = v; });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const m = new THREE.Mesh(geo, mat); mat.userData.n++;
      m.position.set(b.x + (cx - 0.5) * w, Math.max(r, cy * h), z0 + rnd(0, 0.3)); stage.g.add(m);
      const s = b.kind === 'cab' ? 1 : 1.2;
      pieces.push({ m, r, life: rnd(2.2, 3.4),
        v: new THREE.Vector3((dir * rnd(1.5, 6) + (cx - 0.5) * rnd(2, 6)) * s, (rnd(2.5, 7.5) + cy * 2) * s, rnd(-0.6, 2.6)),
        spin: new THREE.Vector3(rnd(-5, 5), rnd(-5, 5), rnd(-11, 11)), rest: false });
    }
  }
  b.m.visible = false; b.gone = true; b.goneAt = time; stage.g.remove(b.sh);
}
function updatePieces(dt) {
  for (let i = pieces.length - 1; i >= 0; i--) {
    const q = pieces[i], m = q.m; q.life -= dt;
    if (q.life <= 0) {
      m.parent?.remove(m); m.geometry.dispose(); if (--m.material.userData.n === 0) m.material.dispose();
      pieces[i] = pieces[pieces.length - 1]; pieces.pop(); continue;
    }
    if (!q.rest) {
      q.v.y -= 30 * dt; m.position.addScaledVector(q.v, dt);
      m.rotation.x += q.spin.x * dt; m.rotation.y += q.spin.y * dt; m.rotation.z += q.spin.z * dt;
      if (m.position.y < q.r && q.v.y < 0) {           // bounce on the walkway, lose energy, then lie down
        m.position.y = q.r; q.v.y *= -0.35; q.v.x *= 0.55; q.v.z *= 0.5; q.spin.multiplyScalar(0.5);
        if (Math.abs(q.v.y) < 1.4) q.rest = true;
      }
    } else {
      const k = Math.min(1, dt * 10);
      m.rotation.x += (-Math.PI / 2 - m.rotation.x) * k; m.rotation.y -= m.rotation.y * k;
      m.position.y += (0.03 - m.position.y) * k; m.position.x += q.v.x * dt; m.position.z += q.v.z * dt;
      q.v.multiplyScalar(Math.max(0, 1 - dt * 6));
    }
    m.visible = q.life > 0.7 || Math.floor(q.life * 14) % 2 === 0;   // blink out like an arcade
  }
}
function restore(b) {
  b.state = 0; b.gone = false; b.m.visible = true; setSprite(b.m, b.states[0]);
  if (!b.sh.parent) stage.g.add(b.sh);
}
function tint(f, dt) {
  const c = f.m.material.color;
  if (f.flash > 0) { f.flash -= dt; c.setScalar(1.25); }
  else if (f.zap > 0) {
    f.zap -= dt;
    if (Math.random() > 0.5) c.setRGB(0.45, 1.2, 1.3); else c.setScalar(DIM);
    if (Math.random() > 0.75) sparks(f.m.position.clone().add(new THREE.Vector3(rnd(-0.4, 0.4) * f.m.userData.w, rnd(0.1, 0.9) * f.m.userData.h, 0.3)), rnd(-1, 1), 3, CYAN, 5);
  } else c.setScalar(DIM);
}

// ---------- free movement: walk the stage, face each other, never pass through, both stay on screen ----------
function moveFree(f, v, speed, dt) {
  const ox = other(f).m.position.x, x = f.m.position.x, lim = stage.W / 2 - 1.5;
  const side = Math.sign(ox - x) || 1, GAP = 2.5;
  let nx = clamp(x + v * speed * dt, -lim, lim);
  if ((ox - nx) * side < GAP) {                       // walking into the other one pushes them along, unless they are stuck
    const want = nx + side * GAP, o = other(f);
    if (!o.seq && Math.abs(want) <= lim) o.m.position.x = want;
    else nx = side > 0 ? Math.min(nx, Math.max(x, ox - GAP)) : Math.max(nx, Math.min(x, ox + GAP));
  }
  if (Math.abs(ox - nx) > 2 * halfW() - 3.4 && Math.abs(ox - nx) > Math.abs(ox - x)) nx = x;
  const moved = nx - x;
  f.m.position.x = nx; f.moving = Math.abs(moved) > 1e-4;
  if (f.moving) {                                     // walk the way you go (no moonwalking), face the other one once you stop
    f.step += Math.abs(moved); pose(f, Math.floor(f.step / 0.55) % 2 ? 'walk' : 'idle');
    f.face = Math.sign(moved); f.m.scale.x = f.face;
  } else {
    pose(f, 'idle');
    if (Math.abs(ox - nx) > 0.3) { f.face = Math.sign(ox - nx); f.m.scale.x = f.face; }
  }
}

// ---------- input: keyboard once the scene has focus, gamepad, hold buttons; demo mode when nobody plays ----------
const keys = new Set();
let time = 0, touchDir = 0, lastInput = -1e9, padKick = false;
const auto = { x: null, wait: 0, hit: 8 };
box.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (!['arrowleft', 'arrowright', 'a', 'd', ' ', 'j'].includes(k)) return;
  e.preventDefault(); lastInput = time;
  if (k === ' ' || k === 'j') { if (!e.repeat) novaKick(); } else keys.add(k);
});
box.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
box.addEventListener('blur', () => keys.clear());
box.addEventListener('pointerdown', () => box.focus({ preventScroll: true }));
for (const [id, d] of [['dLeft', -1], ['dRight', 1]]) {
  const b = document.getElementById(id); if (!b) continue;
  b.addEventListener('pointerdown', e => { e.preventDefault(); touchDir = d; lastInput = time; });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { if (touchDir === d) touchDir = 0; });
}
function inputDir() {
  let d = touchDir;
  if (keys.has('arrowleft') || keys.has('a')) d -= 1;
  if (keys.has('arrowright') || keys.has('d')) d += 1;
  for (const p of navigator.getGamepads ? navigator.getGamepads() : []) {
    if (!p) continue;
    const ax = p.axes[0] || 0;
    if (Math.abs(ax) > 0.3) d += Math.sign(ax);
    if (p.buttons[14]?.pressed) d -= 1;
    if (p.buttons[15]?.pressed) d += 1;
    const kick = !!(p.buttons[0]?.pressed || p.buttons[2]?.pressed);
    if (kick && !padKick) novaKick();
    if (kick || Math.abs(ax) > 0.3) lastInput = time;
    padKick = kick;
  }
  if (d) lastInput = time;
  return Math.sign(d);
}
function demoDir(dt) {                              // nobody playing: Nova strolls the stage, now and then a hit lands
  const lim = stage.W / 2 - 4, x = nova.m.position.x;
  if (auto.x === null || Math.abs(auto.x - x) < 0.4) {
    auto.wait -= dt;
    if (auto.wait > 0) return 0;
    auto.x = rnd(-lim, lim); auto.wait = rnd(1.2, 3);
  }
  for (const b of stage.breakables)                 // demo: broken props come back once out of sight (or after a while, with a puff)
    if (b.gone && time - b.goneAt > 9 && (Math.abs(b.x - camera.position.x) > halfW() + 3 || time - b.goneAt > 16)) {
      restore(b); dust(new THREE.Vector3(b.x, 0.1, -0.6), 14);
    }
  auto.hit -= dt;
  if (auto.hit < 0 && !busy) {
    auto.hit = rnd(7, 12);
    if (Math.random() < 0.5) rush(hollis, nova); else rush(nova, hollis);
  }
  return Math.sign(auto.x - x);
}

document.getElementById('dThrow').onclick = () => { lastInput = time; rush(nova, hollis); };
document.getElementById('dKick').onclick = () => { lastInput = time; rush(hollis, nova); };
document.getElementById('dReset').onclick = () => {
  if (!stage) return;
  for (const b of stage.breakables) restore(b);
  blackout = 0;
};
document.querySelectorAll('[data-stage]').forEach(b => b.addEventListener('click', () => setStage(b.dataset.stage)));

// ---------- loop ----------
let visible = true, last = performance.now();
const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; }); io.observe(box);
new ResizeObserver(resize).observe(box); resize();
await setStage('plaza');

function frame(now) {
  requestAnimationFrame(frame);
  if (!visible || !stage) { last = now; return; }
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; time += dt;
  if (!still) {
    updateCars(dt); updateRain(dt); updateWater(dt);
    stage.vents.forEach(v => updateSteam(v, dt, 0.35));
    if (stage.train) {
      const t = stage.train; t.t -= dt;
      if (t.t < 0) {
        t.tr.position.x += 70 * dt;
        if (Math.abs(t.tr.position.x + 19 - camera.position.x) < 30) shake = Math.max(shake, 0.12);
        if (t.tr.position.x > camera.position.x + 160) { t.t = rnd(14, 22); t.tr.position.x = camera.position.x - 220; }
      }
    }
  }
  if (stop > 0) stop -= dt;                         // hit stop: fighters and debris freeze for a few frames
  else {
    tickSeq(nova, dt); tickSeq(hollis, dt); updateParts(dt); updatePieces(dt);
    const dIn = inputDir(), playing = still || time - lastInput < 6;
    if (!nova.seq && !busy) moveFree(nova, playing ? dIn : demoDir(dt), 4.2, dt); else nova.moving = false;
    if (!hollis.seq && !busy) {                     // Hollis keeps a fighting distance, with some slack so he doesn't dither
      const dx = nova.m.position.x - hollis.m.position.x, dist = Math.abs(dx);
      let ai = hollis.ai;
      if ((ai === 'back' && dist > 4.6) || (ai === 'in' && dist < 4.4)) ai = null;
      if (!ai) ai = dist < 3.2 ? 'back' : dist > 5.6 ? 'in' : null;
      hollis.ai = ai;
      moveFree(hollis, ai === 'in' ? Math.sign(dx) : ai === 'back' ? -Math.sign(dx) : 0, ai === 'in' ? 3.4 : 2.8, dt);
    } else hollis.moving = false;
  }
  for (const f of [nova, hollis]) {
    tint(f, dt);
    const b = f.m.userData.bob, on = !still && !f.moving && f.m.material.map === f.P.idle, w = time * Math.PI * 2 * f.idle.hz + f.phase;
    b.x = on ? f.idle.dip * (1 + Math.sin(w)) : 0; b.y = on ? f.idle.sway * Math.sin(w * 0.5) : 0;
    const hgt = Math.max(0, f.m.position.y), sw = f.m.userData.w * (f.m.material.map === f.P.down ? 0.5 : 0.42);
    f.shadow.position.set(f.m.position.x, 0.03, 0.05); f.shadow.scale.set(sw * (1 - Math.min(0.5, hgt / FH)), 0.55, 1);
    f.shadow.material.opacity = 0.5 * (1 - Math.min(0.6, hgt / FH));
  }
  // camera follows the middle of the fight and stops at the stage ends
  const lim = stage.W / 2 - halfW(), cx = clamp((nova.m.position.x + hollis.m.position.x) / 2, -lim, lim);
  camera.position.x += (cx - camera.position.x) * Math.min(1, dt * 4);
  camera.position.y = CAM_Y + (shake && !still ? (Math.random() - 0.5) * shake : 0);
  shake = Math.max(0, shake - dt * 1.5);
  camera.lookAt(camera.position.x, LOOK_Y, 0);
  // a broken power cabinet makes the neon behind it flicker out for a moment
  const on = blackout > 0 ? (Math.random() > 0.55 ? 1 : 0.25) : (Math.random() > 0.996 ? 0.8 : 1);
  if (blackout > 0) blackout -= dt;
  for (const m of stage.mids) m.material.color.setScalar(on);
  bloom.strength = 0.85 * (blackout > 0 ? on : 1);
  composer.render();
}
updateRain(0);
requestAnimationFrame(frame);
box.classList.add('live');
