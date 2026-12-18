// Bola del món 3D amb els tornejos marcats on es juguen.
import * as THREE from "three";

export class Globe {
  constructor(canvas, onPick) {
    this.canvas = canvas; this.onPick = onPick;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(35, 1, 0.1, 50); this.cam.position.set(0, 0, 4.2);
    this.group = new THREE.Group(); this.group.rotation.order = "XYZ"; this.scene.add(this.group);
    const tex = new THREE.TextureLoader().load("assets/img/earth.jpg"); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.05, emissive: 0x0b2a66, emissiveIntensity: 0.35 }));
    this.group.add(earth);
    // atmosfera
    const atm = new THREE.Mesh(new THREE.SphereGeometry(1.13, 64, 48), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec3 vN; void main(){ vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
      fragmentShader: "varying vec3 vN; void main(){ float i = pow(0.72 - dot(vN, vec3(0.0,0.0,1.0)), 3.0); gl_FragColor = vec4(0.25,0.55,1.0,1.0)*i*1.6; }",
    }));
    this.scene.add(atm);
    this.scene.add(new THREE.AmbientLight(0x8fb0ff, 0.9));
    const d = new THREE.DirectionalLight(0xffffff, 1.4); d.position.set(3, 2, 5); this.scene.add(d);
    // estrelles
    const sg = new THREE.BufferGeometry(); const sp = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(14 + Math.random() * 10); sp.set([v.x, v.y, v.z], i * 3); }
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x9fb8ff, size: 0.035 })));
    this.markers = []; this.target = null; this.drag = null; this.vel = { x: 0, y: 0.0015 };
    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2();
    this._bind(); this.resize(); this.running = true; this._loop = this._loop.bind(this); requestAnimationFrame(this._loop);
  }
  static vec(lat, lon, r = 1) {
    const phi = (90 - lat) * Math.PI / 180, th = (lon + 180) * Math.PI / 180;
    return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
  }
  setTournaments(list) {
    for (const m of this.markers) this.group.remove(m);
    this.markers = [];
    const colors = { Major: 0xf2c14e, P1: 0x4fc3ff, P2: 0xffffff, Finals: 0xff3d7f };
    for (const t of list) {
      const g = new THREE.Group();
      const base = Globe.vec(t.lat, t.lon, 1.0);
      const locked = t.state === "locked", done = t.state === "played" || t.state === "done";
      const col = new THREE.Color(colors[t.cat]); if (locked) col.multiplyScalar(0.35); if (done) col.lerp(new THREE.Color(0x6b7a99), 0.6);
      const h = t.cat === "Major" || t.cat === "Finals" ? 0.16 : t.cat === "P1" ? 0.12 : 0.09;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, h, 6), new THREE.MeshBasicMaterial({ color: col }));
      stem.position.y = h / 2; g.add(stem);
      const head = new THREE.Mesh(new THREE.SphereGeometry(t.cat === "Major" || t.cat === "Finals" ? 0.028 : 0.021, 16, 12), new THREE.MeshBasicMaterial({ color: col }));
      head.position.y = h; g.add(head);
      // àrea de clic més gran
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = h; g.add(hit);
      if (t.state === "next") {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.04, 32), new THREE.MeshBasicMaterial({ color: 0x7fd3ff, transparent: true, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002; g.add(ring); g.userData.ring = ring;
      }
      g.position.copy(base); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), base.clone().normalize());
      g.userData.t = t; hit.userData.t = t; head.userData.t = t;
      this.group.add(g); this.markers.push(g);
    }
  }
  focus(lat, lon) {
    const v = Globe.vec(lat, lon);
    const a = Math.atan2(-v.x, v.z);
    const z1 = -v.x * Math.sin(a) + v.z * Math.cos(a);
    const b = Math.atan2(v.y, z1);
    // continuïtat angular
    let cy = this.group.rotation.y; let ty = a; while (ty - cy > Math.PI) ty -= 2 * Math.PI; while (ty - cy < -Math.PI) ty += 2 * Math.PI;
    this.target = { y: ty, x: Math.max(-1.1, Math.min(1.1, b)) }; this.vel.y = 0;
  }
  _bind() {
    const c = this.canvas;
    c.addEventListener("pointerdown", e => { this.drag = { x: e.clientX, y: e.clientY, rx: this.group.rotation.x, ry: this.group.rotation.y, moved: 0, t: performance.now() }; this.target = null; c.setPointerCapture(e.pointerId); });
    c.addEventListener("pointermove", e => {
      if (!this.drag) return; const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.moved = Math.max(this.drag.moved, Math.abs(dx) + Math.abs(dy));
      this.group.rotation.y = this.drag.ry + dx * 0.006; this.group.rotation.x = Math.max(-1.2, Math.min(1.2, this.drag.rx + dy * 0.006));
      this.vel.y = 0;
    });
    c.addEventListener("pointerup", e => {
      const d = this.drag; this.drag = null;
      if (d && d.moved < 8) this._click(e);
    });
  }
  _click(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ptr, this.cam);
    const objs = this.markers.flatMap(m => m.children);
    const hits = this.ray.intersectObjects(objs, false);
    // ignora els marcadors de la cara oculta
    for (const h of hits) {
      const t = h.object.userData.t; if (!t) continue;
      const wp = new THREE.Vector3(); h.object.getWorldPosition(wp);
      if (wp.z > -0.1) { this.onPick && this.onPick(t); return; }
    }
  }
  resize() {
    const w = this.canvas.clientWidth || 300, h = this.canvas.clientHeight || 300;
    this.r.setSize(w, h, false); this.cam.aspect = w / h;
    this.cam.position.z = w / h < 0.8 ? 5.2 : 4.0;
    this.cam.updateProjectionMatrix();
  }
  stop() { this.running = false; }
  start() { if (!this.running) { this.running = true; requestAnimationFrame(this._loop); } }
  _loop() {
    if (!this.running) return;
    requestAnimationFrame(this._loop);
    const t = performance.now() / 1000;
    if (this.target) {
      this.group.rotation.y += (this.target.y - this.group.rotation.y) * 0.08;
      this.group.rotation.x += (this.target.x - this.group.rotation.x) * 0.08;
      if (Math.abs(this.target.y - this.group.rotation.y) < 0.001) this.target = null;
    } else if (!this.drag) this.group.rotation.y += this.vel.y;
    for (const m of this.markers) if (m.userData.ring) { const s = 1 + (t * 1.4 % 1) * 2.2; m.userData.ring.scale.set(s, s, s); m.userData.ring.material.opacity = 1 - (t * 1.4 % 1); }
    this.r.render(this.scene, this.cam);
  }
}
