// Zoombrawl street stalls as real little 3D buildings: a counter, a back wall full of stuff, posts, a slanted roof, a
// glowing sign, cloth curtains and paper lanterns that sway, stools in front, and their own lights that fall on the
// wood and the floor. Every surface is a tiny hand-made pixel texture, so on the scene's pixel grid they read as
// pixel art, but the camera can swing around them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PPU = 14;                                          // texels per world unit, about the scene's pixel grid
let seed = 7;
export const setSeed = s => { seed = s; };
export const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export const rr = (a, b) => a + rand() * (b - a);

export function ctex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas'); c.width = Math.max(4, Math.round(w * PPU)); c.height = Math.max(4, Math.round(h * PPU));
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false; draw(x, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// canvas colours stay in sRGB (the texture is marked sRGB), so scale the hex channels directly
export const shade = (hex, k) => `rgb(${Math.min(255, ((hex >> 16) & 255) * k) | 0},${Math.min(255, ((hex >> 8) & 255) * k) | 0},${Math.min(255, (hex & 255) * k) | 0})`;
function glyphs(x, text, cx, cy, size, color, vertical = false) {
  x.font = `bold ${size}px "Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
  if (!vertical) { x.fillText(text, cx, cy); return; }
  const ch = [...text], step = size * 1.05;
  ch.forEach((g, i) => x.fillText(g, cx, cy + (i - (ch.length - 1) / 2) * step));
}
// textures
const planks = (w, h, base, vertical = true) => ctex(w, h, (x, W, H) => {
  x.fillStyle = shade(base, 1); x.fillRect(0, 0, W, H);
  const n = vertical ? Math.round(W / 5) : Math.round(H / 4);
  for (let i = 0; i < n; i++) {
    x.fillStyle = shade(base, rr(0.75, 1.15));
    if (vertical) x.fillRect(i * 5, 0, 4, H); else x.fillRect(0, i * 4, W, 3);
  }
  x.fillStyle = shade(base, 0.45);
  for (let i = 0; i < W * H / 60; i++) x.fillRect(rand() * W | 0, rand() * H | 0, 1, 1);
  x.fillRect(0, H - 2, W, 2); x.fillRect(0, 0, W, 1);
});
const metalTex = (w, h, base) => ctex(w, h, (x, W, H) => {          // corrugated roof sheet with rust streaks
  for (let i = 0; i < W; i++) { x.fillStyle = shade(base, i % 3 === 0 ? 1.25 : i % 3 === 1 ? 0.95 : 0.7); x.fillRect(i, 0, 1, H); }
  for (let i = 0; i < W / 6; i++) { x.fillStyle = shade(0x7a3a18, rr(0.6, 1)); x.fillRect(rand() * W | 0, 0, 1, rand() * H | 0); }
});
const wallTex = (w, h, base, slips, slipColor) => ctex(w, h, (x, W, H) => {   // tiles plus menu slips pinned to the wall
  x.fillStyle = shade(base, 1); x.fillRect(0, 0, W, H);
  x.fillStyle = shade(base, 0.7); for (let i = 0; i < W; i += 6) x.fillRect(i, 0, 1, H); for (let j = 0; j < H; j += 6) x.fillRect(0, j, W, 1);
  for (let i = 0; i < slips; i++) {
    const sx = 3 + i * ((W - 6) / slips), sw = (W - 6) / slips - 2;
    x.fillStyle = slipColor; x.fillRect(sx | 0, 3, sw | 0, H * 0.42 | 0);
    x.fillStyle = '#2a1a1a'; for (let k = 0; k < 4; k++) x.fillRect((sx + sw / 2 - 1) | 0, 5 + k * 3, 2, 2);
    x.fillStyle = '#b02020'; x.fillRect((sx + sw / 2 - 1) | 0, (H * 0.42 - 2) | 0, 2, 2);
  }
});
const clothTex = (w, h, base, glyph, ink) => ctex(w, h, (x, W, H) => {
  x.fillStyle = shade(base, 1); x.fillRect(0, 0, W, H);
  x.fillStyle = shade(base, 0.7); x.fillRect(0, 0, W, 2); x.fillRect(0, H - 1, W, 1);
  if (glyph) glyphs(x, glyph, W / 2, H * 0.55, Math.min(W, H) * 0.62, ink);
});
const lanternTex = (base, glyph) => ctex(2.2, 0.8, (x, W, H) => {
  const g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, shade(base, 0.55)); g.addColorStop(0.5, shade(base, 1.2)); g.addColorStop(1, shade(base, 0.55));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(0,0,0,.35)'; for (let j = 2; j < H; j += 3) x.fillRect(0, j, W, 1);   // paper ribs
  x.fillStyle = '#1a0a0a'; x.fillRect(0, 0, W, 2); x.fillRect(0, H - 2, W, 2);
  if (glyph) glyphs(x, glyph, W / 2, H / 2, H * 0.55, '#1a0606');
});
const signTex = (w, h, text, fg, bg, vertical = false) => ctex(w, h, (x, W, H) => {
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.strokeStyle = fg; x.lineWidth = 1; x.strokeRect(1.5, 1.5, W - 3, H - 3);
  glyphs(x, text, W / 2, H / 2 + 1, vertical ? W * 0.62 : Math.min(H * 0.68, W / Math.max(1, [...text].length) * 0.95), fg, vertical);
});
const screenTex = (fg) => ctex(1.2, 2.4, (x, W, H) => {          // scrolling code on the tech shop's screens
  x.fillStyle = '#04080c'; x.fillRect(0, 0, W, H);
  for (let j = 1; j < H; j += 2) { x.fillStyle = rand() > 0.3 ? fg : '#ff4fd8'; x.fillRect(1 + (rand() * 3 | 0), j, (rand() * (W - 4) | 0) + 1, 1); }
}, true);

// ---------- one stall ----------
const THEMES = {
  ramen:  { wood: 0x6a3a22, roof: 0x5a6068, cloth: 0x1f2a5a, ink: '#e8eef8', noren: ['ラ', 'ー', 'メ', 'ン'], sign: 'ラーメン', signFg: '#ffe9f4', signBg: '#d0145a',
            lantern: 0xe0302a, lglyph: '麺', light: 0xffb36a, slip: '#efe2c0', inside: 'pots', neon: 0xff3d8a },
  bar:    { wood: 0x3a2a24, roof: 0x3c434c, cloth: 0x5a1020, ink: '#ffd8a8', noren: ['酒', '場'], sign: 'BAR 酒', signFg: '#b8fff6', signBg: '#05343a',
            lantern: 0xe86a1a, lglyph: '酒', light: 0xffa050, slip: '#e8d4a0', inside: 'bottles', neon: 0x36f2e0 },
  grill:  { wood: 0x5a3018, roof: 0x6a5a48, cloth: 0x8a1a12, ink: '#fff0d0', noren: ['焼', '鳥'], sign: '焼鳥', signFg: '#fff4c0', signBg: '#c83010',
            lantern: 0xf04a20, lglyph: '焼', light: 0xff8a3a, slip: '#f0dcb0', inside: 'grill', neon: 0xffb020 },
  tech:   { wood: 0x2a3038, roof: 0x30363e, cloth: 0x0c2a30, ink: '#7ff6ff', noren: ['電', '脳'], sign: 'ジャンク', signFg: '#7ff6ff', signBg: '#0a1a30',
            lantern: 0x2ad0e0, lglyph: '電', light: 0x8ae8ff, slip: '#a8f0ff', inside: 'screens', neon: 0x2af0ff },
  tea:    { wood: 0x5a2a30, roof: 0x3a2a3a, cloth: 0xf0a0c0, ink: '#5a1030', noren: ['抹', '茶'], sign: '茶屋', signFg: '#ffe8f4', signBg: '#a0105a',
            lantern: 0xff6aa8, lglyph: '桜', light: 0xffb0d0, slip: '#ffe6ee', inside: 'tea', neon: 0xff5ab0 },
};
export const lam = (o) => new THREE.MeshLambertMaterial(o);
export const glow = (color, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), fog: false });
export function boxM(g, w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m; }

// returns { g, lights, beams, pools, steam, update(dt, time, wind) }; local frame: floor at y 0, front toward +z
export function makeStall(kind, s = 1) {
  const T = THEMES[kind] || THEMES.ramen;
  seed = 11 + kind.length * 31;
  const g = new THREE.Group(), anim = [];
  const W = 6.2, D = 2.6, CH = 1.95, RH = 4.6, fz = D / 2;          // width, depth, counter height, roof height, front
  // counter, top and a warm light line under the lip
  boxM(g, W, CH, 0.9, lam({ map: planks(W, CH, T.wood) }), 0, CH / 2, fz - 0.45);
  boxM(g, W + 0.35, 0.12, 1.2, lam({ map: planks(W + 0.35, 1.2, 0x8a5a36, false) }), 0, CH + 0.06, fz - 0.5);
  const strip = boxM(g, W, 0.05, 0.05, glow(T.neon, 1.6), 0, CH - 0.12, fz + 0.03);
  // side panels and back wall
  for (const sx of [-1, 1]) boxM(g, 0.12, RH - 0.2, D, lam({ map: planks(D, RH, T.wood) }), sx * (W / 2 - 0.06), (RH - 0.2) / 2, 0);
  boxM(g, W, RH - 0.2, 0.12, lam({ map: wallTex(W, RH - 0.2, 0x3a3434, 9, T.slip) }), 0, (RH - 0.2) / 2, -fz + 0.06);
  // posts
  const postM = lam({ color: 0x2a1a16 });
  for (const sx of [-1, 1]) boxM(g, 0.2, RH + 0.3, 0.2, postM, sx * (W / 2 + 0.05), (RH + 0.3) / 2, fz + 0.05);
  // roof: corrugated sheet sloping back, a fascia board with the sign, and a little overhang shadow line
  const roof = boxM(g, W + 1.0, 0.12, D + 1.2, lam({ map: metalTex(W + 1, D + 1.2, T.roof) }), 0, RH + 0.25, 0.25);
  roof.rotation.x = 0.16;
  const signW = Math.min(W - 0.6, 1.1 + [...T.sign].length * 0.85);
  const sign = boxM(g, signW, 0.78, 0.12, new THREE.MeshBasicMaterial({ map: signTex(signW, 0.78, T.sign, T.signFg, T.signBg), fog: false }), 0, RH + 0.62, fz + 0.62);
  sign.material.color.setScalar(1.05);
  boxM(g, W + 0.9, 0.22, 0.14, lam({ color: 0x1a1214 }), 0, RH - 0.05, fz + 0.5);
  anim.push((dt, t) => { const f = Math.random() > 0.985 ? 0.3 : 1.02 + 0.05 * Math.sin(t * 13); sign.material.color.setScalar(f); strip.material.color.set(T.neon).multiplyScalar(f > 0.9 ? 1.5 : 0.4); });
  // noren: cloth strips under the fascia that move in the wind
  const n = T.noren.length, nw = (W - 0.4) / n;
  T.noren.forEach((gl, i) => {
    const piv = new THREE.Group(); piv.position.set(-W / 2 + 0.2 + nw * (i + 0.5), RH - 0.15, fz + 0.45); g.add(piv);
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(nw - 0.06, 1.15), lam({ map: clothTex(nw, 1.15, T.cloth, gl, T.ink), side: THREE.DoubleSide }));
    cl.position.y = -0.58; piv.add(cl);
    const ph = rr(0, 6);
    anim.push((dt, t, wind) => { piv.rotation.x = -0.08 - 0.12 * wind * (0.6 + 0.4 * Math.sin(t * 1.7 + ph)) + 0.03 * Math.sin(t * 3.1 + ph); });
  });
  // paper lanterns at both front corners, swinging
  const lanterns = [];
  for (const sx of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(sx * (W / 2 + 0.05), RH - 0.1, fz + 0.75); g.add(piv);
    boxM(piv, 0.02, 0.35, 0.02, postM, 0, -0.17, 0);
    const lt = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.82, 12, 1), new THREE.MeshBasicMaterial({ map: lanternTex(T.lantern, T.lglyph), fog: false }));
    lt.material.color.setScalar(1.7); lt.position.y = -0.8; piv.add(lt);
    boxM(piv, 0.42, 0.06, 0.42, postM, 0, -0.38, 0); boxM(piv, 0.42, 0.06, 0.42, postM, 0, -1.22, 0);
    const ph = rr(0, 6);
    anim.push((dt, t, wind) => { piv.rotation.z = 0.07 * Math.sin(t * 1.3 + ph) + 0.05 * wind; piv.rotation.x = 0.04 * Math.sin(t * 0.9 + ph); lt.rotation.y = 0.2 * Math.sin(t * 0.7 + ph); });
    lanterns.push(new THREE.Vector3(sx * (W / 2 + 0.05), RH - 0.9, fz + 0.75));
  }
  // stools in front of the counter
  const seatM = lam({ color: T.cloth === 0xf0a0c0 ? 0xc04070 : 0xb02a2a }), legM = lam({ color: 0x404850 });
  for (const sx of [-1.9, 0, 1.9]) {
    const st = new THREE.Group(); st.position.set(sx + rr(-0.2, 0.2), 0, fz + 0.75); g.add(st);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.16, 10), seatM); seat.position.y = 1.32; st.add(seat);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.25, 6), legM); leg.position.y = 0.63; st.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.06, 10), legM); foot.position.y = 0.03; st.add(foot);
  }
  // what is inside, on the counter and the back shelves
  const steam = [], shelfM = lam({ color: 0x3a2618 });
  for (const sy of [2.55, 3.45]) boxM(g, W - 0.5, 0.08, 0.45, shelfM, 0, sy, -fz + 0.35);
  const items = (y, make) => { for (let x = -W / 2 + 0.6; x < W / 2 - 0.5; x += rr(0.32, 0.55)) make(x, y); };
  if (T.inside === 'pots' || T.inside === 'tea') {
    const potM = lam({ color: 0x9aa2aa }), bowlM = lam({ color: 0xf0ece0 }), rimM = lam({ color: 0xc02a2a });
    for (const px of [-1.6, 0.2, 1.8]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.6, 12), potM); pot.position.set(px, CH + 0.42, -0.4); g.add(pot);
      steam.push([px, CH + 0.8, -0.4, 0.42]);
    }
    for (const bx of [-2.3, -1.0, 0.9, 2.4]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.13, 0.17, 10), bowlM); b.position.set(bx, CH + 0.2, fz - 0.4); g.add(b);
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.025, 4, 12), rimM); r.rotation.x = Math.PI / 2; r.position.set(bx, CH + 0.29, fz - 0.4); g.add(r);
    }
    const jarM = [lam({ color: 0xd8c8a0 }), lam({ color: 0x4a6a3a }), lam({ color: 0xa03a2a })];
    for (const y of [2.59, 3.49]) items(y, (x, yy) => { const h = rr(0.2, 0.4); boxM(g, 0.24, h, 0.24, jarM[rand() * 3 | 0], x, yy + h / 2 + 0.04, -fz + 0.35); });
  } else if (T.inside === 'bottles') {
    const cols = [0x2ad06a, 0xd0a020, 0x3a7ad0, 0xc03a6a, 0xe0e0e0];
    for (const y of [2.59, 3.49]) items(y, (x, yy) => {
      const h = rr(0.35, 0.6), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[rand() * cols.length | 0]).multiplyScalar(rr(0.5, 1.1)) });
      boxM(g, 0.14, h, 0.14, m, x, yy + h / 2 + 0.04, -fz + 0.33); boxM(g, 0.06, 0.14, 0.06, m, x, yy + h + 0.1, -fz + 0.33);
    });
    boxM(g, W - 0.6, 0.04, 0.04, glow(T.neon, 1.4), 0, 2.5, -fz + 0.15);   // shelf backlight
    const glassM = lam({ color: 0xb8e0f0, transparent: true, opacity: 0.7 });
    for (const bx of [-2.2, -0.7, 1.1, 2.3]) boxM(g, 0.16, 0.24, 0.16, glassM, bx, CH + 0.24, fz - 0.35);
  } else if (T.inside === 'grill') {
    const grillM = lam({ color: 0x2a2a2c }), coal = glow(0xff5a10, 1.5);
    boxM(g, 3.2, 0.36, 0.8, grillM, 0, CH + 0.3, -0.2);
    const coals = boxM(g, 3.0, 0.05, 0.62, coal, 0, CH + 0.5, -0.2);
    const skM = lam({ color: 0xa8582a });
    for (let i = 0; i < 9; i++) boxM(g, 0.1, 0.07, 0.75, skM, -1.3 + i * 0.32, CH + 0.56, -0.2);
    anim.push((dt, t) => coals.material.color.setRGB(1.6 + 0.4 * Math.sin(t * 7) * Math.random(), 0.45, 0.06));
    for (const px of [-1, 0.2, 1.2]) steam.push([px, CH + 0.8, -0.2, 0.5]);
    const jarM = lam({ color: 0xd8c8a0 });
    for (const y of [2.59, 3.49]) items(y, (x, yy) => { const h = rr(0.2, 0.36); boxM(g, 0.26, h, 0.26, jarM, x, yy + h / 2 + 0.04, -fz + 0.35); });
  } else if (T.inside === 'screens') {
    const scr = [];
    for (let i = 0; i < 6; i++) {
      const tx = screenTex(i % 2 ? '#7ff6ff' : '#9dff9a'); tx.repeat.set(1, 0.5);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.6), new THREE.MeshBasicMaterial({ map: tx, color: new THREE.Color(1.3, 1.3, 1.3) }));
      m.position.set(-2.2 + (i % 3) * 2.2 + rr(-0.3, 0.3), i < 3 ? 3.0 : 3.85, -fz + 0.2); g.add(m); scr.push({ tx, sp: rr(0.05, 0.2) });
    }
    anim.push(dt => scr.forEach(s => (s.tx.offset.y = (s.tx.offset.y + dt * s.sp) % 1)));
    const partM = [lam({ color: 0x5a6270 }), lam({ color: 0x2a3440 }), lam({ color: 0x8a6a3a })];
    for (const y of [2.59]) items(y, (x, yy) => { const h = rr(0.15, 0.3); boxM(g, rr(0.2, 0.4), h, 0.3, partM[rand() * 3 | 0], x, yy + h / 2 + 0.04, -fz + 0.36); });
    for (let i = 0; i < 6; i++) boxM(g, rr(0.3, 0.6), rr(0.12, 0.25), rr(0.3, 0.5), partM[rand() * 3 | 0], rr(-2.6, 2.6), CH + 0.15, rr(-0.2, 0.6));
    const cab = boxM(g, 0.5, 0.35, 0.3, glow(0xff4fd8, 1.4), 2.4, CH + 0.2, fz - 0.4);
    anim.push((dt, t) => cab.material.color.setRGB(1.4, 0.3, 1.2).multiplyScalar(Math.random() > 0.97 ? 0.3 : 1));
  }
  if (T.inside === 'tea') {                                      // a blossom branch in a vase on the counter
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.5, 8), lam({ color: 0x20305a })); vase.position.set(2.5, CH + 0.3, 0.2); g.add(vase);
    const bl = lam({ color: 0xffb0d0 });
    for (let i = 0; i < 9; i++) boxM(g, 0.16, 0.16, 0.16, bl, 2.5 + rr(-0.45, 0.45), CH + 0.8 + rr(0, 0.7), 0.2 + rr(-0.2, 0.2));
  }
  // a hanging bare bulb inside: the stall's main light
  const bulb = boxM(g, 0.14, 0.18, 0.14, glow(T.light, 1.5), 0, RH - 0.55, 0.1);
  boxM(g, 0.02, 0.4, 0.02, postM, 0, RH - 0.25, 0.1);
  const L1 = new THREE.PointLight(T.light, 9 * s, 8, 1.5); L1.position.set(0, RH - 1.4, -0.2); g.add(L1);
  const L2 = new THREE.PointLight(T.light, 10 * s, 9, 1.4); L2.position.set(0, RH - 1.6, fz + 2.4); g.add(L2);
  anim.push((dt, t) => { const f = 1 + 0.05 * Math.sin(t * 17) * Math.sin(t * 5.3); L1.intensity = 9 * s * f; bulb.material.color.set(T.light).multiplyScalar(1.5 * f); });
  // a cable from the roof corner down past the side, and a little AC box on the roof
  boxM(g, 0.9, 0.55, 0.6, lam({ color: 0x3a4048 }), W / 2 - 0.9, RH + 0.62, -0.7);
  return {
    g, lights: [L1, L2], lanterns, kind, theme: T, steam,
    beams: [{ from: [0, RH - 0.6, 0.1], to: [0, 0.05, fz + 0.9], r: 1.9, color: T.light, k: 0.13 }],
    pools: [{ x: 0, z: fz + 1.3, rx: 4.2, rz: 1.6, color: T.light, k: 0.4 }, ...lanterns.map(p => ({ x: p.x, z: p.z + 0.6, rx: 1.4, rz: 0.8, color: T.lantern, k: 0.45 }))],
    update(dt, t, wind = 0.5) { for (const f of anim) f(dt, t, wind); },
  };
}

// ---------- rooftop structures ----------
// a thin beam between two points
const UP = new THREE.Vector3(0, 1, 0);
export function strut(g, a, b, t, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.BoxGeometry(t, A.distanceTo(B), t), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, B.clone().sub(A).normalize()); g.add(m); return m;
}
// the steel of the big rooftop builds never moves: fold it into one mesh per colour, so it costs a few draw calls
// (twice over, with the wet-floor mirror) instead of a hundred
export function bake(g) {
  const sets = new Map();
  for (const m of [...g.children]) {
    const mt = m.material;
    if (!m.isMesh || !mt.isMeshLambertMaterial || mt.map) continue;
    const key = mt.color.getHex() + ':' + mt.side;
    if (!sets.has(key)) sets.set(key, { mat: mt, geos: [] });
    m.updateMatrix(); const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    sets.get(key).geos.push(geo.applyMatrix4(m.matrix)); m.geometry.dispose(); g.remove(m);
  }
  for (const { mat, geos } of sets.values()) g.add(new THREE.Mesh(mergeGeometries(geos), mat));
}
// neon tubes: glyphs drawn as glowing strokes on a dark-transparent canvas
// 'halo': the light the tubes throw around the letters; 'back': the dark sheet-metal backs of the letters with lit edges
function neonTex(w, h, text, color, mode, pad = 0) {
  return ctex(w + 2 * pad, h + 2 * pad, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    const p = pad * PPU, size = Math.min((H - 2 * p) * 0.8, (W - 2 * p) / [...text].length * 1.0), cy = H / 2 + 1;
    x.font = `900 ${size}px "Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    if (mode === 'halo') {
      x.shadowColor = color; x.shadowBlur = size * 0.25; x.strokeStyle = color;
      x.globalAlpha = 0.35; x.lineWidth = size * 0.16; x.strokeText(text, W / 2, cy);
      x.globalAlpha = 1; x.lineWidth = size * 0.07; x.strokeText(text, W / 2, cy);
    } else {
      x.fillStyle = '#17141c'; x.fillText(text, W / 2, cy);
      x.strokeStyle = color; x.lineWidth = Math.max(1, size * 0.035); x.globalAlpha = 0.8; x.strokeText(text, W / 2, cy);
    }
  });
}
// a huge neon sign on the roof, seen from behind: its tubes face the city, we see them mirrored through the steel frame
// that carries them, with a catwalk and a ladder; it lights the frame and throws its glow past it toward us
export function makeSignBack({ text = 'ホテル夜光', color = '#ff3fb0', accent = '#5ff6ff', glowHex = 0xff3fb0 } = {}) {
  seed = 91;
  const g = new THREE.Group(), anim = [], W = 15, H = 5.6, y0 = 4.6, steel = lam({ color: 0x2a2630 }), dark = lam({ color: 0x15131a });
  // we look at the letters from behind (mirrored): dark sheet-metal backs, the tubes' light spilling around them;
  // a second line in the accent colour has a dying tube
  const line = (w, h, txt, col, y, x0, k) => {
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(w + 3, h + 3), new THREE.MeshBasicMaterial({ map: neonTex(w, h, txt, col, 'halo', 1.5),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.scale.x = -1; halo.position.set(x0, y, -0.4); halo.material.color.setScalar(k); g.add(halo);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: neonTex(w, h, txt, col, 'back'), alphaTest: 0.5 }));
    back.scale.x = -1; back.position.set(x0, y, -0.25); g.add(back);
    return halo;
  };
  const main = line(W - 1, H * 0.72, text, color, y0 + H * 0.58, 0, 1);
  const sub = line(W * 0.55, H * 0.2, '24H · ROOMS', accent, y0 + H * 0.13, -W * 0.18, 1);
  anim.push((dt, t) => {
    const dip = Math.random() > 0.993 ? 0.35 : 1;
    main.material.color.setScalar(dip * (0.96 + 0.04 * Math.sin(t * 50)));
    sub.material.color.setScalar(Math.sin(t * 0.9) > 0.75 && Math.random() > 0.5 ? 0.1 : 1);   // a dying tube
  });
  // steel frame in front of the tubes: posts, rails, cross bracing
  const fz = 0.15;
  for (let x = -W / 2; x <= W / 2 + 0.01; x += W / 6) strut(g, [x, 0, fz], [x, y0 + H, fz], 0.16, steel);
  for (const y of [y0, y0 + H * 0.36, y0 + H * 0.7, y0 + H]) strut(g, [-W / 2, y, fz], [W / 2, y, fz], 0.14, steel);
  for (let i = 0; i < 6; i++) {
    const x = -W / 2 + i * W / 6;
    strut(g, [x, y0, fz + 0.05], [x + W / 6, y0 + H * 0.7, fz + 0.05], 0.06, dark);
    strut(g, [x, 0.6, fz + 0.05], [x + W / 6, y0 - 0.2, fz + 0.05], 0.07, dark);
    strut(g, [x + W / 6, 0.6, fz + 0.05], [x, y0 - 0.2, fz + 0.05], 0.07, dark);
  }
  // backward legs and the catwalk with its railing and a ladder
  for (const x of [-W / 2, 0, W / 2]) strut(g, [x, 0, -2.2], [x, y0 + H * 0.7, fz], 0.14, steel);
  boxM(g, W + 0.6, 0.08, 1.3, lam({ color: 0x3a3640 }), 0, y0 - 0.05, fz + 0.65);
  for (let x = -W / 2; x <= W / 2 + 0.01; x += 1.5) strut(g, [x, y0, fz + 1.25], [x, y0 + 1.0, fz + 1.25], 0.05, steel);
  strut(g, [-W / 2, y0 + 1.0, fz + 1.25], [W / 2, y0 + 1.0, fz + 1.25], 0.05, steel);
  strut(g, [-W / 2, y0 + 0.5, fz + 1.25], [W / 2, y0 + 0.5, fz + 1.25], 0.035, steel);
  const lx = W / 2 - 1.2;
  for (const sx of [-0.25, 0.25]) strut(g, [lx + sx, 0, fz + 1.4], [lx + sx, y0, fz + 1.4], 0.05, steel);
  for (let y = 0.4; y < y0; y += 0.42) strut(g, [lx - 0.25, y, fz + 1.4], [lx + 0.25, y, fz + 1.4], 0.04, steel);
  // transformer boxes on the catwalk, a work lamp, cables hanging between the posts
  boxM(g, 1.0, 0.8, 0.6, lam({ color: 0x4a4650 }), -W / 2 + 1.4, y0 + 0.4, fz + 0.6);
  boxM(g, 0.7, 0.6, 0.5, lam({ color: 0x4a4650 }), -1.5, y0 + 0.3, fz + 0.6);
  const led = boxM(g, 0.08, 0.08, 0.02, glow(0x40ff80, 1.6), -W / 2 + 1.2, y0 + 0.55, fz + 0.92);
  anim.push((dt, t) => led.material.color.setRGB(0.3, Math.sin(t * 6) > 0 ? 1.8 : 0.2, 0.5));
  // its light: on the steel (from behind the frame) and a little on the roof in front
  const L = new THREE.PointLight(glowHex, 16, 14, 1.3); L.position.set(0, y0 + H * 0.55, -1.2); g.add(L);
  bake(g);
  return { g, lights: [L], update(dt, t) { for (const f of anim) f(dt, t); }, W, top: y0 + H };
}
// a lattice radio mast with dishes, panel antennas and blinking red lights
export function makeMast(h = 11) {
  seed = 57;
  const g = new THREE.Group(), anim = [], steel = lam({ color: 0x46424e }), r0 = 1.1, r1 = 0.35;
  const at = (k, a) => { const r = r0 + (r1 - r0) * k; return [Math.cos(a) * r, k * h, Math.sin(a) * r]; };
  const A = [0, 2.094, 4.189].map(a => a + 0.5);
  for (const a of A) strut(g, at(0, a), at(1, a), 0.12, steel);
  for (let i = 0; i < 9; i++) {
    const k0 = i / 9, k1 = (i + 1) / 9;
    A.forEach((a, j) => { const b = A[(j + 1) % 3]; strut(g, at(k0, a), at(k0, b), 0.06, steel); strut(g, at(k0, a), at(k1, b), 0.04, steel); });
  }
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.08, 10), lam({ color: 0x3a3640 })); plat.position.y = h * 0.72; g.add(plat);
  const panelM = lam({ color: 0xb8b4c0 });
  for (const a of A) { const p = boxM(g, 0.3, 1.2, 0.12, panelM, Math.cos(a) * 0.9, h * 0.8, Math.sin(a) * 0.9); p.rotation.y = -a; }
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 8, 0, Math.PI * 2, 0, 0.9), lam({ color: 0xd0ccd8, side: THREE.DoubleSide }));
  dish.position.set(0.9, h * 0.55, 0.3); dish.rotation.z = -1.3; g.add(dish);
  strut(g, [0.4, h * 0.55, 0.3], [0.9, h * 0.55, 0.3], 0.08, steel);
  strut(g, [0, h, 0], [0, h + 2.5, 0], 0.05, steel);
  const reds = [h + 2.5, h, h * 0.5].map(y => boxM(g, 0.18, 0.18, 0.18, glow(0xff2020, 2), 0, y + 0.1, 0));
  anim.push((dt, t) => reds.forEach((m, i) => m.material.color.setRGB(Math.sin(t * 2.6 - i * 0.6) > 0.3 ? 2.6 : 0.15, 0.05, 0.05)));
  boxM(g, 1.4, 1.2, 0.9, lam({ color: 0x4a4650 }), 1.6, 0.6, 0.6);           // equipment cabinet at the foot
  const led = boxM(g, 0.4, 0.06, 0.02, glow(0x40c0ff, 1.5), 1.6, 0.9, 1.06);
  anim.push((dt, t) => led.material.color.setRGB(0.2, Math.random() > 0.9 ? 0.4 : 1.2, 1.6));
  bake(g);
  return { g, lights: [], update(dt, t) { for (const f of anim) f(dt, t); }, reds };
}
