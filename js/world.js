// Zoombrawl world: the 2.5D pixel scene the fight runs in. It only draws; game.js decides what happens.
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
import { ASSETS } from './stages.js?v=2';
import { shared as softU, softScene, SoftPass, RaysPass, beam, clearBeams, mist, bokeh, pool, petals, updateSoft } from './atmos.js?v=1';
import { makeStall, makeSignBack, makeMast } from './stall3d.js?v=3';
import { makePlant, makeHolo, makeBlimp, makeDrone, makeBirds } from './life.js?v=1';
import { makeBonusCar } from './car.js?v=2';
const VER = 'v8';                                      // bump with every published asset change

const box = document.getElementById('stageBox');
const canvas = document.getElementById('gl');
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

export const FH = 3.6;                                 // fighter height: 1.8 m
const FOV = 35, CAM_Z = 20, CAM_Y = 2.3, LOOK_Y = 2.9;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b1820, 0.011);
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 700);
camera.position.set(0, CAM_Y, CAM_Z);
// a dim sky light so the 3D stalls are not black where their own lamps do not reach
const amb = new THREE.HemisphereLight(0x8a9ab8, 0x1a1418, 1.1); scene.add(amb);
const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const viewH = z => 2 * (CAM_Z - z) * tan;              // visible height at depth z
export const halfW = (z = 0) => viewH(z) * camera.aspect / 2;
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

// ---------- stage layouts: [prop, x, z, mirrored]; breakables stand just behind the fight line ----------
export const STAGES = [['plaza', 'NEON-PLAZA'], ['roof', 'DACH-NUDELBAR'], ['market', 'NACHTMARKT'], ['sakura', 'SAKURA-SCHREIN']];
// stalls: 3D street stalls [kind, x, z]; rays: hidden lights that shine through gaps (see atmos.js);
// beams: [x, top, z, radius, color, strength] light cones; pools: [x, z, rx, rz, color, strength] light on the floor
const LAYOUT = {
  plaza: {
    W: 64, fog: 0x0b1820, sky: 0x0d1724, railZ: -5.2, front: 9, edge: 'bridge', strip: 0xff9a3c,
    props: [['tree', -30, -4.4], ['lamp', -17.5, -4.2], ['bench', -12, -3.8], ['tree', -5, -4.6, true],
            ['lamp', 3, -4.2, true], ['bench', 23, -3.8, true], ['tree', 30, -4.4, true]],
    stalls: [['ramen', 11, -3.8]],
    breakables: [['cab', 6.5], ['cr', -8.5], ['vend', 17], ['cr', 25], ['cab', -21], ['vend', -25]],
    vents: [], drips: [[2.15, -5.0, 0], [0, 9.5, -30]],
    rays: [{ p: [-5, 8, -19], c: [0.55, 0.82, 1], r: 0.16, k: 1.2 }, { p: [-30, 8, -19], c: [0.55, 0.82, 1], r: 0.16, k: 1.1 },
           { p: [30, 8, -19], c: [1, 0.6, 0.35], r: 0.16, k: 1.1 }, { p: [16, 10, -30], c: [1, 0.35, 0.8], r: 0.1, k: 0.7 }],
    beams: [[-17.9, 8.9, -4.1, 2.4, 0xbfe2ff, 0.3], [3.4, 8.9, -4.1, 2.4, 0xbfe2ff, 0.3]],
    pools: [[-17.9, -2.6, 3.2, 1.6, 0x9fd0ff, 0.35], [3.4, -2.6, 3.2, 1.6, 0x9fd0ff, 0.35]],
    mist: 0x4a7a9a, bokeh: [0xff9a3c, 0x36e2cf, 0xffe0b0],
    // life: plants [kind, x, y, z, size], holograms besides the dragon, a blimp, drones (life.js)
    plants: [['pot', 7.6, 0, -2.9, 0.9], ['pot', 14.6, 0, -2.9, 1.1], ['bush', -30, 0, -3.5, 1.2], ['bush', 30, 0, -3.5, 1.0], ['pot', -12.6, 0, -3.2, 0.8],
             ['hang', 8.4, 4.5, -2.2, 1.6], ['hang', 13.6, 4.5, -2.2, 1.3], ['hang', -20, 6.0, 10.4, 2.4], ['hang', 12, 6.1, 10.4, 2.2], ['hang', 33, 5.9, 10.4, 2.5]],
    holos: ['koi'], blimp: true, drones: 3, birds: [5, 2.15],
  },
  roof: {
    W: 64, fog: 0x170f0c, sky: 0x1a100d, railZ: -5.2, front: 9, edge: 'facade', strip: 0xff4a3a,
    props: [['dish', -29, -4.4], ['shed', -21.5, -4.2], ['ac', -14, -3.9], ['ac', 17, -3.9, true], ['dish', 32, -4.4, true]],
    stalls: [['bar', 8.5, -3.8]],
    // a hotel sign on the next roof, seen from behind, and a radio mast: 3D, so the camera can swing past them
    structures: [['sign', -4, -11], ['mast', 27.5, -13]],
    breakables: [['cab', 6.5], ['cr', -9], ['vend', 14], ['cr', 26], ['cab', -24], ['vend', -17]],
    vents: [[-14, 3.8, -3.6, 0.6]], drips: [[1.9, -5.0, 0], [0, 9.5, -30]],
    rays: [{ p: [-4, 7.8, -13.5], c: [1, 0.3, 0.75], r: 0.14, k: 0.45 }, { p: [27.5, 9, -20], c: [1, 0.45, 0.4], r: 0.15, k: 1.1 },
           { p: [-29, 9, -20], c: [0.5, 0.85, 1], r: 0.14, k: 1 }],
    beams: [], pools: [], mist: 0x8a4a3a, bokeh: [0xff4a3a, 0xffa050, 0xffe0c0],
    plants: [['pot', 5.3, 0, -2.9, 1.0], ['pot', 11.7, 0, -2.9, 0.8], ['bush', -21.5, 0, -3.3, 0.9], ['pot', 21, 0, -3.5, 1.2], ['pot', -11, 0, -3.3, 0.9],
             ['hang', 5.9, 4.5, -2.2, 1.4], ['hang', -3, 6.0, 10.4, 2.3], ['hang', 24, 5.9, 10.4, 2.4]],
    holos: ['jelly'], blimp: true, drones: 3, birds: [4, 1.95],
  },
  market: {
    W: 64, fog: 0x170c14, sky: 0x1a0d18, railZ: -5.8, front: 16, edge: null, train: true,
    props: [['lanterns', -27, -4.2], ['pillar', -11, -4.8], ['lanterns', 14, -4.2, true],
            ['pillar', 21, -4.8, true], ['barrels', -2, -4.0]],
    stalls: [['tech', -19, -3.9], ['grill', 6.5, -3.9], ['ramen', 28, -3.9]],
    breakables: [['cab', 10.5], ['cr', -8], ['vend', 17], ['cr', 24], ['cab', -24], ['vend', -14]],
    vents: [], drips: [[5.6, -5.5, 0]],
    rays: [{ p: [-11, 13, -32], c: [1, 0.35, 0.8], r: 0.15, k: 1.1 }, { p: [21, 13, -32], c: [0.4, 0.9, 1], r: 0.15, k: 1.1 },
           { p: [3, 9, -16], c: [1, 0.6, 0.3], r: 0.12, k: 0.8 }],
    beams: [], pools: [[-26.6, -2.8, 2.6, 1.4, 0xff7a30, 0.4], [13.6, -2.8, 2.6, 1.4, 0xff7a30, 0.4]],
    mist: 0x7a3a6a, bokeh: [0xff3da0, 0xffb020, 0x36e2cf],
    plants: [['pot', -22.3, 0, -2.9, 0.9], ['pot', 3.3, 0, -2.9, 1.0], ['pot', 9.7, 0, -2.9, 0.8], ['pot', 25, 0, -3.0, 1.1], ['pot', -15.7, 0, -2.9, 0.7],
             ['hang', -27, 6.6, -4.0, 2.8], ['hang', 14, 6.6, -4.0, 2.4], ['hang', -19 + 3.1, 4.5, -2.2, 1.5], ['hang', 28 - 3.1, 4.5, -2.2, 1.3],
             ['hang', -8, 6.0, 10.4, 2.4], ['hang', 20, 5.9, 10.4, 2.1]],
    holos: ['koi'], drones: 4, birds: [3, 6.3],
  },
  // shrine terrace above the city: a huge blossoming tree behind the wall, the moon behind it, petals instead of rain
  sakura: {
    W: 64, fog: 0x140c18, sky: 0x0c0a14, railZ: -5.2, front: 9, edge: 'bridge', strip: 0xff5aa0, weather: 'petals', farX: 27, holoY: 16,
    props: [['tree2', -29, -7.4], ['lantern', -14, -4.3], ['tree', 0, -12], ['lantern', 8, -4.3, true], ['torii', 18, -8.5],
            ['kiosk', 27.5, -4.1], ['tree2', 33, -7.2, true]],
    stalls: [['tea', -21.5, -3.8]],
    breakables: [['cab', 6.5], ['cr', -9], ['vend', 13], ['cr', 24], ['cab', -28], ['vend', -15]],
    vents: [], drips: [],
    rays: [{ p: [-51.1, 34.2, -128], c: [0.8, 0.88, 1], r: 0.085, k: 1.05 }, { p: [1, 12, -30], c: [1, 0.55, 0.78], r: 0.2, k: 1.0 },
           { p: [18, 8, -24], c: [1, 0.3, 0.7], r: 0.12, k: 0.8 }],
    beams: [], pools: [[-14, -3.4, 1.8, 1.1, 0xffb070, 0.4], [8, -3.4, 1.8, 1.1, 0xffb070, 0.4], [27.5, -2.8, 2.8, 1.4, 0xff4fd8, 0.35]],
    petalFrom: [[0, 11.5, -12, 9.5, 3.5], [-29, 6.5, -7.4, 3.5, 2], [33, 6.5, -7.2, 3.5, 2]],
    mist: 0x9a4a7a, bokeh: [0xffb0d0, 0xff5ab0, 0xbfe6ff],
    plants: [['bush', -29, 0, -4.3, 1.3], ['bush', 33, 0, -4.3, 1.1], ['pot', -24.7, 0, -2.9, 0.9], ['pot', -18.3, 0, -2.9, 0.9], ['bush', 0, 0, -4.5, 1.6],
             ['pot', 25, 0, -3.1, 0.8], ['bush', 18, 0, -4.4, 0.8], ['hang', -14, 6.0, 10.4, 2.2], ['hang', 16, 5.9, 10.4, 2.4]],
    holos: ['koi'], drones: 2, birds: [5, 2.25],
  },
};

// ---------- sprites: world size follows pixel size, so every pose of a character keeps one scale ----------
const DIM = 0.72;                                      // sit the fighters into the night so only real lights bloom
// idle life without extra frames: the vertex shader lowers and sways only the upper body, the feet stay planted.
// Walking: the two stride pictures are the contact poses; in between, the fragment shader swings both legs in under
// the hip (each half of the legs slides toward the middle, more at the feet than at the hip) for the passing pose.
export const WALK_STEP = 1.2;                          // world units per step: one stride picture per step
function bobShader(m) {
  const bob = { value: new THREE.Vector3(0, 0, 1) }, walk = { value: new THREE.Vector4(0, 0.46, 0.5, 0) };
  m.material.onBeforeCompile = s => {
    s.uniforms.uBob = bob; s.uniforms.uWalk = walk;
    s.vertexShader = 'uniform vec3 uBob;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float bw = smoothstep(0.28, 1.0, clamp(position.y / uBob.z, 0.0, 1.0));
      transformed.y -= uBob.x * bw * uBob.z;
      transformed.x += uBob.y * bw * uBob.z;`);
    s.fragmentShader = 'uniform vec4 uWalk;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 wuv = vMapUv;
      float below = clamp((uWalk.y - wuv.y) / uWalk.y, 0.0, 1.0), wd = uWalk.x * uWalk.w * below;
      vec4 sampledDiffuseColor = texture2D(map, wuv);
      if (wd > 0.0) {
        vec4 la = texture2D(map, vec2(wuv.x - wd, wuv.y)), lb = texture2D(map, vec2(wuv.x + wd, wuv.y));
        bool fb = wuv.x + wd > uWalk.z && lb.a > 0.5, ba = wuv.x - wd < uWalk.z && la.a > 0.5;
        sampledDiffuseColor = fb ? lb : ba ? la : vec4(0.0);
      }
      diffuseColor *= sampledDiffuseColor;`);
  };
  m.userData.bob = bob.value; m.userData.walk = walk.value;
}
// where the legs are in a stride picture: hip height, hip centre and how far the feet are apart (texture space)
const legCache = new Map();
function legInfo(t) {
  if (legCache.has(t)) return legCache.get(t);
  const im = t.image, w = im.width, h = im.height, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx2 = cv.getContext('2d'); cx2.drawImage(im, 0, 0);
  const a = cx2.getImageData(0, 0, w, h).data;
  const row = y => { let x0 = w, x1 = -1, sum = 0, n = 0;
    for (let i = 0; i < w; i++) if (a[(y * w + i) * 4 + 3] > 127) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); sum += i; n++; }
    return { x0, x1, mid: n ? sum / n : w / 2, n }; };
  let mid = 0, n = 0, f0 = w, f1 = -1;
  for (let y = Math.round(h * 0.5); y < Math.round(h * 0.6); y++) { const r = row(y); if (r.n) { mid += r.mid; n++; } }   // hips: 40-50 % up
  for (let y = Math.round(h * 0.93); y < h; y++) { const r = row(y); if (r.n) { f0 = Math.min(f0, r.x0); f1 = Math.max(f1, r.x1); } } // feet
  const L = { hip: 0.46, c: (n ? mid / n : w / 2) / w, D: Math.max(0, (f1 - f0) * 0.5 - h * 0.08) / w };
  legCache.set(t, L); return L;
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
export const UPP = FH / 118;                           // the props were cut to the fighters' pixel density

function blobShadow(w) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.scale.set(w, 0.55, 1); m.position.y = 0.03; m.renderOrder = 1;
  return m;
}

// ---------- 3D flying cars ----------
function makeCar(paint, scale, patrol = false) {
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
  if (patrol) {                                       // a patrol car: red and blue strobes, a searchlight sweeping the ground
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.2), new THREE.MeshBasicMaterial({ color: 0xff2030 })), blue = red.clone();
    blue.material = new THREE.MeshBasicMaterial({ color: 0x3060ff }); red.position.set(-0.22, 0.6, 0); blue.position.set(0.22, 0.6, 0);
    const search = new THREE.Mesh(new THREE.ConeGeometry(1.1, 10, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xe8f0ff, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    search.geometry.translate(0, -5, 0); search.position.set(0, -0.3, 0.3);
    g.add(red, blue, search); g.userData.patrol = { red, blue, search };
  }
  g.scale.setScalar(scale);
  scene.add(g);
  return g;
}
const cars = [];
function lane(points, speed, paint, scale, offset = 0, patrol = false) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  cars.push({ car: makeCar(paint, scale, patrol), curve, speed, t: offset });
}
const searchPool = pool(softScene, 0, -3, 3.2, 1.5, 0xdfe8ff, 0.55);   // where the patrol car's searchlight hits the walkway
function updateCars(dt) {
  for (const c of cars) {
    c.t = (((c.t + dt * c.speed) % 1) + 1) % 1;
    const p = c.curve.getPointAt(c.t), q = c.curve.getPointAt(Math.min(c.t + 0.002, 1));
    c.car.position.copy(p);
    if (c.t < 0.998) c.car.lookAt(q);
    c.car.rotateZ(Math.sin(c.t * 9) * 0.04);
    const pt = c.car.userData.patrol;
    if (pt) {
      const on = Math.floor(time * 7) % 2; pt.red.material.color.setRGB(on ? 4 : 0.3, 0.1, 0.15); pt.blue.material.color.setRGB(0.1, 0.2, on ? 0.4 : 4);
      pt.search.rotation.z = Math.sin(time * 0.6) * 0.42; pt.search.rotation.x = Math.sin(time * 0.37) * 0.2;
      const low = p.y < 12;                           // the light pool on the ground follows the beam while the car is low over the walkway
      searchPool.visible = low; searchPool.position.x = p.x - Math.sin(pt.search.rotation.z) * p.y * 1.1; searchPool.position.z = -3 + Math.sin(pt.search.rotation.x) * 4;
      searchPool.material.uniforms.uK.value = low ? 0.55 * (0.7 + 0.3 * Math.sin(time * 2)) : 0;
    }
  }
}
lane([[-160, 20, -95], [-40, 18, -88], [60, 21, -92], [160, 19, -86]], 0.02, 0x2a3140, 2.2, 0.0);
lane([[160, 24, -100], [40, 22, -90], [-60, 23, -96], [-160, 21, -98]], 0.018, 0x302a2a, 2.2, 0.5);
lane([[120, 28, -110], [40, 16, -60], [0, 10, -28], [-30, 8.5, -16], [-120, 9, -14]], 0.035, 0xd97a1f, 1.5, 0.2);
lane([[-120, 8, -11], [-20, 7.4, -9], [30, 8.2, -10], [120, 9, -12]], 0.04, 0x1f4a7a, 1.2, 0.65);
lane([[-160, 13, -55], [0, 14, -50], [160, 13, -52]], 0.025, 0x40303a, 1.6, 0.35);
lane([[-170, 24, -40], [-60, 11, -16], [0, 8.8, -12.5], [50, 9.2, -13], [170, 22, -38]], 0.012, 0x1a2230, 1.3, 0.1, true);   // the patrol car, low and slow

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
  const ps = [];
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: SOFT, color: tint, transparent: true, depthWrite: false, opacity: 0 }));
    s.userData = { life: Math.random(), seed: Math.random() };
    group.add(s); ps.push(s);
  }
  return { pos, size, parts: ps };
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
const GUARD = [C(0.7, 1.3, 2.2), C(1.6, 1.8, 2.2)];
const METAL = [0x5c636b, 0x3a4048, 0xb8a03a, 0x22272d].map(h => new THREE.Color(h));
const PLASTIC = [0xc4581a, 0x8a3a12, 0xe08a2a, 0x5a2610, 0x2bb3a8].map(h => new THREE.Color(h));
const DUST = [C(0.2, 0.22, 0.25), C(0.14, 0.16, 0.18)];
const GLASS = [0x9fd8e8, 0x5aa8c0, 0xd8f4ff].map(h => new THREE.Color(h));
const CANS = [0xe03a5a, 0x2bd0c0, 0xf0c040, 0x7a5cff, 0xf4f4f4].map(h => new THREE.Color(h));
const NEON = [C(2.2, 0.4, 1.8), C(0.4, 2.0, 2.2)];
const PAL = { nova: CYAN, hollis: HOT, rix: [C(2.2, 1.9, 1.2), C(2.0, 1.1, 0.3)], luxe: [C(2.2, 0.4, 1.9), C(1.6, 0.8, 2.2)],
  kruemel: [C(0.4, 2.2, 2.4), C(1.8, 1.9, 2.0)], oma: [C(2.6, 1.2, 0.3), C(2.4, 2.0, 1.2)], kanal: [C(0.5, 2.4, 0.6), C(1.9, 1.9, 1.9)], regent: [C(2.8, 2.1, 0.5), C(2.6, 1.5, 0.3)] };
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
function dustAt(at, n) {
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
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthTexture: new THREE.DepthTexture(1, 1) });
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
const fxPass = new PixelFxPass();
// light shafts and the soft scene (beams, mist, pools, bokeh) go over the pixel image, before the bloom
const rays = new RaysPass(camera, pix.rt.texture), soft = new SoftPass(camera);
softU.tDepth.value = pix.rt.depthTexture; softU.uNear.value = camera.near; softU.uFar.value = camera.far;
composer.addPass(pix); composer.addPass(rays); composer.addPass(soft); composer.addPass(bloom); composer.addPass(fxPass); composer.addPass(new OutputPass());
function resize() {
  const w = box.clientWidth, h = box.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  const ps = Math.max(2, Math.round(w / 400)), gw = (w / ps) | 0, gh = (h / ps) | 0;
  pix.setGrid(gw, gh); fxPass.setGrid(gw, gh); rays.setGrid(gw, gh); softU.uRes.value.set(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(box); resize();

// ---------- fighters: one sprite per slot; a character is a set of poses swapped in by name ----------
// every pose is drawn facing right; missing poses fall back to a close one
const FRAMES = ['idle', 'walk', 'walk2', 'crouch', 'block', 'punch', 'kick', 'jump', 'airkick', 'hit', 'fly', 'down', 'getup', 'win',
  'grab', 'throw', 'special', 'hack', 'ult', 'back', 'back2', 'cpunch', 'sweep'];
const FALLBACK = { walk2: 'walk', grab: 'punch', throw: 'punch', special: 'punch', hack: 'block', ult: 'win',
  back: 'idle', back2: 'back', cpunch: 'crouch', sweep: 'kick' };
const sets = new Map();
function loadSet(id) {
  if (!sets.has(id)) sets.set(id, (async () => {
    const P = {};
    await Promise.all(FRAMES.map(async f => { P[f] = await tex(`assets/zb/${id}_${f}.png`).catch(() => null); }));
    for (const f of FRAMES) P[f] ||= P[FALLBACK[f]] || P.idle;
    return P;
  })());
  return sets.get(id);
}
export const preload = ids => Promise.all(ids.map(loadSet));
const views = [];
export async function makeSlot(id, idle) {
  const P = await loadSet(id);
  const m = sprite(P.idle, FH, { bob: true }); scene.add(m);
  const shadow = blobShadow(m.userData.w * 0.42); scene.add(shadow);
  const v = { id, m, P, shadow, idle, alt: false, phase: Math.random() * 6, frame: 'idle', flash: 0, zap: 0, glitch: 0, moving: false };
  views.push(v);
  return v;
}
// swap the character a slot shows; alt gives a mirror match a second colourway
export async function setChar(v, id, idle, alt = false) {
  const P = await loadSet(id);
  v.id = id; v.P = P; v.idle = idle; v.alt = alt;
  v.m.userData.upp = FH * (idle?.h || 1) / P.idle.image.height; fit(v.m, P.idle);
}
export const flyWidth = v => v.P.fly.image.width * v.m.userData.upp;
// s: { x, y, face, frame, rot, flash, zap, glitch, moving }
const REACH = { punch: 1, kick: 1, airkick: 1, special: 1, grab: 1, cpunch: 1, sweep: 1 };
export function showFighter(v, s) {
  v.m.visible = v.shadow.visible = !s.hd;
  setSprite(v.m, v.P[s.frame] || v.P.idle);
  // attack pictures are wider than the body: push them forward so the body stays where it stood
  const off = REACH[s.frame] ? s.face * (v.m.userData.w - v.P.idle.image.width * v.m.userData.upp) * 0.4 : 0;
  let lift = 0;
  const wk = v.m.userData.walk;
  if ((s.frame === 'walk' || s.frame === 'walk2') && !still) {
    const L = legInfo(v.m.material.map), k = Math.abs(Math.sin((s.st || 0) / WALK_STEP * Math.PI));
    wk.set(k * 0.9, L.hip, L.c, L.D); lift = 0.08 * k;       // the legs pass under the body, which rises a little
  } else wk.x = 0;
  v.m.position.set(s.x + off, s.y + lift, 0); v.m.scale.x = s.face; v.m.rotation.z = s.rot || 0;
  v.frame = s.frame; v.flash = s.flash; v.zap = s.zap; v.glitch = s.glitch || 0; v.moving = s.moving;
}
const ALT = new THREE.Color(0.62, 0.74, 0.95);
function tint(v, time) {
  const c = v.m.material.color;
  if (v.flash > 0) c.setScalar(v.flash % 2 ? 1.35 : DIM);
  else if (v.zap > 0) {
    if (Math.random() > 0.5) c.setRGB(0.45, 1.2, 1.3); else c.setScalar(DIM);
    if (Math.random() > 0.75) sparks(v.m.position.clone().add(new THREE.Vector3(rnd(-0.4, 0.4) * v.m.userData.w, rnd(0.1, 0.9) * v.m.userData.h, 0.3)), rnd(-1, 1), 3, CYAN, 5);
  } else if (v.glitch > 0 && Math.random() > 0.7) {    // glitched: the picture tears sideways and shifts colour
    c.setRGB(Math.random() > 0.5 ? 1.2 : 0.3, 0.3, 1.2);
    v.m.position.x += rnd(-0.25, 0.25);
  } else {
    if (v.alt) c.copy(ALT); else c.setScalar(DIM);
    for (const L of stage?.spriteLights || []) {        // walking past a stall or a lamp warms the fighter up
      const d = Math.abs(v.m.position.x - L.x), f = d < L.r ? (1 - d / L.r) ** 2 * L.k : 0;
      if (f > 0) c.r += L.c.r * f, c.g += L.c.g * f, c.b += L.c.b * f;
    }
  }
  const b = v.m.userData.bob, on = !still && !v.moving && v.frame === 'idle', w = time * Math.PI * 2 * v.idle.hz + v.phase;
  b.x = on ? v.idle.dip * (1 + Math.sin(w)) : 0; b.y = on ? v.idle.sway * Math.sin(w * 0.5) : 0;
  const hgt = Math.max(0, v.m.position.y), sw = v.m.userData.w * (v.frame === 'down' ? 0.5 : 0.42);
  v.shadow.position.set(v.m.position.x, 0.03, 0.05); v.shadow.scale.set(sw * (1 - Math.min(0.5, hgt / FH)), 0.55, 1);
  v.shadow.material.opacity = 0.5 * (1 - Math.min(0.6, hgt / FH));
}

// ---------- stage building ----------
const PT = {};
await Promise.all(['cab_0', 'cab_1', 'crate', 'vend_0', 'vend_1', 'ly_front', 'holo_dragon'].map(async k => { PT[k] = await tex(`assets/zb/${k}.png`); }));
const BREAK = { cab: ['cab_0', 'cab_1'], cr: ['crate'], vend: ['vend_0', 'vend_1'] };   // one picture per hit; one more and it breaks apart
// lamp posts carry a scrolling LED banner: find the plain magenta panel in the picture once and lay a ticker over it
const panelCache = new Map();
function magentaPanel(t) {
  if (panelCache.has(t)) return panelCache.get(t);
  const im = t.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) {
    const o = (y * c.width + i) * 4;
    if (d[o + 3] > 0 && d[o] > 170 && d[o + 2] > 120 && d[o + 1] < 110) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const r = x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1, w: c.width, h: c.height };
  panelCache.set(t, r); return r;
}
const GLYPHS = 'ネオンラーメン24H電脳ZOOMBRAWL夜市ドラゴン酒';
function tickerTex() {
  const c = document.createElement('canvas'); c.width = 16; c.height = 256;
  const x = c.getContext('2d'); x.fillStyle = '#3a0630'; x.fillRect(0, 0, 16, 256);
  x.font = 'bold 13px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < 16; i++) { x.fillStyle = i % 5 === 0 ? '#7ff6ff' : '#ffd6f4'; x.fillText(GLYPHS[(i * 7) % GLYPHS.length], 8, 8 + i * 16); }
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// background hologram ad: a dragon of light that swims across the sky, waving, flickering, with scanlines
function hologram() {
  const t = PT.holo_dragon, h = 9, w = h * t.image.width / t.image.height;
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: t }, uTime: { value: 0 }, uA: { value: 1 } },
    vertexShader: `uniform float uTime; varying vec2 vUv;
      void main(){ vUv = uv; vec3 p = position; p.y += sin(p.x * 0.22 - uTime * 1.6) * 1.3; p.z += cos(p.x * 0.15 - uTime) * 0.8;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform float uA; varying vec2 vUv;
      void main(){ vec3 c = texture2D(map, vUv).rgb; float scan = 0.55 + 0.45 * step(0.5, fract(gl_FragCoord.y * 0.5));
        gl_FragColor = vec4(c * scan * uA * 1.5, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 64, 1), mat);
  m.frustumCulled = false; m.userData = { w, x: rnd(-40, 20) };
  return m;
}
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
  const need = [A.far.src, A.ground, A.rail.src, ...A.mid.map(m => m.src), ...Object.values(A.props).map(p => p.src)];
  const L = {}; await Promise.all(need.map(async s => { L[s] = await tex(s); }));
  const g = new THREE.Group(), S = { key, C, g, mids: [], breakables: [], vents: [], W: C.W, shadows: views.map(v => v.shadow) };
  clearBeams();
  const sg = S.soft = new THREE.Group(); S.spriteLights = []; S.stalls = [];

  const fh = viewH(-130) * 1.05;
  const farM = new THREE.Mesh(new THREE.PlaneGeometry(fh * A.far.aspect, fh), new THREE.MeshBasicMaterial({ map: L[A.far.src], fog: false }));
  farM.material.color.setScalar(0.85); farM.position.set(C.farX || 0, 7, -130); g.add(farM);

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
  S.tickers = [];
  for (const [pk, x, z, flip] of C.props) {
    const a = A.props[pk], m = sprite(L[a.src], a.h, { dim: 0.8 });
    m.position.set(x, -0.08, z); if (flip) m.scale.x = -1; g.add(m);   // sunk a touch so no pixel row hovers over the floor
    const sh = blobShadow(m.userData.w * 0.48); sh.material.opacity = 0.42; sh.scale.y = 0.7; sh.position.set(x, 0.02, z + 0.25); g.add(sh); S.shadows.push(sh);
    const pan = pk === 'lamp' && magentaPanel(L[a.src]);
    if (pan) {
      const u = m.userData.upp, pw = (pan.x1 - pan.x0) * u, ph = (pan.y1 - pan.y0) * u;
      const tt = tickerTex(); tt.repeat.set(1, ph / pw / 16);
      const tm = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tt, color: new THREE.Color(1.5, 1.3, 1.5) }));
      const cx = ((pan.x0 + pan.x1) / 2 - pan.w / 2) * u * (flip ? -1 : 1);
      tm.position.set(x + cx, -0.08 + (pan.h - (pan.y0 + pan.y1) / 2) * u, z + 0.02); g.add(tm); S.tickers.push(tt);
    }
  }
  for (const [kind, x] of C.breakables) {
    const st = BREAK[kind].map(k => PT[k]);
    const m = sprite(st[0], 0, { upp: UPP, dim: 0.78 }); m.position.set(x, -0.04, -1.0); g.add(m);
    const sh = blobShadow(m.userData.w * 0.5); sh.position.set(x, 0.03, -0.9); g.add(sh); S.shadows.push(sh);
    S.breakables.push({ kind, m, sh, states: st, state: 0, x, w: m.userData.w, h: m.userData.h, gone: false });
  }
  const FZ = 11, ft = PT.ly_front, fhh = viewH(FZ) * 1.3, fw = fhh * ft.image.width / ft.image.height;
  const PV = 0.55, pb = CAM_Y - 0.5 - fhh / 2;          // only the plants from the lower part of the picture, sparse so they just peek in
  for (let x = -C.W / 2 - 16, i = 0; x < C.W / 2 + 16; x += fw * 1.7, i++) {
    const pg = new THREE.PlaneGeometry(fw, fhh * PV), uv = pg.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * PV);
    const m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: ft, alphaTest: 0.5, fog: false }));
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
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); cg.setIndex(idx);
    const m = new THREE.Mesh(cg, cableM); m.position.z = FZ; m.frustumCulled = false; g.add(m);
  }
  for (const [x, y, z, s] of C.vents) S.vents.push(steamVent(g, new THREE.Vector3(x, y, z), s));
  // 3D stalls with their own lights, light cones, floor glow and cooking steam
  for (const [kind, x, z] of C.stalls || []) {
    const st = makeStall(kind); st.g.position.set(x, 0, z); g.add(st.g); S.stalls.push(st);
    const at = p => [x + p[0], p[1], z + p[2]];
    for (const b of st.beams) beam(sg, at(b.from), at(b.to), b.r, b.color, b.k);
    for (const p of st.pools) pool(sg, x + p.x, z + p.z, p.rx, p.rz, p.color, p.k);
    for (const [sx, sy, sz, size] of st.steam) S.vents.push(steamVent(g, new THREE.Vector3(x + sx, sy, z + sz), size, 0xffe8d8, 12));
    const sh = blobShadow(3.6); sh.material.opacity = 0.45; sh.scale.y = 1.1; sh.position.set(x, 0.02, z + 1.6); g.add(sh); S.shadows.push(sh);
    S.spriteLights.push({ x, r: 5, k: 0.1, c: new THREE.Color(st.theme.light) });
  }
  for (const [kind, x, z] of C.structures || []) {
    const st = kind === 'sign' ? makeSignBack() : makeMast(); st.g.position.set(x, 0, z); g.add(st.g); S.stalls.push(st);
    if (kind === 'sign') { pool(sg, x, C.railZ + 1.4, 8, 1.4, 0xff3fb0, 0.14); S.spriteLights.push({ x, r: 9, k: 0.06, c: new THREE.Color(1, 0.25, 0.7) }); }
  }
  // life: plants, more holograms, the blimp, drones (each updates itself every frame)
  S.life = [];
  (C.plants || []).forEach(([kind, x, y, z, s], i) => { const p = makePlant(kind, s, 11 + i * 7); p.g.position.set(x, y, z); g.add(p.g); S.life.push(p); });
  (C.holos || []).forEach((kind, i) => { const h = makeHolo(kind, 5 + i); h.g.position.z = -30 - i * 4; g.add(h.g); S.life.push(h); });
  if (C.blimp) { const b = makeBlimp(); g.add(b.g); S.life.push(b); }
  for (let i = 0; i < (C.drones || 0); i++) { const d = makeDrone(i, { y: [4.5, 8], z: [-7, -14], x: C.W / 2 - 4 }); g.add(d.g); S.life.push(d); }
  if (C.birds) { const b = makeBirds(C.birds[0], C.birds[1], C.railZ + 0.3, C.W); g.add(b.g); S.life.push(b); }
  for (const [x, top, z, r, c, k] of C.beams || []) {
    beam(sg, [x, top, z], [x, 0.05, z + 1.4], r, c, k); S.spriteLights.push({ x, r: 3.5, k: 0.12, c: new THREE.Color(c) });
  }
  for (const [x, z, rx, rz, c, k] of C.pools || []) pool(sg, x, z, rx, rz, c, k);
  if (C.mist) { mist(sg, -8, 3.2, C.mist, 0.16); mist(sg, -28, 9, C.mist, 0.1); mist(sg, 4, 1.4, C.mist, 0.08); }
  S.bokeh = bokeh(sg, C.bokeh || [0xffffff], 16);
  if (C.weather === 'petals') S.petals = petals(g, 700, C.petalFrom || []);
  S.holo = hologram(); S.holo.position.set(S.holo.userData.x, C.holoY ?? 13, -34); g.add(S.holo);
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
// builds and shows a stage; returns what the rules need: its width and where the breakable props stand
export async function setStage(key) {
  if (stage?.key === key) return info();
  if (building) await building;
  let done; building = new Promise(r => (done = r));
  try {
    const S = await buildStage(key);
    if (stage) {
      scene.remove(stage.g); softScene.remove(stage.soft);
      for (const grp of [stage.g, stage.soft]) grp.traverse(o => { o.geometry?.dispose(); if (o.material?.map?.isCanvasTexture) o.material.map.dispose(); o.material?.dispose?.(); });
    }
    stage = S; scene.add(S.g); softScene.add(S.soft); dripLines = S.drips; pieces.length = 0; car = null;
    scene.fog.color.set(S.C.fog); scene.background = new THREE.Color(S.C.sky);
    rays.lights = S.C.rays || []; rain.visible = !S.C.weather;
    blackout = 0; camera.position.x = camPiv = 0;
    return info();
  } finally { building = null; done(); }
}
const info = () => ({ key: stage.key, W: stage.W, props: stage.breakables.map(b => ({ kind: b.kind, x: b.x, w: b.w, h: b.h, hp: b.states.length })) });
export const stageKey = () => stage?.key;
export const propStates = () => (stage ? stage.breakables.map(b => b.state) : []);

// ---------- breakables: one picture per hit, the last hit cuts the picture into pieces ----------
let blackout = 0, shake = 0;
const pieces = [];
// the prop at index i took a hit from someone flying in direction dir
export function propHit(i, dir, broke) {
  const b = stage?.breakables[i]; if (!b || b.gone) return;
  const face = new THREE.Vector3(b.x - dir * b.w * 0.3, b.h * 0.55, 0.2);
  if (b.kind === 'cab') {
    sparks(face, -dir, 70, ELECTRIC, 13); embers(face, 14, HOT); shards(face, -dir, 10, METAL, 6);
    if (broke) { blackout = 1.4; sparks(face, dir, 60, ELECTRIC, 12); embers(face, 20, HOT); }
    addShake(broke ? 0.6 : 0.5);
  } else if (b.kind === 'vend') {                    // glass, neon and drink cans
    shards(face, dir, 22, GLASS, 8); sparks(face, -dir, 26, NEON, 9); shards(face, dir, broke ? 30 : 10, CANS, 6);
    if (broke) { embers(face, 16, NEON); dustAt(new THREE.Vector3(b.x, 0.1, 0), 14); }
    addShake(broke ? 0.55 : 0.45);
  } else {
    shards(face, dir, 26, PLASTIC, 7); dustAt(new THREE.Vector3(b.x, 0.1, 0), 12);
    addShake(0.4);
  }
  b.state++;
  if (broke) shatter(b, dir); else setSprite(b.m, b.states[Math.min(b.state, b.states.length - 1)]);
}
// guest catching up, or a new round: show each prop as the given number of hits left it, without effects
export function setProps(hits) {
  if (!stage) return;
  stage.breakables.forEach((b, i) => {
    const h = hits[i] || 0, gone = h >= b.states.length;
    b.state = h; b.gone = gone; b.m.visible = !gone;
    if (!gone) setSprite(b.m, b.states[h]);
    if (gone) stage.g.remove(b.sh); else if (!b.sh.parent) stage.g.add(b.sh);
  });
}
function shatter(b, dir) {
  const t = b.m.material.map, w = b.w, h = b.h, z0 = b.m.position.z;
  const cols = { cab: 4, vend: 4, cr: 3 }[b.kind], rows = { cab: 4, vend: 6, cr: 3 }[b.kind];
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
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const m = new THREE.Mesh(pg, mat); mat.userData.n++;
      m.position.set(b.x + (cx - 0.5) * w, Math.max(r, cy * h), z0 + rnd(0, 0.3)); stage.g.add(m);
      const s = b.kind === 'cab' ? 1 : 1.2;
      pieces.push({ m, r, life: rnd(2.2, 3.4),
        v: new THREE.Vector3((dir * rnd(1.5, 6) + (cx - 0.5) * rnd(2, 6)) * s, (rnd(2.5, 7.5) + cy * 2) * s, rnd(-0.6, 2.6)),
        spin: new THREE.Vector3(rnd(-5, 5), rnd(-5, 5), rnd(-11, 11)), rest: false });
    }
  }
  b.m.visible = false; b.gone = true; stage.g.remove(b.sh);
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

// ---------- the bonus car: parked behind the fight line, taken apart piece by piece ----------
// st: null, or { x, n: { part: 0..3 }, dead }; parts with n 3 fly off (glass shatters), the body at 3 is a wreck
let car = null;
function shed(m, dir, hard = 1) {                    // a part comes off: keep its place in the world, let it fly and tumble
  const p = new THREE.Vector3(), q = new THREE.Quaternion(); m.getWorldPosition(p); m.getWorldQuaternion(q);
  m.parent.remove(m); m.position.copy(p); m.quaternion.copy(q); scene.add(m);
  const r = Math.max(0.15, (m.geometry?.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere)).radius * 0.5);
  m.material.userData.n = (m.material.userData.n || 0) + 1;
  pieces.push({ m, r, life: rnd(2.6, 4), v: new THREE.Vector3(dir * rnd(3, 7) * hard, rnd(5, 9) * hard, rnd(1.5, 3.5)), spin: new THREE.Vector3(rnd(-6, 6), rnd(-6, 6), rnd(-8, 8)) });
}
export function showCar(st) {
  if (!st) { if (car) { stage.g.remove(car.g); car = null; } return; }
  if (!car) { car = makeBonusCar(); car.g.position.set(st.x, 0, -1.6); stage.g.add(car.g); car.applied = {}; car.deadT = 0; }
  for (const id in st.n) {
    const n = st.n[id], was = car.applied[id] || 0;
    if (n === was) continue;
    car.applied[id] = n;
    const m = car.parts[id]; if (!m) continue;
    const dir = st.dir?.[id] || 1;
    if (n >= 3 && id !== 'body') {
      const wp = new THREE.Vector3(); m.getWorldPosition(wp);
      if (id.startsWith('glass')) { sparks(wp, dir, 36, GLASS, 9); m.visible = false; }
      else if (m.isGroup) { [...m.children].forEach(c => shed(c, dir, 0.8)); car.g.remove(m); car.state(id, 3, dir); sparks(wp, dir, 20, GUARD, 8); }   // pods, the nose, the lamp cluster
      else { (m.userData.extra || []).forEach(e => shed(e, dir, 0.6)); shed(m, dir); sparks(wp, dir, 20, GUARD, 8); }
      if (id.startsWith('light')) sparks(wp, dir, 16, ELECTRIC, 8);
    } else car.state(id, n, dir);
    if (id === 'body' && n >= 3) {                   // the wreck: everything still on it jumps, smoke and fire follow
      for (const k of ['glassF', 'glassS', 'glassB', 'doorF', 'doorB', 'trunk', 'lightB']) if ((car.applied[k] || 0) < 3 && car.parts[k].parent) { car.applied[k] = 3; if (k.startsWith('glass')) car.parts[k].visible = false; else shed(car.parts[k], Math.random() > 0.5 ? 1 : -1, 1.3); }
      for (const k of ['stripe', 'stripe2', 'handle', 'sign', 'antenna', 'beacon']) if (car.extras[k].parent) shed(car.extras[k], 1, 0.7);
      addShake(0.5); embers(new THREE.Vector3(st.x, 1.6, -1.2), 40, HOT); car.dead = true;
    }
  }
  if (car.dead) embers(new THREE.Vector3(st.x + rnd(-2.8, 2.8), rnd(1.4, 2.4), -1.2), 2, HOT);
}
export function carHit(x, y, dir, glass) { sparks(new THREE.Vector3(x, y, -0.6), dir, glass ? 20 : 12, glass ? GLASS : GUARD, 8); addShake(0.1); }

// ---------- hit effects the rules ask for ----------
const addShake = a => { if (!still) shake = Math.max(shake, a); };
export const fx = {
  // a landed hit: x, y where it connects, dir the way it pushes; by: 'nova' | 'hollis'
  hit(x, y, dir, by, heavy) {
    sparks(new THREE.Vector3(x, y, 0.3), dir, heavy ? 22 : 14, PAL[by] || HOT, heavy ? 10 : 8);
    addShake(heavy ? 0.22 : 0.12);
  },
  block(x, y, dir) { sparks(new THREE.Vector3(x, y, 0.3), dir, 8, GUARD, 6); addShake(0.05); },
  land(x, hard) { dustAt(new THREE.Vector3(x, 0.05, 0.3), hard ? 16 : 6); if (hard) addShake(0.25); },
  zap(x, y) { sparks(new THREE.Vector3(x, y, 0.3), 0, 24, ELECTRIC, 9); },
  fire(x, y, dir, by, big) { sparks(new THREE.Vector3(x, y, 0.3), dir, big ? 40 : 12, PAL[by] || HOT, big ? 12 : 7); addShake(big ? 0.3 : 0.06); },
  clash(x, y) { sparks(new THREE.Vector3(x, y, 0.3), 0, 40, ELECTRIC, 11); embers(new THREE.Vector3(x, y, 0.3), 12, HOT); addShake(0.2); },
  grab(x, y) { sparks(new THREE.Vector3(x, y, 0.3), 0, 6, GUARD, 4); },
  bump(x, y) { sparks(new THREE.Vector3(x, y, 0.3), 0, 18, GUARD, 7); embers(new THREE.Vector3(x, y, 0.3), 6, CYAN); addShake(0.08); },
  // ultimate: the city dims, the bloom swells, sparks rise around the fighter
  ult(x, by) { ultDim = 1.1; for (let i = 0; i < 5; i++) embers(new THREE.Vector3(x + rnd(-1, 1), rnd(0.5, 3), 0.3), 8, PAL[by] || HOT); addShake(0.35); },
  hack(x, y, by) { sparks(new THREE.Vector3(x, y, 0.3), 0, 30, CYAN, 8); },
};

// ---------- projectiles: glowing shapes in the lit scene (so they bloom), each fighter its own ----------
let ultDim = 0;
// every fighter's shot is a little group of glowing shapes with its own motion: trails, rings, steam, lightning.
// Local +x is the flight direction (the group is mirrored for shots flying left); anim(t, i) moves the parts.
const basicM = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, fog: false, ...o });
const addM = (c, op = 1) => basicM(c, { transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });
const plane = (w, h, m, x = 0, y = 0) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, 0); return q; };
const disc = (r, m, x = 0, y = 0, n = 12) => { const q = new THREE.Mesh(new THREE.CircleGeometry(r, n), m); q.position.set(x, y, 0); return q; };
const ring = (r0, r1, m, n = 18, len = Math.PI * 2) => new THREE.Mesh(new THREE.RingGeometry(r0, r1, n, 1, 0, len), m);
function bolt(n, c) {                                  // a zigzag of light between two points, redrawn by zig()
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: c, fog: false, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending }));
  l.frustumCulled = false; l.userData.n = n; return l;
}
function zig(l, x0, y0, x1, y1, amp) {
  const a = l.geometry.attributes.position, n = l.userData.n;
  for (let i = 0; i < n; i++) { const k = i / (n - 1), j = i && i < n - 1 ? (Math.random() - 0.5) * amp : 0; a.setXYZ(i, x0 + (x1 - x0) * k + j * 0.5, y0 + (y1 - y0) * k + j, 0.02); }
  a.needsUpdate = true;
}
// a dark disc behind a shot, so its shape stands out of its own bloom
const backing = r => { const q = disc(r, basicM(0x05070c), 0, 0, 14); q.position.z = -0.03; return q; };
const SHOT_LOOK = {
  nova: () => {                                        // a data shard: a spinning square with three fading squares behind, glitching
    const g = new THREE.Group(), core = plane(0.55, 0.55, basicM(C(0.17, 0.63, 0.68))), tr = [0.36, 0.26, 0.18].map((w, i) => plane(w, w, addM(C(0.18, 0.83, 0.95), 0.6 - i * 0.15), -0.45 - i * 0.42));
    g.add(backing(0.42), core, ...tr);
    g.userData.anim = (t, i) => { core.rotation.z = Math.PI / 4 + t * 8; tr.forEach((q, j) => { q.rotation.z = -t * 6 + j; q.position.y = Math.random() > 0.9 ? (Math.random() - 0.5) * 0.3 : 0; }); core.position.y = Math.random() > 0.94 ? (Math.random() - 0.5) * 0.25 : 0; };
    return g;
  },
  hollis: () => {                                      // a crossbow bolt with a burning tip and a flickering flame trail
    const g = new THREE.Group(), shaft = plane(1.3, 0.09, basicM(C(0.68, 0.30, 0.07))), tip = plane(0.22, 0.22, basicM(C(1.60, 1.20, 0.64)), 0.7);
    const flame = plane(0.9, 0.18, addM(C(0.95, 0.36, 0.08), 0.8), -0.95), flame2 = plane(0.5, 0.1, addM(C(0.95, 0.63, 0.19), 0.9), -0.75);
    g.add(flame, flame2, shaft, tip); tip.rotation.z = Math.PI / 4;
    g.userData.anim = t => { flame.scale.set(0.7 + Math.random() * 0.6, 0.6 + Math.random() * 0.8, 1); flame2.scale.y = 0.5 + Math.random(); tip.scale.setScalar(0.8 + 0.3 * Math.sin(t * 40)); };
    return g;
  },
  rix: () => {                                         // a chrome-fist shockwave: a pulsing ring with lightning crawling round it
    const g = new THREE.Group(), core = disc(0.3, addM(C(0.95, 0.78, 0.51), 0.9)), rg = ring(0.38, 0.5, basicM(C(0.68, 0.52, 0.31))), arc = ring(0.56, 0.62, addM(C(0.95, 0.82, 0.57), 0.8), 18, Math.PI * 0.9);
    const b1 = bolt(7, C(0.68, 0.63, 0.45)), b2 = bolt(7, C(0.68, 0.63, 0.45)); g.add(backing(0.5), core, rg, arc, b1, b2);
    g.userData.anim = t => { const k = 0.85 + 0.2 * Math.sin(t * 24); rg.scale.setScalar(k); arc.rotation.z = -t * 14; if (Math.random() < 0.5) { zig(b1, -0.2, 0.55, 0.6, -0.4, 0.35); zig(b2, 0.1, -0.6, -0.65, 0.3, 0.35); } b1.visible = b2.visible = Math.random() > 0.25; };
    return g;
  },
  luxe: () => {                                        // a sonic ring: two magenta rings beating against each other, a soft heart
    const g = new THREE.Group(), r1 = ring(0.32, 0.46, basicM(C(0.68, 0.12, 0.58), { side: THREE.DoubleSide })), r2 = ring(0.54, 0.62, addM(C(0.80, 0.22, 0.95), 0.7)), heart = disc(0.26, addM(C(0.95, 0.32, 0.87), 0.3));
    g.add(backing(0.5), heart, r1, r2);
    g.userData.anim = (t, i) => { r1.scale.setScalar(1 + 0.25 * Math.sin(t * 30 + i)); r2.scale.setScalar(1 - 0.18 * Math.sin(t * 30 + i)); r2.scale.y *= 0.8; heart.scale.setScalar(1 + 0.3 * Math.sin(t * 15)); };
    return g;
  },
  kruemel: () => {                                     // a robot vacuum flung on its edge: a spinning disc, its brushes whirring round it
    const g = new THREE.Group(), body = disc(0.42, basicM(C(0.51, 0.65, 0.68)), 0, 0, 14), rim = ring(0.36, 0.44, basicM(C(0.41, 0.53, 0.68))), eye = disc(0.1, basicM(C(0.30, 1.50, 1.60)), 0.18, 0, 8);
    const brush = ring(0.48, 0.56, addM(C(0.76, 0.88, 0.95), 0.7), 12, Math.PI * 0.6), brush2 = brush.clone(); brush2.rotation.z = Math.PI; g.add(backing(0.46), body, rim, eye, brush, brush2);
    g.userData.anim = (t, i) => { const sq = 0.34 + 0.1 * Math.sin(t * 26 + i); body.scale.y = rim.scale.y = eye.scale.y = sq; eye.position.x = 0.18 * Math.cos(t * 26 + i); brush.rotation.z = t * 25; brush2.rotation.z = t * 25 + Math.PI; brush.scale.y = brush2.scale.y = sq * 1.5; };
    return g;
  },
  oma: () => {                                         // a scalding dumpling: golden, a dark fold, steam curling off it
    const g = new THREE.Group(), ball = disc(0.26, basicM(C(0.68, 0.55, 0.38)), 0, 0, 10), fold = disc(0.14, basicM(C(0.68, 0.43, 0.22)), -0.06, 0.04, 8);
    const steam = [0, 1, 2].map(j => disc(0.09 - j * 0.02, addM(C(0.95, 0.95, 0.95), 0.5), -0.1 - j * 0.12, 0.3 + j * 0.16, 8)); g.add(backing(0.3), ball, fold, ...steam);
    g.userData.anim = (t, i) => { ball.rotation.z = fold.rotation.z = -t * 9; steam.forEach((q, j) => { const k = (t * 1.6 + j * 0.33) % 1; q.position.set(-0.1 - k * 0.5 + 0.08 * Math.sin(t * 12 + j), 0.22 + k * 0.55, 0); q.material.opacity = 0.55 * (1 - k); }); };
    return g;
  },
  kanal: () => {                                       // a wall of TV static: a tall band of green noise with scan bars sliding through
    const g = new THREE.Group(), wall = plane(0.3, 1.7, basicM(C(0.20, 0.68, 0.23))), bars = [0, 1, 2].map(() => plane(0.5, 0.05, addM(C(0.71, 0.95, 0.77), 0.9))), ghost = plane(0.4, 1.5, addM(C(0.24, 0.95, 0.30), 0.3), -0.3);
    g.add(ghost, wall, ...bars);
    g.userData.anim = (t, i) => { wall.scale.x = 0.6 + Math.random() * 0.8; wall.material.color.setRGB(0.6 + Math.random(), 2.2 + Math.random() * 0.6, 0.7 + Math.random()); bars.forEach((b, j) => { b.position.y = ((t * (0.9 + j * 0.4) + j * 0.33) % 1 - 0.5) * 1.6; b.scale.x = 0.6 + Math.random() * 0.8; }); ghost.position.x = -0.3 - Math.random() * 0.2; ghost.visible = Math.random() > 0.3; };
    return g;
  },
  regent: () => {                                      // a golden energy blast: a white-hot core in a halo, lightning snapping off it, a streak behind
    const g = new THREE.Group(), core = disc(0.3, basicM(C(1.60, 1.44, 0.88)), 0, 0, 14), halo = disc(0.62, addM(C(0.95, 0.72, 0.17), 0.45), 0, 0, 16), streak = plane(1.5, 0.25, addM(C(0.95, 0.70, 0.19), 0.6), -0.95);
    const b1 = bolt(6, C(0.68, 0.61, 0.31)), b2 = bolt(6, C(0.68, 0.61, 0.31)); g.add(backing(0.5), streak, halo, core, b1, b2);
    g.userData.anim = (t, i) => { halo.scale.setScalar(1 + 0.15 * Math.sin(t * 40 + i)); core.scale.setScalar(0.9 + 0.1 * Math.sin(t * 50)); streak.scale.y = 0.6 + Math.random() * 0.7; if (Math.random() < 0.6) { zig(b1, 0.1, 0.1, 0.4 + Math.random() * 0.5, 0.5 + Math.random() * 0.4, 0.4); zig(b2, -0.1, -0.1, -0.3 - Math.random() * 0.5, -0.5 - Math.random() * 0.4, 0.4); } b1.visible = Math.random() > 0.4; b2.visible = Math.random() > 0.4; };
    return g;
  },
};
const shotPool = [];
let shotList = [];
const disposeAll = o => o.traverse(q => { q.geometry?.dispose(); q.material?.dispose?.(); });
// list: [{ x, y, ch, big, d }] as the rules hold them; d is the flight direction
export function showShots(list) {
  shotList = list;
  list.forEach((s, i) => {
    let p = shotPool[i];
    if (!p || p.ch !== s.ch) {
      if (p) { scene.remove(p.m); disposeAll(p.m); }
      p = shotPool[i] = { ch: s.ch, m: (SHOT_LOOK[s.ch] || SHOT_LOOK.nova)() }; scene.add(p.m);
    }
    const k = s.big ? 2.6 : 1;
    p.m.visible = true; p.m.position.set(s.x, s.y, 0.2); p.m.scale.set(k * (s.d || 1), k, 1);
    p.m.userData.anim?.(time, i);
  });
  for (let i = list.length; i < shotPool.length; i++) shotPool[i].m.visible = false;
}

// ---------- frame: ambient life, effects, camera, render ----------
let time = 0, camPiv = 0, swing = 0;
export function frame(dt, camX) {
  if (!stage) return;
  time += dt;
  if (!still) {
    updateCars(dt); if (!stage.C.weather) updateRain(dt); updateWater(dt);
    if (stage.petals) stage.petals.update(dt, camera.position.x, time, stage.C.railZ - 0.8, stage.C.front);
    const wind = stage.petals ? stage.petals.gust : 0.5;
    for (const st of stage.stalls) st.update(dt, time, wind);
    const fx = views.map(v => v.m.position.x);
    for (const l of stage.life) l.update(dt, time, camera.position.x, stage.W, wind, fx);
    if (car) car.update(dt, time);
    stage.vents.forEach(v => updateSteam(v, dt, 0.35));
    if (stage.train) {
      const t = stage.train; t.t -= dt;
      if (t.t < 0) {
        t.tr.position.x += 70 * dt;
        if (Math.abs(t.tr.position.x + 19 - camera.position.x) < 30) addShake(0.12);
        if (t.tr.position.x > camera.position.x + 160) { t.t = rnd(14, 22); t.tr.position.x = camera.position.x - 220; }
      }
    }
  }
  for (const s of shotList) if (Math.random() < 0.7) sparks(new THREE.Vector3(s.x, s.y, 0.2), -(s.d || 1), s.big ? 4 : 1, PAL[s.ch] || HOT, 4);
  updateParts(dt); updatePieces(dt);
  for (const v of views) tint(v, time);
  for (const t of stage.tickers) t.offset.y = (t.offset.y + dt * 0.22) % 1;          // LED banner text runs up the lamp
  const ho = stage.holo;
  if (ho) {
    ho.userData.x += dt * 2.2; if (ho.userData.x > stage.W / 2 + 50) ho.userData.x = -stage.W / 2 - 50;
    ho.position.x = ho.userData.x + camera.position.x * 0.45;                         // far away: drifts slower than the fight
    ho.material.uniforms.uTime.value = time;
    ho.material.uniforms.uA.value = Math.random() > 0.97 ? 0.25 : 0.75 + 0.1 * Math.sin(time * 9);
  }
  // camera follows the fight and stops at the stage ends; it swings round the fight a little as it moves (lagging
  // behind, like a camera operator), so near things turn against far ones instead of only sliding
  const lim = stage.W / 2 - halfW(), cx = clamp(camX, -lim, lim), prev = camPiv;
  camPiv += (cx - camPiv) * Math.min(1, dt * 4);
  const vel = dt > 0 ? (camPiv - prev) / dt : 0;
  swing += (clamp(-vel * 0.016, -0.08, 0.08) - swing) * Math.min(1, dt * 1.4);
  const th = still ? 0 : swing + 0.024 * Math.sin(time * 0.21) + 0.008 * Math.sin(time * 0.53 + 1);
  camera.position.set(camPiv + Math.sin(th) * CAM_Z, CAM_Y + (still ? 0 : 0.1 * Math.sin(time * 0.17)) + (shake ? (Math.random() - 0.5) * shake : 0), Math.cos(th) * CAM_Z);
  shake = Math.max(0, shake - dt * 1.5);
  camera.lookAt(camPiv, LOOK_Y, 0);
  updateSoft(still ? 0 : dt, time, camera.position.x, stage.bokeh);
  // a broken power cabinet makes the neon behind it flicker out for a moment
  let on = blackout > 0 ? (Math.random() > 0.55 ? 1 : 0.25) : (Math.random() > 0.996 ? 0.8 : 1);
  if (blackout > 0) blackout -= dt;
  if (ultDim > 0) { ultDim -= dt; on *= 0.35; }
  for (const m of stage.mids) m.material.color.setScalar(on);
  bloom.strength = ultDim > 0 ? 1.4 : 0.85 * (blackout > 0 ? on : 1);
  rays.gain = on;
  composer.render();
}
export function snapCamera(x) { camera.position.x = camPiv = x; }
updateRain(0);
