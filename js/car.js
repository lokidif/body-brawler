// Zoombrawl bonus car: a hover cab built from boxes on pixel textures (like the stalls), floating behind the fight
// line to be taken apart piece by piece. Canopy glass shatters, side panels and the nose come off, the light bars go
// dark, the thruster pods break away so it tilts and sinks, the hull dents until it drops burning to the ground.
// The rules (game.js) decide what gets hit; this draws it. Origin: the ground under the middle of the cab.
import * as THREE from 'three';
import { ctex, shade, lam, glow, boxM, strut, setSeed, rr, rand } from './stall3d.js?v=3';

const L = 8, D = 2.0, HOVER = 0.7;                   // length, depth, how high it floats
// paint: a pixel sheen with a dark lower band and hazard marks; dented: scratches, bare metal and crumples
function paintTex(w, h, hex, dent = 0) {
  return ctex(w, h, (x, W, Hh) => {
    x.fillStyle = shade(hex, 1); x.fillRect(0, 0, W, Hh);
    x.fillStyle = shade(hex, 1.3); x.fillRect(0, 1, W, 2);                    // the shoulder line catches the neon
    x.fillStyle = '#23202a'; x.fillRect(0, Hh - Math.max(2, Hh * 0.22), W, Math.max(2, Hh * 0.22));
    for (let i = 0; i < W * Hh / 28; i++) { x.fillStyle = shade(hex, rr(0.88, 1.14)); x.fillRect(rr(0, W) | 0, rr(0, Hh * 0.75) | 0, 1, 1); }
    for (let i = 0; i < dent * 6; i++) {
      x.fillStyle = i % 3 ? '#8a8f9a' : shade(hex, 0.45); const px = rr(1, W - 4) | 0, py = rr(1, Hh - 2) | 0;
      x.fillRect(px, py, rr(2, 5) | 0, 1); if (i % 2) x.fillRect(px + 1, py + 1, 1, rr(1, 3) | 0);
    }
    if (dent >= 2) { x.fillStyle = shade(hex, 0.3); for (let i = 0; i < 4; i++) x.fillRect(rr(0, W) | 0, rr(0, Hh) | 0, rr(3, 7) | 0, rr(2, 4) | 0); }
  });
}
function glassTex(w, h) {
  return ctex(w, h, (x, W, Hh) => {
    x.fillStyle = '#122a34'; x.fillRect(0, 0, W, Hh);
    x.fillStyle = '#2b6070'; x.fillRect(0, 0, W, 2);
    x.fillStyle = '#a8ecf4'; for (let i = 0; i < 3; i++) x.fillRect(2 + i * 4, 3 + i * 2, 2, Math.max(2, Hh - 6 - i * 4));   // reflections
    x.fillStyle = '#0a1a20'; x.fillRect(0, Hh - 2, W, 2);
  });
}
const crackTex = (w, h) => ctex(w, h, (x, W, Hh) => {
  x.fillStyle = '#9fb8c0'; x.fillRect(0, 0, W, Hh); x.strokeStyle = '#2a3a40'; x.lineWidth = 1;
  for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(W / 2, Hh / 2); x.lineTo(rr(0, W), rr(0, Hh)); x.stroke(); }
});
// the paint glows a little of its own, so the cab reads warm at night and not as mud
const metal = (hex, dent = 0, w = 2, h = 1) => lam({ map: paintTex(w, h, hex, dent), emissive: dent >= 2 && hex < 0x600000 ? 0x100804 : 0x2c1a06, emissiveIntensity: 0.9 });

// returns { g, parts: { id: mesh }, state(id, n, dir), update(dt, t), extras }
export function makeBonusCar(paint = 0xd98a2a, trim = 0x36e2cf) {
  setSeed(77);
  const g = new THREE.Group(), parts = {}, fires = [];
  const Y = HOVER;                                     // everything sits on the floating hull
  // hull: a long slab, a raised nose and a tail, the cabin on top; the near side carries the panels and glass
  const body = boxM(g, L, 1.0, D, metal(paint, 0, 8, 1), 0, Y + 0.55, 0); parts.body = body;
  const nose = boxM(g, 2.4, 0.7, D - 0.2, metal(paint, 0, 2, 1), 3.0, Y + 1.25, 0); nose.rotation.z = -0.12; parts.hood = nose;
  const tail = boxM(g, 1.6, 0.6, D - 0.2, metal(paint, 0, 2, 1), -3.4, Y + 1.25, 0); parts.trunk = tail;
  const cabin = boxM(g, 3.8, 0.95, D - 0.4, lam({ color: 0x1c1a22 }), -0.4, Y + 1.5, 0); parts.cabin = cabin;
  const roof = boxM(g, 3.4, 0.1, D - 0.4, metal(paint, 0, 3, 2), -0.5, Y + 2.0, 0); parts.roof = roof;
  const win = (id, w, h, x, y, z = D / 2 - 0.22) => { const m = boxM(g, w, h, 0.06, lam({ map: glassTex(w, h) }), x, y, z); parts[id] = m; return m; };
  win('glassF', 1.1, 0.75, 1.55, Y + 1.5).rotation.y = -0.5; win('glassS', 1.6, 0.75, -0.3, Y + 1.5); win('glassB', 0.9, 0.75, -1.95, Y + 1.5);
  const panel = (id, w, x) => { const m = boxM(g, w, 0.85, 0.08, metal(paint, 0, 2, 1), x, Y + 0.55, D / 2 + 0.02); parts[id] = m; return m; };
  panel('doorF', 2.2, 0.8); panel('doorB', 1.6, -1.6);
  const handle = boxM(g, 0.3, 0.05, 0.04, lam({ color: 0xe0e4ec }), 1.5, Y + 0.7, D / 2 + 0.08); parts.doorF.userData.extra = [handle];
  // light bars: a wide amber strip across the nose, a red one across the tail; the cab sign on the roof
  parts.lightF = boxM(g, 0.14, 0.4, 1.8, glow(0xffb040, 2.2), L / 2 - 0.08, Y + 0.95, 0);
  for (const z of [-0.55, 0.55]) boxM(g, 0.1, 0.55, 0.55, glow(0xfff0c0, 2.6), L / 2 + 0.02, Y + 0.95, z);   // the two big lamps
  parts.lightB = boxM(g, 0.14, 0.36, 1.8, glow(0xff2a2a, 1.9), -L / 2 + 0.05, Y + 1.0, 0);
  const sign = boxM(g, 0.9, 0.3, 0.5, lam({ map: ctex(0.9, 0.3, (x, W, Hh) => { x.fillStyle = '#ffd040'; x.fillRect(0, 0, W, Hh); x.fillStyle = '#201a10'; x.font = `bold ${Hh - 1}px "Noto Sans JP", sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText('空 CAB', W / 2, Hh / 2 + 1); }) }), -0.3, Y + 2.2, 0);
  const antenna = strut(g, [-3.6, Y + 1.55, 0.5], [-4.2, Y + 2.9, 0.5], 0.04, lam({ color: 0x9aa0aa }));
  // thruster pods under the hull with glowing rings, and the light they throw on the floor
  const trimM = glow(trim, 1.4);
  const pod = (id, x, z) => {
    const w = new THREE.Group(); w.position.set(x, Y - 0.1, z);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.3, 10), lam({ color: 0x2a2c34 })); c.rotation.z = Math.PI / 2; w.add(c);
    for (const dx of [-0.66, 0.66]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 10), trimM); r.rotation.z = Math.PI / 2; r.position.x = dx; w.add(r); }
    g.add(w); if (id) parts[id] = w; return w;
  };
  pod('podF', 2.3, D / 2 - 0.45); pod('podB', -2.3, D / 2 - 0.45); pod(null, 2.3, -D / 2 + 0.45); pod(null, -2.3, -D / 2 + 0.45);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(L - 1, D + 1.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(trim).multiplyScalar(0.5), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  under.rotation.x = -Math.PI / 2; under.position.y = 0.04; g.add(under);
  const stripe = boxM(g, L - 2.4, 0.05, 0.08, trimM, 0, Y + 0.12, D / 2 + 0.03), stripe2 = boxM(g, L - 2.4, 0.05, 0.08, trimM, 0, Y + 0.12, -D / 2 - 0.03);
  const paintOf = (m, dent) => { const w = m.geometry.parameters.width, h = m.geometry.parameters.height; m.material.map?.dispose(); m.material = metal(paint, dent, Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
  let rock = 0, rockV = 0, sag = 0, sagSide = 0, dead = false, hover = 1;
  const state = (id, n, dir = 1) => {                 // n: 1 dented, 2 heavily dented, 3 gone (the caller takes the mesh away)
    const m = parts[id]; if (!m) return;
    rockV += 1.6 * dir;
    if (id === 'body') {
      paintOf(m, Math.min(2, n));
      if (n >= 3) {                                    // the wreck: hover fails, it drops, burnt paint, the roof caved in, flames
        dead = true; m.material = metal(0x3a2418, 2, 8, 1);
        for (const k of ['hood', 'trunk', 'roof', 'cabin']) if (parts[k].parent) parts[k].material = metal(0x2c1c16, 2, 3, 2);
        parts.roof.rotation.z = 0.09; parts.roof.position.y -= 0.25; parts.cabin.scale.y = 0.7; parts.cabin.position.y -= 0.15;
        under.visible = false; sign.material = lam({ color: 0x3a3020 });
        for (let i = 0; i < 3; i++) {
          const f = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.8, 0.2), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
          f.position.set(-1.8 + i * 1.9, Y + 1.7, 0.3); f.geometry.translate(0, 0.65, 0); g.add(f); fires.push(f);
        }
      }
    }
    else if (id.startsWith('glass')) { if (n >= 1 && m.material.map !== m.userData.crack) { m.userData.crack = crackTex(m.geometry.parameters.width, m.geometry.parameters.height); m.material = lam({ map: m.userData.crack }); } }
    else if (id.startsWith('door') || id === 'hood' || id === 'trunk') { if (n < 3) paintOf(m, n); }
    else if (id.startsWith('light')) { m.material = lam({ color: 0x2a2224 }); }
    else if (id.startsWith('pod')) { sag = Math.min(1, sag + 0.5); sagSide += id === 'podF' ? 1 : -1; }
  };
  const update = (dt, t) => {
    rockV -= rock * 40 * dt; rockV *= Math.max(0, 1 - dt * 6); rock += rockV * dt;
    hover += ((dead ? 0 : 1 - sag * 0.6) - hover) * Math.min(1, dt * 2);          // a lost pod lets it sink, dead it sits on the floor
    g.position.y = -HOVER * (1 - hover) + (dead ? -0.1 : 0.06 * Math.sin(t * 1.7) * hover);
    g.rotation.z = rock * 0.03 - sag * 0.07 * sagSide + (dead ? 0 : 0.012 * Math.sin(t * 1.1)); g.rotation.x = rock * 0.012;
    if (!dead) {
      const k = 1 + 0.08 * Math.sin(t * 6); parts.lightF.material.color.setRGB(2.0 * k, 1.4 * k, 0.5 * k);
      under.material.opacity = (0.28 + 0.1 * Math.random()) * hover; under.scale.setScalar(0.9 + 0.1 * hover);
    }
    fires.forEach(f => { f.scale.set(0.6 + Math.random() * 0.7, 0.5 + Math.random() * 0.9, 1); f.rotation.z = (Math.random() - 0.5) * 0.3; f.material.color.setRGB(1.2 + Math.random() * 0.8, 0.5 + Math.random() * 0.5, 0.1); f.visible = Math.random() > 0.15; });
  };
  return { g, parts, state, update, extras: { stripe, stripe2, handle, sign, antenna } };
}
