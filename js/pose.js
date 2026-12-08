// Pose control: MediaPipe finds the body in the webcam image, this turns it into fight input.
// Held inputs (left, right, block, duck) follow the body every frame; punch, kick and jump fire once per motion.
const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp01 = v => Math.min(1, Math.max(0, v));

// iPhone and iPad: every browser there is Safari's engine, where MediaPipe's GPU path is unreliable
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function camError(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError')
    return IOS ? 'Kamera nicht erlaubt. Erlaub sie in den iPhone-Einstellungen (Einstellungen › Safari bzw. Firefox › Kamera) und lade die Seite neu.'
      : 'Kamera nicht erlaubt. Erlaub sie im Browser (Schloss-Symbol neben der Adresse) und lade die Seite neu.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Keine Kamera gefunden.';
  if (n === 'NotReadableError' || n === 'AbortError') return 'Die Kamera ist gerade belegt (andere App oder anderer Tab?).';
  return 'Kamera ging nicht: ' + (e && (e.message || e.name) || 'unbekannter Fehler');
}

// button and status may be one element or several (the menu has a copy of both); out: the input object to write into;
// hooks.isOver() and hooks.restart() handle "hands up = play again"
export function initPose({ button, status, meter, video, overlay, out, hooks }) {
  const og = overlay.getContext('2d'), btns = [].concat(button), stats = [].concat(status);
  const say = t => stats.forEach(s => (s.textContent = t));
  let landmarker = null, on = false, busy = false, lastTs = -1, lastVt = -1, cpu = false, fails = 0, prev = null;
  let punchS = 0, kickS = 0, sweepS = 0, blockS = 0, specialS = 0, templeT = 0, crossT = 0, baseHipY = null, baseLeg = 0, handsUpT = 0;
  let homeX = null, bodyX = null, lastT = 0, stillT = 0;
  const armed = { punch: true, kick: true, sweep: true, jump: true, special: true };
  let bumpT = 0;

  async function makeLandmarker() {
    const vision = await import(`${VISION}/vision_bundle.mjs`);
    const fs = await vision.FilesetResolver.forVisionTasks(`${VISION}/wasm`);
    const opts = delegate => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1 });
    if (!IOS) {
      try { return await vision.PoseLandmarker.createFromOptions(fs, opts('GPU')); }
      catch (e) { console.warn('GPU pose model failed, using the CPU', e); }
    }
    cpu = true;
    return vision.PoseLandmarker.createFromOptions(fs, opts('CPU'));
  }

  // the camera first: the permission prompt comes at once and a refusal is clear before 10 MB of model load
  async function start() {
    if (on || busy) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      say(!window.isSecureContext ? 'Die Kamera geht nur über https.'
        : IOS ? 'Dieser Browser gibt die Kamera nicht frei. Auf dem iPhone klappt es in Safari.' : 'Dieser Browser gibt die Kamera nicht frei.');
      return;
    }
    busy = true; say('Frage nach der Kamera…');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
    catch (e) { say(camError(e)); busy = false; return; }
    try {
      video.muted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '');
      video.srcObject = stream;
      if (video.readyState < 1) await new Promise(r => video.addEventListener('loadedmetadata', r, { once: true }));
      await video.play().catch(() => {});            // muted inline video may play without it; the frames still arrive
      overlay.width = video.videoWidth || 640; overlay.height = video.videoHeight || 480;
      say('Kamera an. Lade das Pose-Modell (einmalig ca. 10 MB)…');
      landmarker = await makeLandmarker();
    } catch (e) {
      stream.getTracks().forEach(t => t.stop()); busy = false;
      say('Das Pose-Modell ging nicht: ' + (e.message || e)); return;
    }
    on = true; busy = false; document.body.classList.add('cam'); out.on = true;
    btns.forEach(b => { b.textContent = 'KAMERA LÄUFT'; b.disabled = true; });
    say('Kamera läuft. Ganzer Körper ins Bild, 2–3 m Abstand.');
    loop();
  }
  btns.forEach(b => (b.onclick = start));

  function loop() {
    const ts = performance.now();
    // on the CPU (phones) only new camera frames are worth the work
    if (video.readyState >= 2 && ts !== lastTs && (!cpu || video.currentTime !== lastVt)) {
      lastTs = ts; lastVt = video.currentTime;
      try {
        const r = landmarker.detectForVideo(video, ts), lm = r.landmarks && r.landmarks[0];
        og.clearRect(0, 0, overlay.width, overlay.height);
        if (lm) { draw(lm); classify(lm); } else release();
        fails = 0;
      } catch (e) {
        release();
        if (++fails === 30) { console.error(e); say('Die Pose-Erkennung hakt: ' + (e.message || e)); }
      }
    }
    requestAnimationFrame(loop);
  }
  function release() { out.left = out.right = out.up = out.block = out.duck = false; out.label = ''; }
  function draw(lm) {
    og.strokeStyle = out.duck ? '#ffb13b' : '#36e2cf'; og.lineWidth = 4;
    for (const [a, b] of BONES) { og.beginPath(); og.moveTo(lm[a].x * overlay.width, lm[a].y * overlay.height); og.lineTo(lm[b].x * overlay.width, lm[b].y * overlay.height); og.stroke(); }
    og.fillStyle = '#ff3d5a';
    lm.forEach((p, i) => { if (i >= 11 && i <= 28) og.fillRect(p.x * overlay.width - 4, p.y * overlay.height - 4, 8, 8); });
  }
  function classify(lm) {
    const sw = dist(lm[11], lm[12]) || 0.1, midX = (lm[11].x + lm[12].x) / 2, hipY = (lm[23].y + lm[24].y) / 2;
    // punch: a wrist far from its shoulder and moving fast
    let ext = 0, spd = 0;
    for (const [s, w] of [[11, 15], [12, 16]]) { ext = Math.max(ext, dist(lm[s], lm[w]) / sw); if (prev) spd = Math.max(spd, dist(lm[w], prev[w]) / sw); }
    punchS = punchS * 0.5 + clamp01((ext - 1.2) / 0.5) * Math.min(1, spd / 0.25) * 0.5;
    // kick: a knee or foot up near hip height
    const raise = Math.max(...[[25, 27], [26, 28]].map(([k, a]) => (hipY + sw * 1.6 - Math.min(lm[k].y, lm[a].y)) / sw));
    kickS = kickS * 0.5 + clamp01((raise - 0.9) / 0.5) * 0.5;
    // block: both hands in front of the face
    const nb = Math.max(dist(lm[15], lm[0]), dist(lm[16], lm[0])) / sw;
    blockS = blockS * 0.6 + clamp01((1.1 - nb) / 0.6) * 0.4;
    // duck: the hips drop toward the standing foot; the lower foot is used so a raised kick leg does not count
    const feetSeen = Math.min(lm[27].visibility ?? 1, lm[28].visibility ?? 1) > 0.4;
    const leg = (Math.max(lm[27].y, lm[28].y) - hipY) / sw;
    if (feetSeen && kickS < 0.3) baseLeg = Math.max(baseLeg * 0.997, leg);
    const duck = feetSeen && baseLeg > 0 && leg < baseLeg * 0.72;
    // sweep (kick while ducking): squatting lifts the knees to hip height anyway, so here a kick is one foot stretched far out to the side
    const hipX = (lm[23].x + lm[24].x) / 2, reachOut = Math.max(Math.abs(lm[27].x - hipX), Math.abs(lm[28].x - hipX)) / sw;
    sweepS = sweepS * 0.5 + (duck ? clamp01((reachOut - 1.3) / 0.5) : 0) * 0.5;
    // jump: the hips rise clearly above where they usually are
    if (baseHipY === null) baseHipY = hipY;
    if (!duck) baseHipY = baseHipY * 0.97 + hipY * 0.03;
    const rise = (baseHipY - hipY) / sw;

    // a fist held out: one arm stretched forward at chest height and kept still for a moment (the ritual before the fight)
    const held = [[11, 15], [12, 16]].some(([s, w]) => dist(lm[s], lm[w]) / sw > 1.15 && Math.abs(lm[w].y - lm[s].y) / sw < 0.6) && spd < 0.1;
    bumpT = held ? bumpT + 1 : 0;
    if (bumpT === 10) out.bump = true;
    // special: both arms shoved forward at chest height together (next to the opponent the game turns it into a grab and throw)
    const both = [[11, 15], [12, 16]].every(([s, w]) => dist(lm[s], lm[w]) / sw > 1.25 && Math.abs(lm[w].y - lm[s].y) / sw < 0.7);
    specialS = specialS * 0.6 + (both && spd > 0.12 ? 0.4 : 0);
    // hack: one hand at the temple, held; then the other hand points left, up or right
    const nearEar = (w, e) => dist(lm[w], lm[e]) / sw < 0.55;
    const temple = (nearEar(15, 7) && !nearEar(16, 8)) || (nearEar(16, 8) && !nearEar(15, 7));
    templeT = temple ? templeT + 1 : 0;
    const head = lm[0].y - sw * 0.4;
    out.up = temple && (lm[15].y < head || lm[16].y < head);
    // ultimate: both forearms crossed above the head
    const crossed = lm[15].y < head && lm[16].y < head && Math.sign(lm[15].x - lm[16].x) !== Math.sign(lm[11].x - lm[12].x);
    crossT = crossed ? crossT + 1 : 0;

    // stepping sideways: the fighter walks while the player moves away from where they last stood still, and stops
    // as soon as they stand still again, wherever that is in the room (no need to walk back to a middle spot).
    // Measured in shoulder widths (same feel near or far from the camera), mostly from the hips, which a punch
    // or a lean of the upper body barely moves, with a wide gap between starting and stopping.
    const now = performance.now() / 1000, dt = Math.min(0.2, now - lastT || 0.033); lastT = now;
    const hipsSeen = Math.min(lm[23].visibility ?? 1, lm[24].visibility ?? 1) > 0.5;
    const x = hipsSeen ? hipX * 0.7 + midX * 0.3 : midX;
    if (bodyX === null) bodyX = homeX = x;
    const speed = Math.abs(x - bodyX) / sw / dt;      // shoulder widths per second, from the smoothed body position
    bodyX += (x - bodyX) * 0.5;
    stillT = speed < 0.7 ? stillT + dt : 0;
    if (stillT > 0.22) homeX = bodyX;                  // stood still for a moment: this is the new resting spot
    const lean = (homeX - bodyX) / sw, on = 0.6, off = 0.3;   // the image is mirrored for the player
    out.left = out.left ? lean < -off : lean < -on; out.right = out.right ? lean > off : lean > on;
    if (temple) for (const w of [15, 16]) {        // pointing sideways with the free hand also picks a hack
      const s = w === 15 ? 11 : 12, dx = (lm[w].x - lm[s].x) / sw;
      if (dx < -1.2) out.right = true; if (dx > 1.2) out.left = true;
    }
    out.block = blockS > 0.5 && !temple; out.duck = duck && !out.block;
    if (templeT === 12) out.hack = true;
    if (crossT === 10 && !hooks.isOver()) out.ult = true;
    if (!out.block && !temple && !crossed) {           // while ducking a punch hits low and a kick sweeps (the game decides)
      if (!duck && specialS > 0.5 && armed.special) { out.special = true; armed.special = false; armed.punch = false; }
      else if (duck ? sweepS > 0.6 && armed.sweep : kickS > 0.6 && armed.kick) { out.kick = true; armed.kick = armed.sweep = false; }
      else if (punchS > 0.45 && armed.punch) { out.punch = true; armed.punch = false; }
    }
    if (specialS < 0.2) armed.special = true;
    if (kickS < 0.3) armed.kick = true;                // separate from the sweep: standing up out of a squat must not kick
    if (sweepS < 0.3) armed.sweep = true;
    if (punchS < 0.25) armed.punch = true;
    if (rise > 0.35 && armed.jump && !duck) { out.jump = true; armed.jump = false; }
    if (rise < 0.15) armed.jump = true;

    // after the match: both hands held up over the head for about a second and a half picks "again" (a quick cheer does not)
    if (hooks.isOver() && lm[15].y < lm[0].y && lm[16].y < lm[0].y) { if (++handsUpT > 45) { hooks.restart(); handsUpT = 0; } }
    else handsUpT = 0;
    hooks.hold?.(handsUpT / 45);
    prev = lm.map(q => ({ x: q.x, y: q.y }));
    const st = out.label = templeT > 0 ? 'HACK' : crossT > 0 ? 'ULTIMATE' : out.block ? 'BLOCK' : out.duck ? (sweepS > 0.6 ? 'FEGER' : punchS > 0.45 ? 'TIEFSCHLAG' : 'DUCKEN') : specialS > 0.5 ? 'SPECIAL' : kickS > 0.6 ? 'TRITT' : punchS > 0.45 ? 'SCHLAG' : out.left || out.right ? 'LAUFEN' : 'BEREIT';
    meter.innerHTML = `SCHLAG <b>${punchS * 100 | 0}%</b> · TRITT <b>${kickS * 100 | 0}%</b> · BLOCK <b>${blockS * 100 | 0}%</b><br>${st}`;
  }
}
