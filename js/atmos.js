// Zoombrawl atmosphere: the light that makes the pixel scene feel like a place. The scene itself is drawn on a coarse
// pixel grid; everything here is smooth and drawn at full resolution on top of it, the way light and haze sit over
// pixel art in a lit 3D scene:
//  - light shafts: a light source hidden behind trees or buildings shines through every gap the pixel scene leaves
//    (read from its depth), blurred toward the viewer; when the camera moves, the gaps and the rays move with it
//  - beams: soft cones under lamps and lanterns, with dust drifting through them
//  - mist: slow drifting haze close to the ground and further back
//  - bokeh: out-of-focus lights right in front of the lens, which slide past fast when the camera moves
//  - petals: cherry blossom petals instead of rain, tumbling in the wind
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const rnd = (a, b) => a + Math.random() * (b - a);

// shared by every soft material: the pixel scene's depth, the screen size and the clock
export const shared = {
  tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 0.1 }, uFar: { value: 700 }, uTime: { value: 0 },
};
export const softScene = new THREE.Scene();
const SOFT_HEAD = `#include <packing>
  uniform sampler2D tDepth; uniform vec2 uRes; uniform float uNear, uFar; uniform float uTime;
  // 1 where this fragment is in front of the pixel scene, fading to 0 within soft units behind it
  float occl(float viewZ, float soft) {
    float sz = perspectiveDepthToViewZ(texture2D(tDepth, gl_FragCoord.xy / uRes).x, uNear, uFar);
    return clamp((viewZ - sz) / soft + 1.0, 0.0, 1.0);
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

// ---------- the pass that draws the soft scene over the pixel image ----------
export class SoftPass extends Pass {
  constructor(camera) { super(); this.camera = camera; this.needsSwap = false; }
  render(r, write, read) {
    const ac = r.autoClear; r.autoClear = false;
    r.setRenderTarget(this.renderToScreen ? null : read); r.render(softScene, this.camera);
    r.autoClear = ac;
  }
}

// ---------- light shafts ----------
// up to two hidden lights per stage: { p: [x, y, z], c: [r, g, b], r: radius on screen (0..1 of the height), k: strength }
const N_RAY = 40;
export class RaysPass extends Pass {
  constructor(camera, color) {
    super(); this.camera = camera; this.needsSwap = false; this.lights = []; this.gain = 1;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    this.blur = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { ...shared, tColor: { value: color }, uL: { value: [new THREE.Vector3(), new THREE.Vector3()] },
        uC: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uR: { value: [0.1, 0.1] }, uN: { value: 0 }, uAsp: { value: 16 / 9 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `#include <packing>
        uniform sampler2D tDepth, tColor; uniform float uNear, uFar, uAsp; uniform vec3 uL[2]; uniform vec3 uC[2]; uniform float uR[2]; uniform int uN;
        varying vec2 vUv;
        // light leaks where the pixel scene is further away than the light: sky and far layers inside the light's disc,
        // plus a little from bright neon around it
        float src(vec2 uv, vec3 L, float R) {
          if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
          float sz = perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar);
          if (sz > L.z - 0.5) return 0.0;
          float d = length((uv - L.xy) * vec2(uAsp, 1.0));
          vec3 c = texture2D(tColor, uv).rgb;
          float lum = dot(c, vec3(0.3, 0.59, 0.11));
          return smoothstep(R, R * 0.12, d) + smoothstep(0.5, 1.4, lum) * 0.5 * smoothstep(R * 5.0, 0.0, d);
        }
        void main() {
          vec3 acc = vec3(0.0);
          for (int k = 0; k < 2; k++) {
            if (k >= uN) break;
            vec2 delta = (vUv - uL[k].xy) * (0.92 / ${N_RAY}.0), uv = vUv;
            float ill = 1.0, sum = 0.0;
            for (int i = 0; i < ${N_RAY}; i++) { uv -= delta; sum += src(uv, uL[k], uR[k]) * ill; ill *= 0.955; }
            acc += uC[k] * sum / ${N_RAY}.0;
          }
          gl_FragColor = vec4(acc, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    }));
    this.add = new FullScreenQuad(new THREE.MeshBasicMaterial({ map: this.rt.texture, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
    this.v = new THREE.Vector3();
  }
  setGrid(w, h) { this.rt.setSize(Math.max(1, w), Math.max(1, h)); this.blur.material.uniforms.uAsp.value = w / h; }
  render(r, write, read) {
    const u = this.blur.material.uniforms, cam = this.camera, seen = [];
    for (const L of this.lights) {                    // the two strongest lights on (or just off) the screen
      const z = this.v.set(...L.p).applyMatrix4(cam.matrixWorldInverse).z;
      if (z > -1) continue;
      this.v.set(...L.p).project(cam);
      const x = this.v.x * 0.5 + 0.5, y = this.v.y * 0.5 + 0.5;
      const off = Math.max(0, Math.abs(x - 0.5) - 0.6, Math.abs(y - 0.5) - 0.6);   // fade out lights off the screen
      const k = L.k * this.gain * Math.max(0, 1 - off * 2.5) * (L.flick ? 1 - L.flick * Math.random() : 1);
      if (k > 0.01) seen.push({ x, y, z, k, L });
    }
    seen.sort((a, b) => b.k - a.k);
    let n = 0;
    for (const s of seen.slice(0, 2)) {
      u.uL.value[n].set(s.x, s.y, s.z); u.uC.value[n].set(s.L.c[0] * s.k, s.L.c[1] * s.k, s.L.c[2] * s.k); u.uR.value[n] = s.L.r; n++;
    }
    u.uN.value = n;
    if (!n) return;
    r.setRenderTarget(this.rt); r.clear(); this.blur.render(r);
    const ac = r.autoClear; r.autoClear = false;
    r.setRenderTarget(this.renderToScreen ? null : read); this.add.render(r);
    r.autoClear = ac;
  }
}

// ---------- beams: a soft cone from a lamp down to the ground ----------
function beamMat(color, k) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uK: { value: k } },
    vertexShader: `varying vec3 vN, vV, vW; varying float vT, vZ;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vZ = mv.z; vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        vT = uv.y; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: SOFT_HEAD + `uniform vec3 uColor; uniform float uK; varying vec3 vN, vV, vW; varying float vT, vZ;
      void main() {
        float side = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);            // thick through the middle, soft at the rim
        float along = pow(vT, 1.4) * smoothstep(1.0, 0.93, vT);                    // bright at the lamp, fading toward the ground
        float dust = 0.65 + 0.7 * noise(vW.xy * 1.6 + vec2(uTime * 0.15, uTime * 0.45)) * noise(vW.zy * 0.9 - uTime * 0.2);
        gl_FragColor = vec4(uColor * side * along * dust * uK * occl(vZ, 1.2), 1.0);
      }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}
// dust motes: tiny smooth specks that only show inside the beams
const DUST = 420, dustPos = new Float32Array(DUST * 3), dustCol = new Float32Array(DUST * 3), dust = [];
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3)); dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
const dustPts = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true,
  blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
dustPts.frustumCulled = false; softScene.add(dustPts);

export function beam(group, from, to, radius, color, k = 0.5) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.ConeGeometry(radius, len, 28, 1, true), beamMat(color, k));
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());
  m.frustumCulled = false; group.add(m);
  const B = { a, b, radius, color: new THREE.Color(color), k, m };
  for (let i = 0; i < Math.round(DUST / 12) && dust.length < DUST; i++) dust.push(spawnMote({ beam: B, t: Math.random() }));
  return B;
}
function spawnMote(d) {
  const B = d.beam, t = rnd(0.12, 1), ang = rnd(0, Math.PI * 2), rr = Math.sqrt(Math.random()) * B.radius * t * 0.8;
  d.p = B.a.clone().lerp(B.b, t).add(new THREE.Vector3(Math.cos(ang) * rr, 0, Math.sin(ang) * rr));
  d.v = new THREE.Vector3(rnd(-0.12, 0.12), rnd(-0.08, 0.1), rnd(-0.05, 0.05)); d.life = rnd(3, 8); d.age = 0; d.tw = rnd(0, 6);
  d.fall = 1 - t;
  return d;
}
export function clearBeams() { dust.length = 0; dustGeo.setDrawRange(0, 0); }

// ---------- mist: soft drifting haze sheets ----------
function mistMat(color, k, top) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uK: { value: k }, uTop: { value: top } },
    vertexShader: `varying vec3 vW; varying float vZ; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
      vec4 mv = viewMatrix * w; vZ = mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: SOFT_HEAD + `uniform vec3 uColor; uniform float uK, uTop; varying vec3 vW; varying float vZ;
      void main() {
        float h = clamp(vW.y / uTop, 0.0, 1.0), low = pow(1.0 - h, 2.0);
        float n = noise(vec2(vW.x * 0.08 + uTime * 0.05, vW.y * 0.25)) * 0.6 + noise(vec2(vW.x * 0.21 - uTime * 0.08, vW.y * 0.6 + 3.0)) * 0.4;
        gl_FragColor = vec4(uColor * low * (0.35 + n) * uK * occl(vZ, 3.0), 1.0);
      }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
export function mist(group, z, top, color, k, width = 200) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, top), mistMat(color, k, top));
  m.position.set(0, top / 2 - 0.2, z); m.frustumCulled = false; group.add(m);
  return m;
}

// ---------- bokeh: blurred lights right in front of the lens ----------
function bokehTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(0.7, 'rgba(255,255,255,.6)'); g.addColorStop(0.88, 'rgba(255,255,255,.72)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(32, 32, 31, 0, Math.PI * 2); x.fill();
  return new THREE.CanvasTexture(c);
}
const BOKEH = bokehTex();
export function bokeh(group, palette, n = 16) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: BOKEH, color: palette[i % palette.length], transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
    const z = rnd(12.5, 16);                          // low or high in the frame, out of the way of the fight
    s.userData = { x: rnd(-9, 9), y: Math.random() < 0.65 ? rnd(0.1, 1.3) : rnd(3.7, 4.8), z, a: rnd(0.04, 0.11), ph: rnd(0, 6), sp: rnd(0.2, 0.6) };
    s.scale.setScalar(rnd(0.1, 0.38)); s.frustumCulled = false; group.add(s); list.push(s);
  }
  return list;
}

// ---------- light pools: where a lamp lights the wet floor ----------
export function pool(group, x, z, rx, rz, color, k) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), new THREE.ShaderMaterial({
    uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uK: { value: k } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; varying float vZ; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
      vec4 mv = viewMatrix * w; vZ = mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: SOFT_HEAD + `uniform vec3 uColor; uniform float uK; varying vec2 vUv; varying vec3 vW; varying float vZ;
      void main() { float d = length(vUv * 2.0 - 1.0), f = pow(max(0.0, 1.0 - d), 1.8);
        float wet = 0.75 + 0.5 * noise(vW.xz * 2.2);
        gl_FragColor = vec4(uColor * f * wet * uK * occl(vZ, 0.8), 1.0); }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z); m.frustumCulled = false; group.add(m);
  return m;
}

// ---------- petals: pink pixels tumbling in the wind, some coming from the trees ----------
export function petals(scene, n, sources) {
  const geo = new THREE.PlaneGeometry(0.17, 0.11);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.frustumCulled = false;
  const tones = [0xffc4dc, 0xffa6c8, 0xffe0ec, 0xf58fb8, 0xffd2e4].map(c => new THREE.Color(c).multiplyScalar(0.72));   // pink, but under the bloom threshold
  const P = [];
  for (let i = 0; i < n; i++) { P.push({ i, p: new THREE.Vector3(), v: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), rest: 0 }); mesh.setColorAt(i, tones[i % tones.length]); }
  scene.add(mesh);
  const o = new THREE.Object3D();
  const S = { mesh, P, sources, wind: 1, gust: 0 };
  const spawn = (q, cx, top) => {
    const src = sources.length && Math.random() < 0.55 ? sources[(Math.random() * sources.length) | 0] : null;
    if (src) q.p.set(src[0] + rnd(-src[3], src[3]), src[1] + rnd(-src[4], src[4]), src[2] + rnd(-1, 1));
    else q.p.set(cx + rnd(-34, 30), top ? rnd(14, 22) : rnd(-1, 22), rnd(-26, 12));
    q.v.set(rnd(0.6, 1.6), -rnd(0.5, 1.1), rnd(-0.2, 0.2));
    q.spin.set(rnd(-4, 4), rnd(-3, 3), rnd(-5, 5)); q.rot.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); q.rest = 0;
  };
  S.update = (dt, cx, time, floorZ0, floorZ1) => {
    S.gust = 0.6 + 0.6 * Math.sin(time * 0.37) * Math.sin(time * 0.11 + 1.3);
    for (const q of P) {
      if (!q.init) { spawn(q, cx, false); q.init = true; }
      if (q.rest > 0) { q.rest -= dt; if (q.rest <= 0) spawn(q, cx, true); }
      else {
        q.p.x += (q.v.x * (0.6 + S.gust) + Math.sin(time * 1.7 + q.i) * 0.5) * dt;
        q.p.y += (q.v.y + Math.sin(time * 2.3 + q.i * 0.7) * 0.25) * dt;
        q.p.z += q.v.z * dt;
        q.rot.x += q.spin.x * dt; q.rot.y += q.spin.y * dt; q.rot.z += q.spin.z * dt;
        if (q.p.y <= 0.02) {
          if (q.p.z > floorZ0 && q.p.z < floorZ1 && Math.random() < 0.6) { q.p.y = 0.02; q.rot.set(-Math.PI / 2, 0, rnd(0, 6)); q.rest = rnd(2, 7); }
          else spawn(q, cx, true);
        }
        if (q.p.x > cx + 40 || q.p.x < cx - 44) spawn(q, cx, false);
      }
      o.position.copy(q.p); o.rotation.copy(q.rot); o.updateMatrix(); mesh.setMatrixAt(q.i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return S;
}

// ---------- per frame ----------
export function updateSoft(dt, time, cx, bokehList) {
  shared.uTime.value = time;
  for (const s of bokehList || []) {                 // fixed in the world (so they rush past), wrapped around the camera
    const u = s.userData, span = 9;
    while (u.x - cx > span) u.x -= 2 * span;
    while (u.x - cx < -span) u.x += 2 * span;
    s.position.set(u.x, u.y, u.z);
    s.material.opacity = u.a * (0.65 + 0.35 * Math.sin(time * u.sp + u.ph));
  }
  let n = 0;
  for (const d of dust) {
    d.age += dt;
    if (d.age > d.life) spawnMote(d);
    d.p.addScaledVector(d.v, dt);
    const k = Math.sin(Math.PI * d.age / d.life) * (0.55 + 0.45 * Math.sin(time * 3 + d.tw)) * d.beam.k * 2.2 * (1 - d.fall * 0.7);
    dustPos[n * 3] = d.p.x; dustPos[n * 3 + 1] = d.p.y; dustPos[n * 3 + 2] = d.p.z;
    dustCol[n * 3] = d.beam.color.r * k; dustCol[n * 3 + 1] = d.beam.color.g * k; dustCol[n * 3 + 2] = d.beam.color.b * k; n++;
  }
  dustGeo.setDrawRange(0, n); dustGeo.attributes.position.needsUpdate = true; dustGeo.attributes.color.needsUpdate = true;
}
