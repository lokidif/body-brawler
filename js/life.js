// Zoombrawl stage life: what makes the city feel grown over and lived in, built in code on tiny pixel textures like
// the stalls. Plants in pots and planters, creepers along railings, vines hanging off cables; holograms besides the
// dragon (a koi, a jellyfish); an advertising blimp with a searchlight; delivery drones buzzing about.
// Everything returns { g, update(dt, time, camX, W, wind) } and goes into the stage's `life` list.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ctex, shade, lam, glow, boxM, strut, bake, rand, rr, setSeed, PPU } from './stall3d.js?v=3';

// ---------- plants ----------
const GREENS = [0x2f7a46, 0x3c9254, 0x55ae64, 0x245634, 0x44ac78];
// a cluster of pixel leaves on a clear ground: the one texture every quad of a plant shares
function leafTex(w, h, n, tint = 1) {
  return ctex(w, h, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    for (let i = 0; i < n; i++) {
      const cx = rr(3, W - 3), cy = rr(3, H - 3), rx = rr(2.2, 4.5), ry = rx * rr(0.45, 0.8), a = rr(0, Math.PI), col = GREENS[rand() * GREENS.length | 0];
      x.save(); x.translate(cx, cy); x.rotate(a);
      x.fillStyle = shade(col, 0.7 * tint); x.beginPath(); x.ellipse(0.5, 1, rx, ry, 0, 0, Math.PI * 2); x.fill();   // the dark underside
      x.fillStyle = shade(col, tint); x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = shade(col, 1.45 * tint); x.fillRect(-1, -1, 2, 1);                                                // a glint
      x.restore();
    }
  });
}
// a stem with leaves along it: vertical (a vine hanging off something) or horizontal (a creeper along a rail)
function vineTex(w, h, vertical) {
  return ctex(w, h, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    const L = vertical ? H : W, n = Math.round(L / 5);
    x.strokeStyle = shade(0x1a3a22, 1); x.lineWidth = 1.5; x.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = i / n, wob = Math.sin(t * 9) * (vertical ? W * 0.18 : H * 0.14);
      const px = vertical ? W / 2 + wob : t * W, py = vertical ? t * H : H * 0.55 + wob;
      i ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    x.stroke();
    for (let i = 0; i < n * 1.6; i++) {
      const t = rr(0.02, 0.98), side = rand() > 0.5 ? 1 : -1, col = GREENS[rand() * GREENS.length | 0], r = rr(1.8, 3.4);
      const px = vertical ? W / 2 + Math.sin(t * 9) * W * 0.18 + side * r * 0.9 : t * W;
      const py = vertical ? t * H : H * 0.55 + Math.sin(t * 9) * H * 0.14 - (rand() > 0.3 ? r : -r) * 0.9;
      x.fillStyle = shade(col, 0.72); x.beginPath(); x.ellipse(px, py + 1, r, r * 0.6, side * 0.5, 0, Math.PI * 2); x.fill();
      x.fillStyle = shade(col, 1); x.beginPath(); x.ellipse(px, py, r, r * 0.6, side * 0.5, 0, Math.PI * 2); x.fill();
    }
  });
}
// a touch of self-light: at night the leaves must still read as green where no lamp reaches them
const leafMat = t => lam({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0x22482c, emissiveIntensity: 1.0 });
// quads scattered in an ellipsoid, every one facing roughly forward, merged into one mesh
function bush(rx, ry, rz, n, tint = 1) {
  const t = leafTex(1.6, 1.6, 26, tint), geos = [];
  for (let i = 0; i < n; i++) {
    const q = new THREE.PlaneGeometry(rr(1.0, 1.5), rr(0.9, 1.3));
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rr(-0.3, 0.3), rr(-0.7, 0.7), rr(-0.5, 0.5)));
    const u = rr(0, Math.PI * 2), v = rr(-1, 1), r = Math.cbrt(rr(0.2, 1));
    m.setPosition(Math.cos(u) * Math.sqrt(1 - v * v) * rx * r, (v * 0.6 + 0.5) * ry * r + ry * 0.35, Math.sin(u) * Math.sqrt(1 - v * v) * rz * r);
    geos.push(q.applyMatrix4(m));
  }
  return new THREE.Mesh(mergeGeometries(geos), leafMat(t));
}
// kinds: pot (a planter with a bush), bush (straight on the ground), hang (a vine from the point down, length s),
// creep (a creeper along a rail, length s). s scales the first two.
export function makePlant(kind, s = 1, seed = 11) {
  setSeed(seed);
  const g = new THREE.Group(), anim = [];
  let sway = 0.04;
  if (kind === 'pot' || kind === 'bush') {
    if (kind === 'pot') {
      const plastic = rand() > 0.5;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * s, 0.32 * s, 0.5 * s, 8), lam({ color: plastic ? 0x20303a : 0x4a2a22 }));
      pot.position.y = 0.25 * s; g.add(pot);
      if (plastic) { const ring = boxM(g, 0.86 * s, 0.04, 0.86 * s, glow(0x36e2cf, 0.9), 0, 0.42 * s, 0); ring.scale.set(1, 1, 1); }
      const b = bush(0.8 * s, 0.9 * s, 0.6 * s, 11, 1); b.position.y = 0.45 * s; g.add(b);
    } else { const b = bush(1.3 * s, 1.0 * s, 0.9 * s, 14, 0.95); g.add(b); }
    bake(g);
  } else if (kind === 'hang') {
    const L = s, t = vineTex(0.6, L, true);
    for (const a of [0, Math.PI / 2]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, L), leafMat(t)); m.geometry.translate(0, -L / 2, 0); m.rotation.y = a; g.add(m);
    }
    sway = 0.09;
  } else if (kind === 'creep') {
    const L = s, t = vineTex(L, 0.9, false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.9), leafMat(t)); m.position.y = 0.2; g.add(m);
    const m2 = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.9), leafMat(t)); m2.position.set(0, 0.1, 0.25); m2.scale.x = -1; g.add(m2);
    sway = 0.02;
  }
  const ph = rr(0, 6);
  return { g, update(dt, t, camX, W, wind = 0.5) { g.rotation.z = Math.sin(t * 1.3 + ph) * sway * (0.4 + wind) + Math.sin(t * 3.1 + ph) * sway * 0.3 * wind; } };
}

// ---------- holograms: ads of light in the sky, scanlined, flickering ----------
function holoMat(map, { amp = 1.0, tail = 0, speed = 1.6, k = 0.22, pulse = 0, tint = [1, 1, 1], gain = 1.5 }) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, uTime: { value: 0 }, uA: { value: 1 }, uTint: { value: new THREE.Vector3(...tint) } },
    vertexShader: `uniform float uTime; varying vec2 vUv;
      void main(){ vUv = uv; vec3 p = position;
        float sw = sin(p.x * ${k.toFixed(3)} - uTime * ${speed.toFixed(3)});
        p.y += sw * ${amp.toFixed(3)} * (1.0 + ${tail.toFixed(3)} * (1.0 - uv.x));
        p.x += sin(p.y * 0.9 - uTime * 1.2 + uv.x * 3.0) * ${pulse.toFixed(3)} * (1.0 - uv.y);
        p.x *= 1.0 + ${(pulse * 0.08).toFixed(3)} * sin(uTime * 1.5) * step(0.55, uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform float uA; uniform vec3 uTint; varying vec2 vUv;
      void main(){ vec4 c = texture2D(map, vUv); float scan = 0.55 + 0.45 * step(0.5, fract(gl_FragCoord.y * 0.5));
        gl_FragColor = vec4(c.rgb * uTint * scan * uA * ${gain.toFixed(2)} * c.a, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
function koiTex() {
  return ctex(7, 3, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    const cy = H / 2;
    x.fillStyle = '#ff7a2a'; x.beginPath(); x.ellipse(W * 0.52, cy, W * 0.32, H * 0.26, 0, 0, Math.PI * 2); x.fill();   // body, head to the right
    x.fillStyle = '#ffe9d0';                                                                                           // white patches
    for (const [px, py, r] of [[0.42, 0.42, 0.11], [0.62, 0.58, 0.09], [0.55, 0.38, 0.06]]) { x.beginPath(); x.ellipse(W * px, H * py, W * r, H * r * 1.6, 0, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#2a1a20'; for (const [px, py] of [[0.48, 0.52], [0.66, 0.4], [0.37, 0.6]]) x.fillRect(W * px, H * py, 2, 2);   // black spots
    x.fillStyle = '#ff9a4a';                                                                                           // tail and fins
    x.beginPath(); x.moveTo(W * 0.22, cy); x.lineTo(W * 0.02, H * 0.08); x.lineTo(W * 0.1, cy); x.lineTo(W * 0.02, H * 0.92); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(W * 0.5, cy + H * 0.2); x.lineTo(W * 0.42, H * 0.98); x.lineTo(W * 0.6, cy + H * 0.22); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(W * 0.45, cy - H * 0.24); x.lineTo(W * 0.5, H * 0.02); x.lineTo(W * 0.58, cy - H * 0.22); x.closePath(); x.fill();
    x.fillStyle = '#1a0a10'; x.fillRect(W * 0.76, cy - 2, 2, 2);                                                       // the eye
    x.fillStyle = '#ffffff'; x.fillRect(W * 0.76, cy - 2, 1, 1);
  });
}
function jellyTex() {
  return ctex(4, 7, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    const gr = x.createRadialGradient(W / 2, H * 0.2, 2, W / 2, H * 0.22, W * 0.5);
    gr.addColorStop(0, '#ffd0ff'); gr.addColorStop(0.6, '#c04ad0'); gr.addColorStop(1, '#2a60c0');
    x.fillStyle = gr; x.beginPath(); x.ellipse(W / 2, H * 0.22, W * 0.48, H * 0.2, 0, Math.PI, 0); x.closePath(); x.fill();   // the dome
    x.fillStyle = '#ff8ad0';
    for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(W * (0.3 + i * 0.13), H * 0.2, 2, 4, 0, 0, Math.PI * 2); x.fill(); } // its insides
    x.lineWidth = 1;                                                                                                   // tentacles
    for (let i = 0; i < 8; i++) {
      const px = W * (0.12 + i * 0.11), ph = rr(0, 6); x.strokeStyle = i % 2 ? '#8ad0ff' : '#ff9ae8'; x.beginPath(); x.moveTo(px, H * 0.24);
      for (let y = H * 0.24; y < H * 0.98; y += 2) x.lineTo(px + Math.sin(y * 0.25 + ph) * 2.2, y);
      x.stroke();
    }
  });
}
// kind: koi (swims along, turns at the stage ends) or jelly (drifts up through the picture, pulsing)
export function makeHolo(kind, seed = 5) {
  setSeed(seed);
  let m;
  if (kind === 'koi') { m = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.3, 48, 1), holoMat(koiTex(), { amp: 0.45, tail: 2.5, speed: 5, k: 1.1, tint: [1.3, 1.0, 0.8], gain: 2.0 })); }
  else { m = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 9.5, 16, 32), holoMat(jellyTex(), { amp: 0, pulse: 0.6, tint: [1.0, 0.9, 1.3], gain: 1.7 })); }
  m.frustumCulled = false; m.position.y = kind === 'koi' ? rr(10, 14) : rr(8, 15);
  const u = { x: rr(-18, 18), dir: rand() > 0.5 ? 1 : -1, vy: 0 };
  return { g: m, update(dt, t, camX, W) {
    if (kind === 'koi') {
      u.x += u.dir * dt * 3.2;
      if (u.x > W / 2 + 30) u.dir = -1; if (u.x < -W / 2 - 30) u.dir = 1;
      m.scale.x = u.dir; m.position.y += Math.sin(t * 0.7) * dt * 0.3;
    } else {
      m.position.y += dt * 0.45; u.x += Math.sin(t * 0.3) * dt * 0.6;
      if (m.position.y > 26) { m.position.y = 4; u.x = rr(-W / 2, W / 2); }
    }
    m.position.x = u.x + camX * 0.45;
    m.material.uniforms.uTime.value = t;
    m.material.uniforms.uA.value = Math.random() > 0.975 ? 0.3 : 0.7 + 0.1 * Math.sin(t * 7 + u.x);
  } };
}

// ---------- an advertising blimp crossing the sky, its screen running glyphs, a searchlight sweeping the city ----------
function adTex() {
  return ctex(9, 2.4, (x, W, H) => {
    x.fillStyle = '#0a0612'; x.fillRect(0, 0, W, H);
    const txt = '空中広告 · MEGA·AIR · 夜 · NIGHT SKY ·';
    x.font = `bold ${Math.round(H * 0.5)}px "Noto Sans JP", sans-serif`; x.textBaseline = 'middle'; x.fillStyle = '#ff3fb0'; x.fillText(txt, 2, H / 2);
    x.fillStyle = '#36e2cf'; x.fillRect(0, 2, W, 2); x.fillRect(0, H - 4, W, 2);
    for (let i = 0; i < 12; i++) { x.fillStyle = i % 3 ? '#36e2cf' : '#ffe27a'; x.fillRect(i * W / 12 + 2, H - 8, 3, 2); }
  }, true);
}
export function makeBlimp(seed = 23) {
  setSeed(seed);
  const g = new THREE.Group(), hull = lam({ color: 0x2a2634 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), hull); body.scale.set(7, 1.8, 1.8); g.add(body);
  for (const [y, z] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) { const f = boxM(g, 2.2, 0.08, 1.2, hull, -5.2, y, z); f.rotation.x = z ? Math.PI / 2 : 0; }
  boxM(g, 2.4, 0.7, 0.9, lam({ color: 0x1a1820 }), 0.6, -2.0, 0);
  strut(g, [-0.4, -1.6, 0], [-0.4, -1.1, 0], 0.08, hull); strut(g, [1.6, -1.6, 0], [1.6, -1.1, 0], 0.08, hull);
  bake(g);
  const ad = adTex(), screen = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.4), new THREE.MeshBasicMaterial({ map: ad, color: new THREE.Color(1.4, 1.4, 1.4), fog: false }));
  screen.position.set(0.3, 0.1, 1.72); g.add(screen);
  const red = boxM(g, 0.25, 0.25, 0.25, glow(0xff2020, 2), -7, 0, 0), grn = boxM(g, 0.25, 0.25, 0.25, glow(0x40ff60, 2), 7, 0, 0);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.8, 16, 12, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.9, 1.0), transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  cone.geometry.translate(0, -8, 0); cone.position.set(0.6, -2.3, 0); g.add(cone);
  const u = { x: rr(-50, 50), dir: rand() > 0.5 ? 1 : -1, v: 2.2 };
  g.position.set(u.x, 17, -40);
  return { g, update(dt, t, camX, W) {
    u.x += u.dir * u.v * dt;
    if (u.x > W / 2 + 110) { u.dir = -1; } if (u.x < -W / 2 - 110) { u.dir = 1; }
    g.position.x = u.x; g.scale.x = u.dir; g.position.y = 17 + Math.sin(t * 0.23) * 0.6;
    ad.offset.x = (t * 0.06) % 1;
    cone.rotation.z = Math.sin(t * 0.31) * 0.5; cone.rotation.x = Math.sin(t * 0.17) * 0.3;
    red.material.color.setRGB(Math.sin(t * 3) > 0.6 ? 2.4 : 0.2, 0.05, 0.05); grn.material.color.setRGB(0.05, Math.sin(t * 3 + 1.5) > 0.6 ? 2.2 : 0.2, 0.1);
  } };
}

// ---------- delivery drones: hover, dart to a new spot now and then, blink ----------
export function makeDrone(i = 0, zone = { y: [5, 8.5], z: [-9, -17], x: 28 }) {
  setSeed(31 + i);
  const g = new THREE.Group(), dark = lam({ color: 0x262a32 });
  boxM(g, 0.5, 0.14, 0.5, dark, 0, 0, 0); boxM(g, 0.28, 0.12, 0.28, lam({ color: 0x3a3e48 }), 0, -0.12, 0);   // body and the parcel
  for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) {
    strut(g, [0, 0.02, 0], [x, 0.06, z], 0.05, dark);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 10), new THREE.MeshBasicMaterial({ color: 0x9aa0aa, transparent: true, opacity: 0.3, fog: false }));
    r.position.set(x, 0.1, z); g.add(r);
  }
  bake(g);
  const ledC = new THREE.Color(i % 2 ? 0xff3030 : 0x30ff80);
  const led = boxM(g, 0.08, 0.06, 0.08, glow(ledC, 2), 0, 0.1, 0.26), eye = boxM(g, 0.12, 0.06, 0.02, glow(0x36e2cf, 1.6), 0, -0.02, 0.26);
  g.scale.setScalar(1.7);                              // a parcel drone is about a metre across
  const home = () => new THREE.Vector3(rr(-zone.x, zone.x), rr(...zone.y), rr(...zone.z));
  const u = { at: home(), to: home(), t: rr(2, 6), ph: rr(0, 6) };
  g.position.copy(u.at);
  return { g, update(dt, t) {
    u.t -= dt;
    if (u.t < 0) { u.to = home(); u.t = rr(4, 10); }
    const d = u.to.clone().sub(u.at), k = Math.min(1, dt * 0.9); u.at.add(d.multiplyScalar(k));
    g.position.set(u.at.x + Math.sin(t * 1.7 + u.ph) * 0.25, u.at.y + Math.sin(t * 2.3 + u.ph) * 0.15, u.at.z);
    g.rotation.z = -d.x * 0.25; g.rotation.x = d.z * 0.25;
    led.material.color.copy(ledC).multiplyScalar(Math.sin(t * 5 + u.ph) > 0.5 ? 2.2 : 0.15);
    eye.visible = Math.random() > 0.02;
  } };
}

// ---------- pigeons on the railing: they sit, take off when a fighter comes close, and come back elsewhere ----------
function birdTex(pose) {
  return ctex(0.8, 0.6, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    const cy = H * 0.58;
    if (pose === 'up') { x.fillStyle = '#6a7080'; x.beginPath(); x.moveTo(W * 0.45, cy - 1); x.lineTo(W * 0.2, 1); x.lineTo(W * 0.35, cy); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(W * 0.55, cy - 1); x.lineTo(W * 0.8, 1); x.lineTo(W * 0.65, cy); x.closePath(); x.fill(); }
    x.fillStyle = '#8a8f9a'; x.beginPath(); x.ellipse(W * 0.48, cy, W * 0.3, H * 0.22, 0, 0, Math.PI * 2); x.fill();     // body
    x.fillStyle = '#5a6070'; x.beginPath(); x.ellipse(W * 0.74, cy - H * 0.2, W * 0.11, H * 0.14, 0, 0, Math.PI * 2); x.fill();   // head
    x.fillStyle = '#4a7a5a'; x.fillRect(W * 0.66, cy - H * 0.14, 2, 2);                                               // the green sheen
    x.fillStyle = '#e0a040'; x.fillRect(W * 0.84, cy - H * 0.2, 2, 1);                                                // beak
    if (pose === 'down') { x.fillStyle = '#6a7080'; x.beginPath(); x.moveTo(W * 0.45, cy); x.lineTo(W * 0.2, H - 1); x.lineTo(W * 0.35, cy + 2); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(W * 0.55, cy); x.lineTo(W * 0.8, H - 1); x.lineTo(W * 0.65, cy + 2); x.closePath(); x.fill(); }
    if (pose === 'sit') { x.fillStyle = '#6a7080'; x.beginPath(); x.ellipse(W * 0.42, cy - 1, W * 0.2, H * 0.12, -0.2, 0, Math.PI * 2); x.fill();   // folded wing
      x.fillStyle = '#e07a40'; x.fillRect(W * 0.42, cy + H * 0.2, 1, 2); x.fillRect(W * 0.52, cy + H * 0.2, 1, 2); }  // feet
    else { x.fillStyle = '#5a6070'; x.beginPath(); x.moveTo(W * 0.2, cy); x.lineTo(W * 0.02, cy - 2); x.lineTo(W * 0.02, cy + 2); x.closePath(); x.fill(); }   // tail spread
  });
}
// n birds on a rail at height y and depth z; fx (the fighters' x) comes with every update
export function makeBirds(n, y, z, W, seed = 41) {
  setSeed(seed);
  const g = new THREE.Group(), T = { sit: birdTex('sit'), up: birdTex('up'), down: birdTex('down') }, birds = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.6), new THREE.MeshBasicMaterial({ map: T.sit, alphaTest: 0.5, side: THREE.DoubleSide }));
    m.material.color.setScalar(0.8); m.position.set(rr(-W / 2 + 4, W / 2 - 4), y + 0.3, z); m.scale.x = rand() > 0.5 ? 1 : -1; g.add(m);
    birds.push({ m, st: 'sit', t: rr(20, 60), vx: 0, vy: 0, flap: 0 });
  }
  const show = (b, k) => { if (b.m.material.map !== T[k]) { b.m.material.map = T[k]; b.m.material.needsUpdate = true; } };
  return { g, update(dt, t, camX, Wd, wind, fx = []) {
    for (const b of birds) {
      const m = b.m; b.t -= dt;
      if (b.st === 'sit') {
        const near = fx.some(x => Math.abs(x - m.position.x) < 3.4);
        m.scale.y = 1 + 0.04 * Math.sin(t * 6 + m.position.x);                                        // breathing, a peck now and then
        if (near || b.t < 0) { b.st = 'fly'; b.vx = (near ? Math.sign(m.position.x - fx[0]) || 1 : m.scale.x) * rr(2.5, 4.5); b.vy = rr(3, 4.5); m.scale.x = Math.sign(b.vx); m.scale.y = 1; }
      } else if (b.st === 'fly') {
        m.position.x += b.vx * dt; m.position.y += b.vy * dt; b.vy += dt * 0.8;
        b.flap += dt; show(b, Math.floor(b.flap / 0.08) % 2 ? 'up' : 'down');
        if (m.position.y > 16) { b.st = 'away'; b.t = rr(8, 25); m.visible = false; }
      } else if (b.st === 'away') {
        if (b.t < 0) {                                                                                // back: glide down to a free spot
          let x = rr(-W / 2 + 4, W / 2 - 4); for (let k = 0; k < 6 && fx.some(f => Math.abs(f - x) < 6); k++) x = rr(-W / 2 + 4, W / 2 - 4);
          m.position.set(x - 4, 13, z); m.visible = true; b.st = 'land'; b.vx = 2.2; b.vy = -2.6; m.scale.x = 1; b.land = x;
        }
      } else if (b.st === 'land') {
        m.position.x += b.vx * dt; m.position.y += b.vy * dt; b.vy = Math.max(-2.6, b.vy + dt * 0.6);
        b.flap += dt; show(b, Math.floor(b.flap / 0.14) % 2 ? 'up' : 'down');
        if (m.position.y <= y + 0.3) { m.position.y = y + 0.3; b.st = 'sit'; b.t = rr(20, 60); show(b, 'sit'); }
      }
    }
  } };
}
