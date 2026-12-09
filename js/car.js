// Zoombrawl bonus cab: a bulky hover taxi built from boxes on chunky pixel textures, parked at a three-quarter angle
// behind the fight line so its big lit front looks at you. It gets taken apart piece by piece: canopy glass shatters,
// side panels, nose and tail come off, the light bars go dark, the thruster pods break away so it tilts and sinks,
// the hull dents until it drops burning to the ground. You can jump onto its hull and roof.
// The rules (game.js) decide what gets hit and where you can stand; this draws it. Origin: the ground under the middle.
import * as THREE from 'three';
import { shade, lam, glow, boxM, strut, setSeed, rr, rand } from './stall3d.js?v=3';

export const CAB = { L: 8, D: 2.4, HOVER: 0.55, ROT: -0.6, SCALE: 1.1, HULL: 1.35, ROOF: 2.35, ROOF_X: 1.7 };   // measures the rules use
const { L, D, HOVER } = CAB, PPU = 9;                // 9 texels per unit: chunkier pixels than the stalls
function ctexP(w, h, draw) {
  const c = document.createElement('canvas'); c.width = Math.max(4, Math.round(w * PPU)); c.height = Math.max(4, Math.round(h * PPU));
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false; draw(x, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// paint in flat bands: a lit top edge, the body, a dark skirt, a few highlight pixels; dented: scratches, bare metal, crumples
function paintTex(w, h, hex, dent = 0) {
  return ctexP(w, h, (x, W, Hh) => {
    x.fillStyle = shade(hex, 1); x.fillRect(0, 0, W, Hh);
    x.fillStyle = shade(hex, 1.35); x.fillRect(0, 0, W, Math.max(1, Hh * 0.14 | 0));
    x.fillStyle = shade(hex, 0.8); x.fillRect(0, Hh * 0.6 | 0, W, Hh * 0.2 | 0);
    x.fillStyle = '#23202a'; x.fillRect(0, Hh - Math.max(1, Hh * 0.2 | 0), W, Math.max(1, Hh * 0.2 | 0));
    for (let i = 0; i < W * Hh / 40; i++) { x.fillStyle = shade(hex, rr(0.9, 1.2)); x.fillRect(rr(0, W) | 0, rr(0, Hh * 0.6) | 0, 1, 1); }
    for (let i = 0; i < dent * 5; i++) {
      x.fillStyle = i % 3 ? '#8a8f9a' : shade(hex, 0.45); const px = rr(1, W - 3) | 0, py = rr(1, Hh - 2) | 0;
      x.fillRect(px, py, rr(2, 4) | 0, 1); if (i % 2) x.fillRect(px + 1, py + 1, 1, rr(1, 3) | 0);
    }
    if (dent >= 2) { x.fillStyle = shade(hex, 0.3); for (let i = 0; i < 4; i++) x.fillRect(rr(0, W) | 0, rr(0, Hh) | 0, rr(2, 5) | 0, rr(2, 3) | 0); }
  });
}
function glassTex(w, h) {
  return ctexP(w, h, (x, W, Hh) => {
    x.fillStyle = '#10262e'; x.fillRect(0, 0, W, Hh);
    x.fillStyle = '#2b6070'; x.fillRect(0, 0, W, 1);
    x.fillStyle = '#a8ecf4'; for (let i = 0; i < 2; i++) x.fillRect(1 + i * 3, 2 + i, 1, Math.max(1, Hh - 4 - i * 3));   // reflections
    x.fillStyle = '#0a1a20'; x.fillRect(0, Hh - 1, W, 1);
  });
}
const crackTex = (w, h) => ctexP(w, h, (x, W, Hh) => {
  x.fillStyle = '#9fb8c0'; x.fillRect(0, 0, W, Hh); x.strokeStyle = '#2a3a40'; x.lineWidth = 1;
  for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(W / 2, Hh / 2); x.lineTo(rr(0, W), rr(0, Hh)); x.stroke(); }
});
// the paint glows a little of its own, so the cab reads warm at night and not as mud
const metal = (hex, dent = 0, w = 2, h = 1) => lam({ map: paintTex(w, h, hex, dent), emissive: dent >= 2 && hex < 0x600000 ? 0x100804 : 0x2c1a06, emissiveIntensity: 0.9 });

// returns { g, parts: { id: mesh }, state(id, n, dir), update(dt, t), extras }
export function makeBonusCar(paint = 0xe0962a, trim = 0x36e2cf) {
  setSeed(77);
  const g = new THREE.Group(), parts = {}, fires = [], Y = HOVER;
  // hull: a long slab, a tall blunt nose, a tail, the cabin on top; the near side carries the panels and glass
  const body = boxM(g, L, 1.35, D, metal(paint, 0, 8, 1), 0, Y + 0.68, 0); parts.body = body;
  const nose = new THREE.Group(); nose.position.set(2.95, Y + 1.35, 0); g.add(nose); parts.hood = nose;
  const noseLo = boxM(nose, 2.6, 0.7, D - 0.1, metal(paint, 0, 3, 1), 0, 0.3, 0), noseHi = boxM(nose, 2.0, 0.5, D - 0.5, metal(paint, 0, 2, 1), -0.2, 0.85, 0);
  const tail = boxM(g, 1.8, 0.7, D - 0.2, metal(paint, 0, 2, 1), -3.3, Y + 1.7, 0); parts.trunk = tail;
  const cabin = boxM(g, 3.6, 1.0, D - 0.4, lam({ color: 0x1c1a22 }), -0.6, Y + 1.85, 0); parts.cabin = cabin;
  const roof = boxM(g, 3.4, 0.12, D - 0.3, metal(paint, 0, 3, 2), -0.6, Y + 2.35, 0); parts.roof = roof;
  const win = (id, w, h, x, y, z, ry = 0) => { const m = boxM(g, w, h, 0.06, lam({ map: glassTex(w, h) }), x, y, z); m.rotation.y = ry; parts[id] = m; return m; };
  win('glassF', 1.8, 0.85, 1.3, Y + 1.9, 0, Math.PI / 2 - 0.35);            // the big canopy across the front, leaning back
  win('glassS', 1.5, 0.75, -0.5, Y + 1.9, D / 2 - 0.22); win('glassB', 0.8, 0.7, -2.0, Y + 1.9, D / 2 - 0.22);
  const panel = (id, w, x) => { const m = boxM(g, w, 1.0, 0.08, metal(paint, 0, 2, 1), x, Y + 0.7, D / 2 + 0.02); parts[id] = m; return m; };
  panel('doorF', 2.2, 0.6); panel('doorB', 1.7, -1.7);
  const handle = boxM(g, 0.3, 0.06, 0.04, lam({ color: 0xe0e4ec }), 1.3, Y + 0.85, D / 2 + 0.08); parts.doorF.userData.extra = [handle];
  // the front: two big round lamps in an amber bar, a lit grille, a bumper; the tail: a red bar
  const lf = new THREE.Group(); lf.position.set(L / 2 - 0.02, Y + 1.1, 0); g.add(lf); parts.lightF = lf;
  boxM(lf, 0.14, 0.45, 2.0, glow(0xffb040, 2.0), 0, 0, 0);
  for (const z of [-0.6, 0.6]) { const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 10), glow(0xfff4d0, 2.8)); lamp.rotation.z = Math.PI / 2; lamp.position.set(0.1, 0, z); lf.add(lamp); }
  for (let i = 0; i < 5; i++) boxM(lf, 0.08, 0.08, 0.08, glow(0xff8a20, 2), 0.1, -0.5, -0.8 + i * 0.4);   // the grille lights
  boxM(g, 0.3, 0.3, D + 0.2, lam({ color: 0x2a2630 }), L / 2 - 0.1, Y + 0.25, 0);                              // bumper
  parts.lightB = boxM(g, 0.14, 0.36, 2.0, glow(0xff2a2a, 1.9), -L / 2 + 0.05, Y + 1.15, 0);
  const sign = boxM(g, 1.0, 0.34, 0.5, lam({ map: ctexP(1.0, 0.34, (x, W, Hh) => { x.fillStyle = '#ffd040'; x.fillRect(0, 0, W, Hh); x.fillStyle = '#201a10'; x.fillRect(1, 1, 2, 1); x.fillRect(W - 3, 1, 2, 1); x.fillStyle = '#201a10'; x.fillRect(2, Hh - 2, W - 4, 1); }), emissive: 0x6a5010, emissiveIntensity: 1 }), -0.6, Y + 2.6, 0);
  const antenna = strut(g, [-3.6, Y + 2.0, 0.5], [-4.3, Y + 3.3, 0.5], 0.05, lam({ color: 0x9aa0aa }));
  const beacon = boxM(g, 0.12, 0.12, 0.12, glow(0xff4040, 2), -4.3, Y + 3.35, 0.5);
  // thruster pods under the hull with glowing rings, and the light they throw on the floor
  const trimM = glow(trim, 1.4);
  const pod = (id, x, z) => {
    const w = new THREE.Group(); w.position.set(x, Y - 0.05, z);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.4, 8), lam({ color: 0x2a2c34 })); c.rotation.z = Math.PI / 2; w.add(c);
    for (const dx of [-0.72, 0.72]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.08, 8), trimM); r.rotation.z = Math.PI / 2; r.position.x = dx; w.add(r); }
    g.add(w); if (id) parts[id] = w; return w;
  };
  pod('podF', 2.3, D / 2 - 0.5); pod('podB', -2.3, D / 2 - 0.5); pod(null, 2.3, -D / 2 + 0.5); pod(null, -2.3, -D / 2 + 0.5);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(L - 1, D + 1.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(trim).multiplyScalar(0.5), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  under.rotation.x = -Math.PI / 2; under.position.y = 0.04; g.add(under);
  const stripe = boxM(g, L - 2.4, 0.06, 0.08, trimM, 0, Y + 0.1, D / 2 + 0.03), stripe2 = boxM(g, L - 2.4, 0.06, 0.08, trimM, 0, Y + 0.1, -D / 2 - 0.03);
  g.rotation.y = CAB.ROT; g.scale.setScalar(CAB.SCALE);
  const paintOf = (m, dent) => { const w = m.geometry.parameters.width, h = m.geometry.parameters.height; m.material.map?.dispose(); m.material = metal(paint, dent, Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
  let rock = 0, rockV = 0, sag = 0, sagSide = 0, dead = false, hover = 1;
  const state = (id, n, dir = 1) => {                 // n: 1 dented, 2 heavily dented, 3 gone (the caller takes the mesh away)
    const m = parts[id]; if (!m) return;
    rockV += 1.6 * dir;
    if (id === 'body') {
      paintOf(m, Math.min(2, n));
      if (n >= 3) {                                    // the wreck: hover fails, it drops, burnt paint, the roof caved in, flames
        dead = true; m.material = metal(0x3a2418, 2, 8, 1);
        for (const k of ['trunk', 'roof', 'cabin']) if (parts[k].parent) parts[k].material = metal(0x2c1c16, 2, 3, 2);
        if (nose.parent) { noseLo.material = noseHi.material = metal(0x2c1c16, 2, 3, 1); }
        parts.roof.rotation.z = 0.09; parts.roof.position.y -= 0.25; parts.cabin.scale.y = 0.7; parts.cabin.position.y -= 0.15;
        under.visible = false; sign.material = lam({ color: 0x3a3020 }); beacon.material = lam({ color: 0x402020 });
        for (let i = 0; i < 3; i++) {
          const f = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.8, 0.2), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
          f.position.set(-1.8 + i * 1.9, Y + 1.9, 0.6); f.rotation.y = -CAB.ROT; f.geometry.translate(0, 0.65, 0); g.add(f); fires.push(f);
        }
      }
    }
    else if (id.startsWith('glass')) { if (n >= 1 && m.material.map !== m.userData.crack) { m.userData.crack = crackTex(m.geometry.parameters.width, m.geometry.parameters.height); m.material = lam({ map: m.userData.crack }); } }
    else if (id === 'hood') { if (n < 3) { noseLo.material = metal(paint, n, 3, 1); noseHi.material = metal(paint, n, 2, 1); } }
    else if (id.startsWith('door') || id === 'trunk') { if (n < 3) paintOf(m, n); }
    else if (id === 'lightF') { m.children.forEach(c => (c.material = lam({ color: 0x2a2224 }))); }
    else if (id === 'lightB') { m.material = lam({ color: 0x2a2224 }); }
    else if (id.startsWith('pod')) { sag = Math.min(1, sag + 0.5); sagSide += id === 'podF' ? 1 : -1; }
  };
  const update = (dt, t) => {
    rockV -= rock * 40 * dt; rockV *= Math.max(0, 1 - dt * 6); rock += rockV * dt;
    hover += ((dead ? 0 : 1 - sag * 0.6) - hover) * Math.min(1, dt * 2);          // a lost pod lets it sink, dead it sits on the floor
    g.position.y = (-HOVER * (1 - hover) + (dead ? -0.1 : 0.06 * Math.sin(t * 1.7) * hover)) * CAB.SCALE;
    g.rotation.z = rock * 0.03 - sag * 0.07 * sagSide + (dead ? 0 : 0.012 * Math.sin(t * 1.1)); g.rotation.x = rock * 0.012;
    if (!dead) { under.material.opacity = (0.28 + 0.1 * Math.random()) * hover; under.scale.setScalar(0.9 + 0.1 * hover); beacon.material.color.setRGB(Math.sin(t * 4) > 0.5 ? 2.4 : 0.3, 0.1, 0.1); }
    fires.forEach(f => { f.scale.set(0.6 + Math.random() * 0.7, 0.5 + Math.random() * 0.9, 1); f.material.color.setRGB(1.2 + Math.random() * 0.8, 0.5 + Math.random() * 0.5, 0.1); f.visible = Math.random() > 0.15; });
  };
  // how high the hull top and the roof sit right now (world units): the rules let the player stand there
  const heights = () => { const base = (-HOVER * (1 - hover) + (dead ? -0.1 : 0)) * CAB.SCALE; return { hull: base + (Y + CAB.HULL) * CAB.SCALE, roof: base + (Y + CAB.ROOF) * CAB.SCALE }; };
  return { g, parts, state, update, heights, extras: { stripe, stripe2, handle, sign, antenna, beacon } };
}
