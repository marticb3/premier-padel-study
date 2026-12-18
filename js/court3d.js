// Pista de pàdel 3D procedural (Three.js): pista blava 20×10 m, vidres, xarxa, LED, grades amb públic i focus.
import * as THREE from "three";

let renderer, scene, camera, clock, raf = null;
let mode = "hub", tween = null, players = [], ball, ballAnim = null, crowd, flashes, lookTarget = new THREE.Vector3();
const COURT_BLUE = 0x1d6fe0;
let running = true;

function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function courtTexture() {
  // 20 m (llarg, eix z) × 10 m (ample, eix x) → 2000×1000 px (1 px = 1 cm) girat: x=ample
  return canvasTex(1024, 2048, (g, W, H) => {
    const sx = W / 10, sz = H / 20;
    g.fillStyle = "#1f6fe0"; g.fillRect(0, 0, W, H);
    // textura de gespa artificial
    const img = g.getImageData(0, 0, W, H), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 22; d[i] += n * 0.4; d[i + 1] += n * 0.6; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
    // vinyeta suau
    const rg = g.createRadialGradient(W / 2, H / 2, H * 0.1, W / 2, H / 2, H * 0.7); rg.addColorStop(0, "rgba(255,255,255,0.05)"); rg.addColorStop(1, "rgba(0,0,40,0.18)");
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    g.strokeStyle = "#f4f8ff"; g.lineWidth = 0.05 * sx; g.lineCap = "butt";
    const line = (x1, z1, x2, z2) => { g.beginPath(); g.moveTo(x1 * sx, z1 * sz); g.lineTo(x2 * sx, z2 * sz); g.stroke(); };
    // línies de servei a 6,95 m de la xarxa (3,05 m del fons)
    line(0, 3.05, 10, 3.05); line(0, 16.95, 10, 16.95);
    // línia central de servei (s'allarga 20 cm més enllà de la de servei)
    line(5, 2.85, 5, 17.15);
  });
}

function meshTex() {
  const t = canvasTex(256, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H); g.strokeStyle = "rgba(20,24,32,0.95)"; g.lineWidth = 3;
    for (let i = -W; i < W * 2; i += 22) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke(); g.beginPath(); g.moveTo(i, H); g.lineTo(i + H, 0); g.stroke(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function netTex() {
  const t = canvasTex(512, 64, (g, W, H) => {
    g.clearRect(0, 0, W, H); g.strokeStyle = "rgba(230,235,245,0.85)"; g.lineWidth = 1.4;
    for (let x = 0; x < W; x += 6) { g.beginPath(); g.moveTo(x, 6); g.lineTo(x, H); g.stroke(); }
    for (let y = 6; y < H; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.fillStyle = "#f2f5fb"; g.fillRect(0, 0, W, 7);
  });
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(4, 1); return t;
}
function ledTex(text, hue, reps = 2) {
  return canvasTex(2048, 128, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, hue[0]); gr.addColorStop(0.5, hue[1]); gr.addColorStop(1, hue[0]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.textBaseline = "middle"; g.fillStyle = "rgba(255,255,255,0.95)"; g.textAlign = "center";
    const seg = W / reps; let size = 80;
    g.font = `bold ${size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
    while (g.measureText(text).width > seg * 0.9 && size > 20) { size -= 2; g.font = `bold ${size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`; }
    for (let i = 0; i < reps; i++) g.fillText(text, seg * i + seg / 2, H / 2 + 3);
  });
}

export function initCourt(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x02040b);
  scene.fog = new THREE.Fog(0x02040b, 40, 95);
  camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 300);
  clock = new THREE.Clock();

  // llums
  scene.add(new THREE.HemisphereLight(0x5070c0, 0x05070d, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, 0.55); key.position.set(4, 20, 8); scene.add(key);
  for (const [x, z] of [[-6, -9], [6, -9], [-6, 9], [6, 9], [0, 0]]) {
    const s = new THREE.SpotLight(0xeaf2ff, 55, 60, Math.PI / 5.5, 0.6, 1.4); s.position.set(x * 0.7, 18, z * 0.8); s.target.position.set(x * 0.3, 0, z * 0.5); scene.add(s, s.target);
  }

  // terra de l'arena
  const arena = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ color: 0x070a12, roughness: 0.9 }));
  arena.rotation.x = -Math.PI / 2; arena.position.y = -0.01; scene.add(arena);
  // zona exterior de la pista (fosca)
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(16, 28), new THREE.MeshStandardMaterial({ color: 0x0b1530, roughness: 0.85 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = 0; scene.add(apron);
  // pista blava
  const courtMat = new THREE.MeshStandardMaterial({ map: courtTexture(), roughness: 0.78, emissive: new THREE.Color(COURT_BLUE), emissiveIntensity: 0.16 });
  const court = new THREE.Mesh(new THREE.PlaneGeometry(10, 20), courtMat);
  court.rotation.x = -Math.PI / 2; court.position.y = 0.01; scene.add(court);
  // halo blau al voltant (fa ressaltar la pista sobre el fons fosc)
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(13, 23), new THREE.MeshBasicMaterial({ map: canvasTex(256, 512, (g, W, H) => {
    const gr = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, H / 2); gr.addColorStop(0, "rgba(40,120,255,0.55)"); gr.addColorStop(0.55, "rgba(30,100,255,0.22)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.rotation.x = -Math.PI / 2; halo.position.y = 0.005; scene.add(halo);

  // vidres i estructura
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xbcd6ff, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
  const frame = new THREE.MeshStandardMaterial({ color: 0x0d0f14, roughness: 0.5, metalness: 0.6 });
  const mesh = new THREE.MeshStandardMaterial({ map: meshTex(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, color: 0x222831 });
  const addPanel = (w, h, x, y, z, ry, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
  const post = (x, z, h) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.08), frame); m.position.set(x, h / 2, z); scene.add(m); };
  for (const zs of [-1, 1]) {
    const z = zs * 10;
    addPanel(10, 3, 0, 1.5, z, 0, glass);
    const mm = addPanel(10, 1, 0, 3.5, z, 0, mesh); mm.material.map.repeat.set(10, 1);
    for (let x = -5; x <= 5; x += 2) post(x, z, 4);
    for (const xs of [-1, 1]) {
      const x = xs * 5;
      addPanel(2, 3, x, 1.5, zs * 9, Math.PI / 2, glass);
      addPanel(2, 2, x, 1, zs * 7, Math.PI / 2, glass);
      const ms = addPanel(6, 3, x, 1.5, zs * 3, Math.PI / 2, mesh); ms.material = mesh.clone(); ms.material.map = meshTex(); ms.material.map.repeat.set(6, 3);
      post(x, zs * 8, 3); post(x, zs * 6, 3); post(x, zs * 4, 3); post(x, zs * 2, 3);
    }
  }
  // xarxa
  const net = new THREE.Mesh(new THREE.PlaneGeometry(10, 0.9), new THREE.MeshBasicMaterial({ map: netTex(), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  net.position.set(0, 0.46, 0); scene.add(net);
  for (const xs of [-1, 1]) post(xs * 5.05, 0, 1.0);

  // LEDs perimetrals (marca pròpia, sense logos oficials)
  const ledA = new THREE.MeshBasicMaterial({ map: ledTex("✦ STAR POINT TOUR", ["#7a0f2e", "#c21d4a"], 2) });
  const ledB = new THREE.MeshBasicMaterial({ map: ledTex("TEORIA DE L'ENTRENAMENT III", ["#0a3c9c", "#1f78ff"], 2) });
  const ledBox = (w, x, z, ry, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.12), [frame, frame, frame, frame, mat, mat]); m.position.set(x, 0.45, z); m.rotation.y = ry; scene.add(m); };
  ledBox(16, 0, -14.2, 0, ledA); ledBox(16, 0, 14.2, Math.PI, ledA);
  ledBox(26, -8.4, 0, Math.PI / 2, ledB); ledBox(26, 8.4, 0, -Math.PI / 2, ledB);

  // grades amb públic (instanciat)
  const n = 7800; const geo = new THREE.BoxGeometry(0.42, 0.62, 0.36);
  const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
  crowd = new THREE.InstancedMesh(geo, mat, n);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  let k = 0;
  const palette = [0x1a2236, 0x222b40, 0x2b2f3d, 0x3a2a2a, 0x1d2a44, 0x41464f, 0x2a3b5f, 0x5a2633, 0x1e3a2c];
  const placeStand = (cx, cz, w, rows, ry, startR) => {
    for (let r = 0; r < rows; r++) for (let i = 0; i < w / 0.55 && k < n; i++) {
      const lx = -w / 2 + i * 0.55 + (r % 2) * 0.2, d = startR + r * 0.85;
      const x = cx + Math.cos(ry) * lx + Math.sin(ry) * d, z = cz - Math.sin(ry) * lx + Math.cos(ry) * d;
      if (Math.random() < 0.06) continue;
      dummy.position.set(x, 0.6 + r * 0.55, z); dummy.rotation.y = ry; dummy.scale.setScalar(0.9 + Math.random() * 0.25); dummy.updateMatrix();
      crowd.setMatrixAt(k, dummy.matrix); col.setHex(pick(palette)).multiplyScalar(0.55 + Math.random() * 0.9); crowd.setColorAt(k, col); k++;
    }
  };
  placeStand(0, 16, 30, 16, 0, 0); placeStand(0, -16, 30, 16, Math.PI, 0);
  placeStand(11, 0, 34, 14, Math.PI / 2, 0); placeStand(-11, 0, 34, 14, -Math.PI / 2, 0);
  crowd.count = k; scene.add(crowd);
  // flaixos de mòbils al públic
  const fg = new THREE.BufferGeometry(); const fp = new Float32Array(240 * 3);
  for (let i = 0; i < 240; i++) { const a = Math.random() * Math.PI * 2, r = 14 + Math.random() * 12; fp[i * 3] = Math.cos(a) * r * 0.75; fp[i * 3 + 1] = 1 + Math.random() * 8; fp[i * 3 + 2] = Math.sin(a) * r; }
  fg.setAttribute("position", new THREE.BufferAttribute(fp, 3));
  flashes = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.6, depthWrite: false }));
  scene.add(flashes);
  // focus del sostre
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x9fc4ff });
  for (let i = 0; i < 22; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.35, 16), lampMat); m.position.set(-21 + i * 2, 21, -18 + (i % 2) * 2); m.lookAt(0, 0, 0); scene.add(m); }

  // jugadors i pilota
  for (let i = 0; i < 4; i++) players.push(makePlayer(i));
  ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshStandardMaterial({ color: 0xe8ff3a, emissive: 0x9fbf00, emissiveIntensity: 0.5 }));
  ball.position.set(0, -5, 0); scene.add(ball);

  setMode("hub", true);
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", () => { running = !document.hidden; if (running) loop(); });
  loop();
}
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

function makePlayer(i) {
  const g = new THREE.Group();
  const team = i < 2 ? 0 : 1; // 0 = usuari (a prop), 1 = rival
  const shirt = new THREE.MeshStandardMaterial({ color: team === 0 ? 0xffffff : 0x111827, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 6, 12), shirt); body.position.y = 0.95; g.add(body);
  const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 8), new THREE.MeshStandardMaterial({ color: 0x0b0f1a })); legs.position.y = 0.4; g.add(legs);
  const headMat = new THREE.SpriteMaterial({ color: 0xffffff, transparent: true });
  const head = new THREE.Sprite(headMat); head.scale.set(0.62, 0.62, 1); head.position.y = 1.82; g.add(head);
  const racket = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 20), new THREE.MeshStandardMaterial({ color: team === 0 ? 0x1f78ff : 0xd4a64a, metalness: 0.3 }));
  racket.rotation.z = Math.PI / 2; racket.position.set(0.42, 1.1, 0); g.add(racket);
  const x = (i % 2 === 0 ? -2.4 : 2.4), z = team === 0 ? 6.5 : -6.5;
  g.position.set(x, 0, z); g.userData = { home: new THREE.Vector3(x, 0, z), team, head, phase: Math.random() * 6 };
  g.visible = false; scene.add(g); return g;
}
// Cares dels jugadors (foto retallada en cercle)
export function setFaces(urls) {
  urls.forEach((u, i) => {
    const sp = players[i].userData.head;
    if (!u) { sp.material.map = circleTex(null, i); sp.material.needsUpdate = true; return; }
    const img = new Image(); img.crossOrigin = "anonymous";
    img.onload = () => { sp.material.map = circleTex(img, i); sp.material.needsUpdate = true; };
    img.src = u;
  });
}
function circleTex(img, i) {
  return canvasTex(128, 128, (g, W) => {
    g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 3, 0, Math.PI * 2); g.closePath();
    g.fillStyle = i < 2 ? "#1f78ff" : "#c21d4a"; g.fill(); g.save(); g.clip();
    if (img) { const s = Math.min(img.width, img.height * 0.62); g.drawImage(img, (img.width - s) / 2, 0, s, s, 0, 0, W, W); }
    g.restore(); g.lineWidth = 6; g.strokeStyle = "#fff"; g.stroke();
  });
}
export function showPlayers(v) { players.forEach(p => { p.visible = v; p.position.copy(p.userData.home); }); ball.position.set(0, -5, 0); }

function fitTopDown() {
  const a = window.innerWidth / window.innerHeight;
  const vfov = camera.fov * Math.PI / 180;
  const needH = 23.5, needW = 12.5; // m visibles
  const hForH = needH / 2 / Math.tan(vfov / 2);
  const hForW = needW / 2 / (Math.tan(vfov / 2) * a);
  return Math.max(hForH, hForW);
}
const CAMS = {
  hub: () => (camera.aspect < 0.8 ? { pos: new THREE.Vector3(0, 31, 30), look: new THREE.Vector3(0, -7, 7) } : { pos: new THREE.Vector3(0, 13.5, 25), look: new THREE.Vector3(0, 0, -1) }),
  globe: () => ({ pos: new THREE.Vector3(-18, 16, 18), look: new THREE.Vector3(0, 0, 0) }),
  draw: () => ({ pos: new THREE.Vector3(14, 9, 16), look: new THREE.Vector3(0, 1, 0) }),
  match: () => ({ pos: new THREE.Vector3(0, fitTopDown(), 0.001), look: new THREE.Vector3(0, 0, 0) }),
  present: () => ({ pos: new THREE.Vector3(0, 3.2, camera.aspect < 0.8 ? 22 : 15), look: new THREE.Vector3(0, 1.6, 0) }),
  trophy: () => ({ pos: new THREE.Vector3(0, 6, 13), look: new THREE.Vector3(0, 1.5, 0) }),
};
export function setMode(m, instant = false, dur = 1700) {
  mode = m; const c = CAMS[m]();
  if (instant) { camera.position.copy(c.pos); lookTarget.copy(c.look); camera.up.set(0, 1, 0); if (m === "match") camera.up.set(0, 0, -1); camera.lookAt(lookTarget); tween = null; return; }
  tween = { t0: performance.now(), dur, fromPos: camera.position.clone(), fromLook: lookTarget.clone(), toPos: c.pos, toLook: c.look, fromUp: camera.up.clone(), toUp: m === "match" ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0) };
}
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// Animació d'un punt: who = 0 (usuari guanya el punt) / 1 (rival)
export function playPoint(who) {
  const hitter = players[who === 0 ? Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2)];
  const from = hitter.position.clone().add(new THREE.Vector3(0.3, 1.2, 0));
  const tz = who === 0 ? -6 - Math.random() * 3 : 6 + Math.random() * 3;
  const to = new THREE.Vector3((Math.random() - 0.5) * 8, 0.11, tz);
  ballAnim = { t0: performance.now(), dur: 900, from, to, peak: 2.6 + Math.random() * 1.5, after: new THREE.Vector3(to.x * 1.1, 0.11, Math.sign(tz) * 9.8) };
  hitter.userData.swing = performance.now();
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  if (mode === "match" && !tween) { const c = CAMS.match(); camera.position.copy(c.pos); camera.lookAt(c.look); }
}

function loop() {
  if (!running) return;
  raf = requestAnimationFrame(loop);
  const t = clock.getElapsedTime(), now = performance.now();
  if (tween) {
    const k = Math.min(1, (now - tween.t0) / tween.dur), e = ease(k);
    camera.position.lerpVectors(tween.fromPos, tween.toPos, e);
    lookTarget.lerpVectors(tween.fromLook, tween.toLook, e);
    camera.up.lerpVectors(tween.fromUp, tween.toUp, e).normalize();
    camera.lookAt(lookTarget);
    if (k >= 1) tween = null;
  } else if (mode === "hub" || mode === "globe" || mode === "draw") {
    const c = CAMS[mode]();
    const amp = camera.aspect < 0.8 ? 2.2 : 7;
    camera.position.set(c.pos.x + Math.sin(t * 0.07) * amp, c.pos.y + Math.sin(t * 0.11) * 0.8, c.pos.z + Math.cos(t * 0.07) * 1.5);
    camera.lookAt(c.look);
  } else if (mode === "present" || mode === "trophy") {
    camera.position.x = Math.sin(t * 0.25) * 2.2; camera.lookAt(CAMS[mode]().look);
  }
  // jugadors: balanceig
  for (const p of players) {
    if (!p.visible) continue;
    const u = p.userData; const h = u.home;
    p.position.x = h.x + Math.sin(t * 1.3 + u.phase) * 0.35;
    p.position.z = h.z + Math.cos(t * 0.9 + u.phase) * 0.25;
    p.children[0].position.y = 0.95 + Math.abs(Math.sin(t * 4 + u.phase)) * 0.04;
    if (u.swing) { const k = (now - u.swing) / 350; p.rotation.y = k < 1 ? Math.sin(k * Math.PI) * 1.2 : 0; if (k >= 1) u.swing = 0; }
  }
  if (ballAnim) {
    const k = (now - ballAnim.t0) / ballAnim.dur;
    if (k <= 1) { ball.position.lerpVectors(ballAnim.from, ballAnim.to, k); ball.position.y = ballAnim.from.y * (1 - k) + ballAnim.to.y * k + Math.sin(k * Math.PI) * ballAnim.peak; }
    else if (k <= 1.6) { const k2 = (k - 1) / 0.6; ball.position.lerpVectors(ballAnim.to, ballAnim.after, k2); ball.position.y = 0.11 + Math.sin(k2 * Math.PI) * 1.3; }
    else { ball.position.set(0, -5, 0); ballAnim = null; }
  }
  if (flashes) flashes.material.opacity = 0.25 + Math.abs(Math.sin(t * 3.1)) * 0.5;
  renderer.render(scene, camera);
}
export function pauseCourt(p) { running = !p; if (running) loop(); }
