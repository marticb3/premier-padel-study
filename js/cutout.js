// Retall del fons de la foto de l'usuari, tot dins del mòbil (MediaPipe, Google, Apache 2.0).
// Motor principal: MediaPipe Tasks en CPU (no depèn de WebGL; funciona a iPhone i Android).
// Reserva: MediaPipe Selfie Segmentation (WebGL). Els fitxers només es baixen la primera vegada que es retalla una foto.
let tasksP = null;
function loadTasks() {
  if (tasksP) return tasksP;
  tasksP = (async () => {
    const base = new URL("vendor/mediapipe-tasks/", location.href).href;
    const { FilesetResolver, ImageSegmenter } = await import(base + "vision_bundle.mjs");
    const fs = await FilesetResolver.forVisionTasks(base.replace(/\/$/, ""));
    return ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: base + "selfie_meta.tflite", delegate: "CPU" }, runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false });
  })();
  tasksP.catch(() => { tasksP = null; });
  return tasksP;
}
async function maskTasks(canvas, w, h) {
  const seg = await loadTasks();
  const res = seg.segment(canvas);
  const m = res.confidenceMasks[res.confidenceMasks.length - 1];
  const f = m.getAsFloat32Array(), mw = m.width, mh = m.height, p = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p[y * w + x] = f[Math.min(mh - 1, (y * mh / h) | 0) * mw + Math.min(mw - 1, (x * mw / w) | 0)];
  res.close && res.close();
  return p;
}
let segP = null, pending = null;
function loadSeg() {
  if (segP) return segP;
  segP = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "vendor/mediapipe/selfie_segmentation.js";
    s.onload = async () => {
      try {
        const seg = new window.SelfieSegmentation({ locateFile: (f) => "vendor/mediapipe/" + f });
        seg.setOptions({ modelSelection: 0 });
        seg.onResults((r) => { if (pending) { const p = pending; pending = null; p(r); } });
        await seg.initialize();
        res(seg);
      } catch (e) { segP = null; rej(e); }
    };
    s.onerror = () => { segP = null; rej(new Error("No s'ha pogut carregar el retallador")); };
    document.head.append(s);
  });
  return segP;
}
const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

// mitjana en finestra (2r+1)² amb imatge integral
function boxMean(src, w, h, r) {
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += src[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      out[y * w + x] = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)); } }
  return out;
}
// filtre guiat (He et al.): ajusta la màscara suau a les vores reals de la foto
function guided(Ig, p, w, h, r, eps) {
  const n = w * h, II = new Float32Array(n), Ip = new Float32Array(n);
  for (let i = 0; i < n; i++) { II[i] = Ig[i] * Ig[i]; Ip[i] = Ig[i] * p[i]; }
  const mI = boxMean(Ig, w, h, r), mP = boxMean(p, w, h, r), mII = boxMean(II, w, h, r), mIp = boxMean(Ip, w, h, r);
  const A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = mII[i] - mI[i] * mI[i], c = mIp[i] - mI[i] * mP[i]; A[i] = c / (v + eps); B[i] = mP[i] - A[i] * mI[i]; }
  const mA = boxMean(A, w, h, r), mB = boxMean(B, w, h, r), q = new Float32Array(n);
  for (let i = 0; i < n; i++) q[i] = mA[i] * Ig[i] + mB[i];
  return q;
}

async function maskLegacy(ic, w, h) {
  const seg = await loadSeg();
  const r = await new Promise((res, rej) => { pending = res; Promise.resolve(seg.send({ image: ic })).catch(rej); setTimeout(() => rej(new Error("timeout")), 25000); });
  const mc = document.createElement("canvas"); mc.width = w; mc.height = h;
  const mg = mc.getContext("2d", { willReadFrequently: true }); mg.drawImage(r.segmentationMask, 0, 0, w, h);
  const md = mg.getImageData(0, 0, w, h).data, p = new Float32Array(w * h);
  let opaque = true; for (let i = 3; i < md.length; i += 4 * 97) if (md[i] < 250) { opaque = false; break; }
  for (let i = 0; i < w * h; i++) p[i] = (opaque ? md[i * 4] : md[i * 4 + 3]) / 255;
  return p;
}
// Retorna una imatge WebP/PNG amb fons transparent, 440×550, amb la persona centrada a baix (com els retalls dels jugadors).
export async function cutoutPhoto(dataURL) {
  const img = await loadImg(dataURL);
  const sc0 = Math.min(1, 720 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * sc0), h = Math.round(img.naturalHeight * sc0), n = w * h;
  const ic = document.createElement("canvas"); ic.width = w; ic.height = h;
  const ig = ic.getContext("2d", { willReadFrequently: true }); ig.drawImage(img, 0, 0, w, h);
  let p = null;
  try { p = await maskTasks(ic, w, h); } catch (e) { console.warn("tasks", e); }
  if (!p) p = await maskLegacy(ic, w, h);
  const px = ig.getImageData(0, 0, w, h), G = new Float32Array(n);
  for (let i = 0; i < n; i++) { const d = px.data; G[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255; }
  const rad = Math.max(4, Math.round(Math.max(w, h) / 90));
  const q = guided(G, p, w, h, rad, 0.004);
  const al = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) { const t = Math.min(1, Math.max(0, (q[i] - 0.35) / 0.3)); al[i] = Math.round(t * t * (3 - 2 * t) * 255); }
  // només la zona més gran (la persona): fora taques soltes
  const lab = new Int32Array(n); let best = 0, bestN = 0, cur = 0; const st = [];
  for (let s0 = 0; s0 < n; s0++) {
    if (al[s0] < 128 || lab[s0]) continue; cur++; let cnt = 0; st.push(s0); lab[s0] = cur;
    while (st.length) { const k = st.pop(); cnt++; const x = k % w, y = (k / w) | 0;
      if (x > 0 && al[k - 1] >= 128 && !lab[k - 1]) { lab[k - 1] = cur; st.push(k - 1); }
      if (x < w - 1 && al[k + 1] >= 128 && !lab[k + 1]) { lab[k + 1] = cur; st.push(k + 1); }
      if (y > 0 && al[k - w] >= 128 && !lab[k - w]) { lab[k - w] = cur; st.push(k - w); }
      if (y < h - 1 && al[k + w] >= 128 && !lab[k + w]) { lab[k + w] = cur; st.push(k + w); } }
    if (cnt > bestN) { bestN = cnt; best = cur; }
  }
  if (bestN < n * 0.03) throw new Error("No s'ha trobat cap persona a la foto");
  // zona permesa: la persona dilatada uns píxels (vores suaus i cabells)
  const keep = new Uint8Array(n), D = 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (lab[y * w + x] === best) {
    const k = y * w + x; if (x > 0 && x < w - 1 && y > 0 && y < h - 1 && lab[k - 1] === best && lab[k + 1] === best && lab[k - w] === best && lab[k + w] === best) { keep[k] = 1; continue; }
    for (let dy = -D; dy <= D; dy++) for (let dx = -D; dx <= D; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h) keep[ny * w + nx] = 1; }
  }
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let i = 0; i < n; i++) {
    const a = keep[i] ? al[i] : 0; px.data[i * 4 + 3] = a;
    if (a > 60) { const x = i % w, y = (i / w) | 0; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  ig.putImageData(px, 0, 0);
  // encaix final 440×550, centrat i tocant a baix
  const W = 440, H = 550, out = document.createElement("canvas"); out.width = W; out.height = H;
  const og = out.getContext("2d");
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  const sc = Math.min((W * 0.96) / bw, (H * 0.97) / bh);
  const dw = bw * sc, dh = bh * sc;
  og.imageSmoothingQuality = "high";
  og.drawImage(ic, minX, minY, bw, bh, (W - dw) / 2, H - dh, dw, dh);
  const webp = out.toDataURL("image/webp", 0.9);
  return webp.startsWith("data:image/webp") ? webp : out.toDataURL("image/png");
}
