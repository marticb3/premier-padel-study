import * as E from "./engine.js";
import { initCourt, setMode, showPlayers, setFaces, playPoint } from "./court3d.js";
import { Globe } from "./globe3d.js";
import { COUNTRIES, PLAYERS } from "./data/players.js";
import { ROUND_NAMES, POINTS, ENTRY_FEE } from "./data/calendar.js";
import { GLOSSARY } from "./data/glossary.js";
import * as News from "./news.js";
import { cutoutPhoto } from "./cutout.js";
import * as AI from "./ai.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const screen = $("#screen");
const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const flag = (c) => COUNTRIES[c]?.f || "🏳️";
const MONTHS = ["gen.", "febr.", "març", "abr.", "maig", "juny", "jul.", "ag.", "set.", "oct.", "nov.", "des."];
const dRange = (a, b) => `${a.getDate()}${a.getMonth() !== b.getMonth() ? " " + MONTHS[a.getMonth()] : ""}–${b.getDate()} ${MONTHS[b.getMonth()]} ${b.getFullYear()}`;
const CATN = { Major: "Major", P1: "P1", P2: "P2", Finals: "Finals" };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ───────── àudio ─────────
const anthem = $("#anthem");
let musicMode = "off", fadeT = null;
function music(mode) {
  const S = E.S; if (!S) return;
  if (!S.settings.music) { anthem.pause(); return; }
  const base = S.settings.vol ?? 0.35;
  // L'himne només sona a la pantalla inicial (hub) i a la presentació dels jugadors (F2F)
  const target = mode === "main" ? Math.min(1, base * 2.6) : mode === "hub" ? Math.min(1, base * 1.1) : 0;
  if (mode === "main" && musicMode !== "main") { try { anthem.currentTime = 6; } catch (e) {} }
  musicMode = mode;
  if (anthem.paused && target > 0) anthem.play().catch(() => {});
  clearInterval(fadeT);
  fadeT = setInterval(() => {
    const v = anthem.volume, d = target - v;
    if (Math.abs(d) < 0.02) { anthem.volume = Math.max(0, Math.min(1, target)); clearInterval(fadeT); if (target === 0) anthem.pause(); return; }
    anthem.volume = Math.max(0, Math.min(1, v + Math.sign(d) * 0.03));
  }, 60);
}

// ───────── utilitats UI ─────────
function toast(msg) { const t = el(`<div class="t">${msg}</div>`); $("#toast").append(t); setTimeout(() => t.remove(), 3200); }
function clear() { screen.innerHTML = ""; }
function show(node) { clear(); screen.append(node); music("off"); return node; }
function hubVisible(v) { for (const id of ["topbar", "sidenav", "hubPanel"]) $("#" + id).classList.toggle("hidden", !v); }
function initials(name) { return esc((name || "?").split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase()); }
function avatar(id, cls = "avatar") {
  const p = E.player(id); const u = E.photoURL(id);
  if (id === E.USER_ID) return u ? `<div class="${cls}"><img src="${u}" alt=""></div>` : `<div class="${cls}">${initials(p.name)}</div>`;
  return u ? `<div class="${cls}"><img src="${u}" alt="" loading="lazy"></div>` : `<div class="${cls}">${initials(p.name)}</div>`;
}
function cutout(id, extra = "") {
  const u = E.photoURL(id);
  if (id === E.USER_ID) return u ? (E.userIsCut() ? `<img src="${u}" alt="${esc(E.S.profile.name)}">` : `<img class="uimg" src="${u}" alt="">`) : `<div class="avatar">${initials(E.S.profile.name)}</div>`;
  return u ? `<img src="${u}" alt="${esc(E.player(id).name)}" ${extra}>` : `<div class="avatar">${initials(E.player(id).name)}</div>`;
}
function pairName(pair) { return `${esc(E.player(pair.d).sur)} / ${esc(E.player(pair.r).sur)}`; }
function vib(n) { return `<b style="color:var(--gold2)">${E.fmt(n)}</b> <span class="mut">${E.CURRENCY}</span>`; }
function loadImg(src) { return new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
function confirmBox(title, msg, okTxt = "D'acord", cancelTxt = "Cancel·la") {
  return new Promise(res => {
    const n = el(`<div class="overlay res" style="z-index:60;background:rgba(2,6,16,.7)"><div class="card"><div class="title-l">${title}</div><p class="mut">${msg}</p><div class="row" style="justify-content:flex-end"><button class="btn ghost sm" data-c>${cancelTxt}</button><button class="btn sm" data-o>${okTxt}</button></div></div></div>`);
    n.querySelector("[data-c]").onclick = () => { n.remove(); res(false); };
    n.querySelector("[data-o]").onclick = () => { n.remove(); res(true); };
    document.querySelector("#app").append(n);
  });
}


// ───────── sigles clicables, raonament de cada opció i retall dels apunts ─────────
const ACR_KEYS = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length);
const ACR_RE = new RegExp(`(?<![\\p{L}\\d])(${ACR_KEYS.map(k => k.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|")})(?![\\p{L}\\d])`, "gu");
const STOP = new Set(["de","del","dels","la","les","el","els","i","a","al","en","amb","per","que","un","una","o","l","d","s","és","màxima","màxim"]);
const words = (t) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter(w => w.length > 3 && !STOP.has(w));
// Totes les sigles es poden clicar. Abans de respondre:
//  - si la pregunta demana precisament què vol dir la sigla → no es mostra (es veurà a la correcció);
//  - si la definició donaria la resposta → només es mostra què volen dir les lletres.
const gtext = (k) => { const g = GLOSSARY[k]; return !g ? "" : typeof g === "string" ? g : g.s + " " + g.d; };
function glossMode(acr, q) {
  if (!q) return "full";
  const qt = (q.q || "").toLowerCase(), a = acr.toLowerCase();
  if (new RegExp(`(què|que) (vol dir|volen dir|significa|signifiquen|és|són)[^?]*\\b${a.replace(/[^a-z0-9₂]/g, ".")}\\b`, "i").test(qt)) return "ask";
  const corr = words(q.o ? q.o[0] : q.opts ? q.opts[q.correct] : "");
  if (!corr.length) return "full";
  const over = (t) => { const d = new Set(words(t)); const hit = corr.filter(w => d.has(w)).length; return hit >= 2 || hit / corr.length >= 0.5; };
  const g = GLOSSARY[acr];
  if (!over(gtext(acr))) return "full";
  return typeof g === "object" && !over(g.s) ? "short" : "hide";
}
function gloss(text, q) {
  const safe = esc(text);
  return safe.replace(ACR_RE, (m) => `<span class="acr" data-acr="${esc(m)}" data-m="${glossMode(m, q)}" role="button" tabindex="0">${m}</span>`);
}
document.addEventListener("click", (e) => {
  const a = e.target.closest(".acr");
  const old = document.querySelector(".acr-pop");
  if (!a) { if (old && !e.target.closest(".acr-pop")) old.remove(); return; }
  e.stopPropagation(); e.preventDefault();
  if (old) old.remove();
  const k = a.dataset.acr;
  const g = GLOSSARY[k] || "", md = a.dataset.m || "full";
  const S_ = typeof g === "string" ? g : g.s, D_ = typeof g === "string" ? "" : g.d;
  const pop = el(`<div class="acr-pop"><b>${esc(k)}</b> ${md === "ask" ? `<span class="acr-h">Aquesta pregunta va precisament d'aquesta sigla. Ho veuràs a la correcció 😉</span>` : md === "hide" ? `<span class="acr-h">Ara no te la puc dir sense donar-te la resposta. Surt a la correcció 😉</span>` : `<span class="acr-s">${esc(S_)}</span>${D_ ? md === "short" ? `<span class="acr-d acr-h">La definició completa surt a la correcció (donaria la resposta).</span>` : `<span class="acr-d">${esc(D_)}</span>` : ""}`}</div>`);
  document.body.append(pop);
  const r = a.getBoundingClientRect();
  const pw = Math.min(300, window.innerWidth - 20);
  pop.style.width = pw + "px";
  pop.style.left = Math.max(10, Math.min(window.innerWidth - pw - 10, r.left + r.width / 2 - pw / 2)) + "px";
  const below = r.bottom + 8, ph = pop.offsetHeight;
  pop.style.top = (below + ph > window.innerHeight - 10 ? r.top - ph - 8 : below) + "px";
}, true);
// Retall de la pàgina dels apunts amb el tros marcat
function notesHTML(q) {
  if (!q.r) return "";
  const [p, c0, c1, h0, h1, h2, h3] = q.r; const H = c1 - c0;
  const X0 = 50, X1 = 566, XW = X1 - X0; // retallem els marges laterals de la pàgina
  const hl = `left:${((h0 - X0) / XW * 100).toFixed(2)}%;width:${((h2 - h0) / XW * 100).toFixed(2)}%;top:${((h1 - c0) / H * 100).toFixed(2)}%;height:${((h3 - h1) / H * 100).toFixed(2)}%`;
  return `<div class="notes"><div class="notes-h"><span>📖 Als apunts · pàgina ${p}</span><button class="notes-full" data-p="${p}" data-hl="${[h0, h1, h2, h3].join(",")}">Veure pàgina ↗</button></div>
    <div class="notes-crop" style="aspect-ratio:${XW}/${H}"><img src="assets/apunts/p${String(p).padStart(2, "0")}.webp" alt="Apunts, pàgina ${p}" style="width:${(612 / XW * 100).toFixed(3)}%;max-width:none;margin-left:-${(X0 / XW * 100).toFixed(3)}%;margin-top:-${(c0 / XW * 100).toFixed(3)}%" loading="lazy"><i class="hl" style="${hl}"></i></div></div>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest(".notes-full"); if (!b) return;
  const p = +b.dataset.p; const [h0, h1, h2, h3] = b.dataset.hl.split(",").map(Number);
  const v = el(`<div class="overlay page-view" style="z-index:70"><div class="ov-head"><button class="back">✕</button><h2>Apunts · p. ${p}</h2></div><div class="ov-body"><div class="page-wrap"><img src="assets/apunts/p${String(p).padStart(2, "0")}.webp" alt=""><i class="hl" style="left:${h0 / 612 * 100}%;top:${h1 / 792 * 100}%;width:${(h2 - h0) / 612 * 100}%;height:${(h3 - h1) / 792 * 100}%"></i></div></div></div>`);
  v.querySelector(".back").onclick = () => v.remove();
  $("#app").append(v);
  requestAnimationFrame(() => setTimeout(() => v.querySelector(".hl").scrollIntoView({ block: "center", inline: "center" }), 120));
});
// Correcció: per què cada opció és bona o dolenta
function explainHTML(q, chosen, outcome) {
  const head = outcome === "c" ? `<div class="ex-head ok">✅ Correcte!</div>` : outcome === "b" ? `<div class="ex-head">○ En blanc · 0 punts a l'examen</div>` : `<div class="ex-head bad">❌ Incorrecte · −0,33 a l'examen</div>`;
  const rows = q.opts.map((o, j) => {
    const ok = j === q.correct, mine = j === chosen;
    return `<div class="ex-row ${ok ? "ok" : mine ? "bad" : ""}"><div class="ex-o"><span class="ex-i">${ok ? "✓" : "✗"}</span><b>${"ABCD"[j]}.</b> ${gloss(o, null)}${mine && !ok ? ` <em>(la teva)</em>` : ""}</div><div class="ex-w">${ok ? "<b>Per què és correcta:</b> " : "<b>Per què no:</b> "}${gloss(q.whys[j], null)}</div></div>`;
  }).join("");
  return `<div class="explain">${head}${rows}${notesHTML(q)}</div>`;
}

// ───────── arrencada ─────────
initCourt($("#court3d"));
const saved = E.load();
if (saved) { goHub(); } else onboarding();
document.addEventListener("pointerdown", () => { if (E.S && !$("#hubPanel").classList.contains("hidden")) music("hub"); }, { once: true });
$$("#sidenav .navbtn").forEach(b => b.onclick = () => go(b.dataset.go));
$("#profileChip").onclick = () => profileScreen();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  // Quan hi ha una versió nova, el service worker nou pren el control i la pàgina es recarrega sola un cop.
  const hadController = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(reg => {
    reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  }).catch(() => {});
}

function go(where) {
  ({ globe: globeScreen, ranking: rankingScreen, news: () => newsScreen(),  partners: () => partnerScreen("manage"), quick: quickScreen, exam: examSetup, review: reviewScreen, settings: settingsScreen })[where]?.();
}

// ───────── onboarding ─────────
function onboarding() {
  hubVisible(false); setMode("hub", true);
  const countries = Object.entries(COUNTRIES).sort((a, b) => a[1].n.localeCompare(b[1].n));
  let photo = null, photoCut = null, side = "D";
  const n = show(el(`<div class="overlay onb"><div class="card">
    <div class="logo-big"><div class="s">✦</div><h1>STAR POINT TOUR</h1><p>TEORIA DE L'ENTRENAMENT III · 2N PARCIAL</p></div>
    <p class="mut small" style="text-align:center;margin-top:0">Juga el circuit 2027 contra les parelles reals del rànquing FIP. Cada pregunta encertada és un punt. Al tercer iguals… <b style="color:var(--gold2)">Star Point</b>.</p>
    <label class="f">Nom personal (apareixerà al rànquing)</label><input class="i" id="oName" maxlength="28" placeholder="Ex.: Pol Calvet">
    <label class="f">Sobrenom</label><input class="i" id="oNick" maxlength="24" placeholder="Ex.: El Mur de la Bandeja">
    <label class="f">Edat (opcional)</label><input class="i" id="oAge" type="number" min="10" max="70" inputmode="numeric" placeholder="Ex.: 21">
    <label class="f">Nacionalitat</label><select class="i" id="oCountry">${countries.map(([k, v]) => `<option value="${k}" ${k === "ESP" ? "selected" : ""}>${v.f} ${v.n}</option>`).join("")}</select>
    <label class="f">Posició a la pista</label>
    <div class="seg" id="oSide"><button data-s="D" class="on">Drive (dreta)</button><button data-s="R">Revés (esquerra)</button></div>
    <p class="note">Si jugues de drive només podràs fitxar companys de revés, i al revés.</p>
    <label class="f">La teva foto (perfil, cartells i F2F)</label>
    <div class="photo-up"><div class="cut-prev" id="oAv"><span>?</span></div><div><input type="file" id="oPhoto" accept="image/*" hidden><button class="btn ghost sm" id="oPhotoBtn">Pujar foto</button><div class="note" id="oPhNote" style="margin-top:4px">Opcional. Es retalla el fons automàticament, com els jugadors. Tot es fa i es guarda només al teu mòbil.</div></div></div>
    <button class="btn block gold" id="oGo" style="margin-top:18px">Començar la carrera</button>
  </div></div>`));
  $$("#oSide button", n).forEach(b => b.onclick = () => { side = b.dataset.s; $$("#oSide button", n).forEach(x => x.classList.toggle("on", x === b)); });
  $("#oPhotoBtn", n).onclick = () => $("#oPhoto", n).click();
  $("#oPhoto", n).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; const r = await pickPhoto(f, $("#oAv", n), $("#oPhNote", n)); photo = r.photo; photoCut = r.cut; };
  $("#oGo", n).onclick = () => {
    const name = $("#oName", n).value.trim();
    if (name.length < 2) { toast("Escriu el teu nom"); return; }
    const age = parseInt($("#oAge", n).value, 10);
    E.newState({ name, nick: $("#oNick", n).value.trim(), country: $("#oCountry", n).value, side, photo, photoCut, age: age >= 10 && age <= 70 ? age : null });
    partnerScreen("first");
  };
}
// Retalla automàticament la foto de l'usuari si encara té fons (fins a 3 intents, un per obertura)
var cutting = false;
function autoCut() {
  const pr = E.S.profile;
  if (cutting || !pr.photo || pr.photoCut || pr.cutOn === false || (pr.cutTries || 0) >= 3) return;
  cutting = true; pr.cutTries = (pr.cutTries || 0) + 1; E.save();
  cutoutPhoto(pr.photoFull || pr.photo).then(cut => { pr.photoCut = cut; E.save(); renderChip(); if (!$("#hubPanel").classList.contains("hidden")) goHub(); toast("✂️ Fons de la teva foto retallat"); })
    .catch(e => console.warn("cut", e)).finally(() => { cutting = false; });
}
// llegeix la foto sencera (màx. 1000 px) per retallar-ne la persona
function readFull(file) {
  return new Promise(res => { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => {
    const k = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL("image/jpeg", 0.9)); }; img.src = r.result; }; r.readAsDataURL(file); });
}
// puja una foto: versió emmarcada (per si de cas) + retall sense fons
async function pickPhoto(file, prevEl, noteEl) {
  const photo = await resizePhoto(file);
  prevEl.innerHTML = `<img src="${photo}" style="object-fit:cover;width:100%;height:100%">`; prevEl.classList.add("busy");
  if (noteEl) noteEl.textContent = "Retallant el fons… (la primera vegada pot trigar uns segons)";
  let cut = null;
  try { cut = await cutoutPhoto(await readFull(file)); prevEl.innerHTML = `<img src="${cut}">`; if (noteEl) noteEl.textContent = "✓ Fons retallat. Es guarda només al teu mòbil."; }
  catch (e) { console.warn(e); if (noteEl) noteEl.textContent = "No s'ha pogut retallar el fons (prova una foto on es vegi bé la persona). Es farà servir la foto amb fons."; }
  prevEl.classList.remove("busy");
  return { photo, cut };
}
function resizePhoto(file) {
  return new Promise(res => {
    const r = new FileReader();
    r.onload = () => { const img = new Image(); img.onload = () => {
      const W = 440, H = 550, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
      const s = Math.max(W / img.width, H / img.height); const w = img.width * s, h = img.height * s;
      g.drawImage(img, (W - w) / 2, (H - h) / 2.6, w, h); res(c.toDataURL("image/jpeg", 0.85));
    }; img.src = r.result; };
    r.readAsDataURL(file);
  });
}

// ───────── hub ─────────
function renderChip() {
  const S = E.S; const rk = E.playerRank(E.USER_ID);
  const pts = E.userPoints();
  $("#profileChip").innerHTML = `${avatar(E.USER_ID)}<div class="chip-txt"><b>${esc(S.profile.name)}</b><span>${pts > 0 ? "#" + rk + " FIP · " : "Sense rànquing · "}${E.fmt(pts)} pts</span><br><span class="v">◆ ${E.fmt(S.vibores)}</span> <span>· Nv ${E.level()}</span></div>`;
}
function goHub() {
  clear(); hubVisible(true); setMode("hub"); showPlayers(false); renderChip(); music("hub");
  // res d'això no pot impedir que es mostri la pantalla inicial
  try { News.flush(); updateBadge(); } catch (e) { console.warn("news", e); }
  try { autoCut(); } catch (e) { console.warn("cut", e); }
  setTimeout(notifyPending, 900);
  const S = E.S;
  const cal = E.calendar();
  const cur = S.current ? cal.find(t => t.id === S.current.tid) : null;
  const next = cur || cal.find(t => t.idx >= S.calIndex && t.state !== "locked") || cal[S.calIndex];
  const partner = S.partner ? E.player(S.partner) : null;
  const lockedNext = cal[S.calIndex] && cal[S.calIndex].state === "locked" ? cal[S.calIndex] : null;
  const hp = $("#hubPanel");
  const steal = E.pendingSteal(); const offers = (S.inbox || []).filter(it => it.kind === "offer" && it.state === "pending");
  const alertCard = steal ? `<button class="card alert-card" id="hubAlert"><span class="al-ico">🚨</span><span><b>${esc(E.player(steal.from).name)}</b> té una oferta de ${esc(E.player(steal.suitor).name)} i s'ho està pensant. Parla amb ell!</span></button>`
    : offers.length ? `<button class="card alert-card blue" id="hubAlert"><span class="al-ico">💬</span><span><b>${esc(E.player(offers[0].from).name)}</b>${offers.length > 1 ? ` i ${offers.length - 1} més` : ""} et proposa${offers.length > 1 ? "n" : ""} jugar junts.</span></button>`
    : !S.partner ? `<button class="card alert-card" id="hubAlert"><span class="al-ico">⚠️</span><span>Ara mateix no tens company. Tria'n un abans del proper torneig.</span></button>` : "";
  try { News.flush(); } catch (e) { console.warn("news", e); }
  const lastNews = (S.news || [])[0];
  const newsCard = lastNews ? `<button class="card news-tick" id="hubNews"><span class="nt-k">📰 ÚLTIMA HORA · ${esc((News.OUTLETS[lastNews.outlet] || News.OUTLETS.tv).short)}</span><b>${esc(lastNews.title)}</b></button>` : "";
  hp.innerHTML = alertCard + newsCard + `
    <div class="card next-card">
      <div class="poster-mini"><canvas width="300" height="400" id="miniPoster" style="width:100%;height:100%"></canvas></div>
      <div style="flex:1;min-width:0">
        <div class="kicker">${cur ? "Torneig en curs" : "Proper torneig"} · Temporada ${S.season}</div>
        <div class="title-xl">${esc(next.name)}</div>
        <div class="row"><span class="pill ${next.cat}">${CATN[next.cat]}</span><span class="mut small">${esc(next.city)} · ${dRange(next.startD, next.endD)}${next.confirmed ? "" : " · <i>data prevista</i>"}</span></div>
        ${lockedNext && !cur ? `<div class="note" style="margin-top:6px">🔒 ${esc(lockedNext.name)}: ${esc(E.unlockInfo(lockedNext).why)} (es simularà)</div>` : ""}
        <div class="row" style="margin-top:10px">
          <button class="btn" id="hubPlay">${cur ? "Continuar" : "Inscriure's"}</button>
          <button class="btn ghost sm" id="hubCal">🌍 Calendari</button>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="row between"><div class="row">${partner ? avatar(S.partner) : ""}<div><div class="kicker">El teu company</div><b style="font-family:var(--cond);font-size:17px">${partner ? esc(partner.name) : "Cap encara"}</b> <span class="mut small">${partner ? "#" + E.playerRank(S.partner) + " · " + (partner.side === "D" ? "drive" : "revés") : ""}</span></div></div><button class="btn ghost sm" id="hubPartner">Canviar</button></div>
      <div class="stats-mini" style="margin-top:10px">
        <div class="stat"><b>${E.userPoints() ? "#" + E.playerRank(E.USER_ID) : "—"}</b><span>FIP</span></div>
        <div class="stat"><b>${E.fmt(S.race)}</b><span>Race</span></div>
        <div class="stat"><b>${E.level()}</b><span>Nivell</span></div>
        <div class="stat"><b>${S.titles.length}</b><span>Títols</span></div>
      </div>
      <div class="row between" style="margin-top:8px"><span class="small mut">Coneixement · ${E.repLabel()} (${Math.round(S.rep)})</span><span class="small mut">${S.stats.answered ? Math.round(S.stats.correct / S.stats.answered * 100) : 0}% encerts</span></div>
      <div class="bar" style="margin-top:4px"><i style="width:${E.levelProgress() * 100}%"></i></div>
    </div>`;
  $("#hubPlay").onclick = () => cur ? resumeTournament() : tournamentDetail(next);
  $("#hubCal").onclick = () => globeScreen();
  $("#hubPartner").onclick = () => partnerScreen("manage");
  const hn = $("#hubNews"); if (hn) hn.onclick = () => articleScreen(lastNews);
  const al = $("#hubAlert"); if (al) al.onclick = () => steal ? chatScreen(steal.id) : offers.length ? chatScreen(offers[0].id) : partnerScreen("manage");
  drawPoster($("#miniPoster"), next, { mini: true });
}

// ───────── cartells (canvas) ─────────
const CAT_STYLE = {
  Major: ["#2a0a3d", "#5c1230", "#e3b54f"], P1: ["#04163a", "#0e4fa8", "#7fd3ff"], P2: ["#03202a", "#0b5c6e", "#ffffff"], Finals: ["#2a0618", "#8a1c45", "#ffd77a"],
};
async function drawPoster(cv, t, o = {}) {
  try { await Promise.all([document.fonts.load('40px "Bebas Neue"'), document.fonts.load('700 30px "Barlow Condensed"'), document.fonts.load('600 30px "Barlow Condensed"')]); } catch (e) {}
  const g = cv.getContext("2d"), W = cv.width, H = cv.height, k = W / 900;
  const [c1, c2, acc] = CAT_STYLE[t.cat];
  const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, c1); gr.addColorStop(0.6, c2); gr.addColorStop(1, c1);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // ornament de marc
  g.save(); g.globalAlpha = 0.18; g.strokeStyle = acc; g.lineWidth = 3 * k;
  for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(W / 2, H * 0.42, (60 + i * 26) * k, 0, Math.PI * 2); g.stroke(); }
  g.restore();
  g.save(); g.globalAlpha = 0.5; for (let i = 0; i < 70; i++) { g.fillStyle = i % 2 ? acc : "#fff"; g.globalAlpha = Math.random() * 0.35; g.beginPath(); g.arc(Math.random() * W, Math.random() * H * 0.8, Math.random() * 3 * k, 0, 7); g.fill(); } g.restore();
  // capçalera
  g.fillStyle = "#fff"; g.textAlign = "center";
  g.font = `${30 * k}px "Bebas Neue"`; g.fillText("✦ STAR POINT TOUR " + E.S.season, W / 2, 56 * k);
  g.fillStyle = acc; g.font = `700 ${22 * k}px "Barlow Condensed"`; g.fillText((t.cat === "Finals" ? "FINALS" : t.cat.toUpperCase() + " · PREMIER CIRCUIT"), W / 2, 86 * k);
  // trofeu
  const tro = await loadImg(`assets/trophies/${t.trophy}.jpg`);
  const tw = (o.mini ? 520 : 430) * k, th = tw * 1.15, tx = W / 2 - tw / 2, ty = (o.mini ? 170 : 150) * k;
  if (tro) {
    g.save(); g.shadowColor = acc; g.shadowBlur = 50 * k; roundRect(g, tx, ty, tw, th, 26 * k); g.fillStyle = "#000"; g.fill(); g.restore();
    g.save(); roundRect(g, tx, ty, tw, th, 26 * k); g.clip();
    const s = Math.max(tw / tro.width, th / tro.height); g.drawImage(tro, tx + (tw - tro.width * s) / 2, ty + (th - tro.height * s) / 2, tro.width * s, tro.height * s);
    g.restore(); g.strokeStyle = acc; g.lineWidth = 4 * k; roundRect(g, tx, ty, tw, th, 26 * k); g.stroke();
  }
  // jugadors (usuari + company)
  if (!o.mini) {
    const ids = o.ids || [E.USER_ID, E.S.partner].filter(Boolean);
    const imgs = await Promise.all(ids.map(id => loadImg(E.photoURL(id))));
    imgs.forEach((im, i) => {
      if (!im) return; const left = i === 0;
      const ph = 520 * k, pw = ph * im.width / im.height, px = left ? -30 * k : W - pw + 30 * k, py = H - ph - 230 * k;
      g.save(); g.shadowColor = "rgba(0,0,0,.7)"; g.shadowBlur = 30 * k;
      if (ids[i] === E.USER_ID && !E.userIsCut()) { roundRect(g, px + 60 * k, py + 90 * k, pw * 0.82, ph * 0.82, 30 * k); g.clip(); g.drawImage(im, px + 60 * k, py + 90 * k, pw * 0.82, ph * 0.82); }
      else g.drawImage(im, px, py, pw, ph);
      g.restore();
    });
  }
  // peu
  const fy = H - (o.mini ? 120 : 210) * k;
  const fg = g.createLinearGradient(0, fy - 60 * k, 0, H); fg.addColorStop(0, "rgba(0,0,0,0)"); fg.addColorStop(0.35, "rgba(0,0,0,.65)"); fg.addColorStop(1, "rgba(0,0,0,.9)");
  g.fillStyle = fg; g.fillRect(0, fy - 60 * k, W, H);
  g.fillStyle = "#fff"; g.textAlign = "center";
  g.font = `${(o.mini ? 120 : 96) * k}px "Bebas Neue"`; fitText(g, t.name.toUpperCase(), W / 2, fy + 60 * k, W - 60 * k);
  if (!o.mini) {
    g.fillStyle = acc; g.font = `700 ${34 * k}px "Barlow Condensed"`;
    g.fillText(`${dRange(t.startD, t.endD).toUpperCase()}  |  ${t.venue.toUpperCase()}`, W / 2, fy + 112 * k);
    g.fillStyle = "rgba(255,255,255,.8)"; g.font = `600 ${24 * k}px "Barlow Condensed"`; g.fillText(`${t.city.toUpperCase()} · ${COUNTRIES[t.country]?.n.toUpperCase() || ""}`, W / 2, fy + 150 * k);
    if (o.label) { g.fillStyle = "#fff"; g.font = `${70 * k}px "Bebas Neue"`; g.fillText(o.label, W / 2, ty + th + 80 * k); }
  }
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function fitText(g, txt, x, y, maxW) { let size = parseFloat(g.font.match(/(\d+(\.\d+)?)px/)[1]); while (g.measureText(txt).width > maxW && size > 10) { size -= 2; g.font = g.font.replace(/(\d+(\.\d+)?)px/, size + "px"); } g.fillText(txt, x, y); }
function downloadCanvas(cv, name) { cv.toBlob(b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, "image/png"); }

// ───────── globus ─────────
let globe = null, globeCv = null;
function globeScreen() {
  hubVisible(false); setMode("globe");
  const cal = E.calendar();
  const n = show(el(`<div class="overlay" style="background:radial-gradient(ellipse at 40% 40%,rgba(14,60,140,.55),rgba(2,5,14,.96) 70%)">
    <div class="ov-head"><button class="back" id="gBack">←</button><h2>Circuit ${E.S.season}</h2><span class="pill">${cal.filter(t => t.state === "played").length} jugats</span></div>
    <div class="globe-wrap"><div id="globeSlot" style="flex:1;display:flex;min-height:0"></div>
      <div class="globe-legend"><span class="pill Major">Major</span><span class="pill P1">P1</span><span class="pill P2">P2</span><span class="pill Finals">Finals</span></div>
      <div class="t-list">${cal.map(t => `<button class="t-item ${t.state}" data-i="${t.idx}"><div class="d"><b>${t.startD.getDate()}</b>${MONTHS[t.startD.getMonth()]}</div><div class="n"><b>${esc(t.name)}</b><span>${flag(t.country)} ${esc(t.city)} · ${t.state === "locked" ? "🔒 " : t.state === "next" ? "▶ " : t.state === "played" ? "✔ " : t.state === "done" ? "· simulat " : ""}${CATN[t.cat]}</span></div></button>`).join("")}</div>
    </div><div id="gDetail"></div></div>`));
  $("#gBack", n).onclick = () => { globe?.stop(); goHub(); };
  if (!globeCv) { globeCv = document.createElement("canvas"); globeCv.id = "globeCanvas"; }
  $("#globeSlot", n).append(globeCv);
  if (!globe) globe = new Globe(globeCv, (t) => globe._pick && globe._pick(t)); else globe.start();
  globe._pick = (t) => pickT(t);
  globe.setTournaments(cal);
  requestAnimationFrame(() => globe.resize());
  const nx = cal.find(t => t.state === "next") || cal[E.S.calIndex] || cal[0];
  globe.focus(nx.lat, nx.lon);
  $$(".t-item", n).forEach(b => b.onclick = () => pickT(cal[+b.dataset.i]));
  function pickT(t) {
    globe.focus(t.lat, t.lon);
    const st = t.state;
    const champ = E.S.played[t.id + E.S.season]?.champion;
    const d = $("#gDetail", n);
    d.innerHTML = `<div class="t-detail card"><div style="width:110px;flex:none"><canvas width="300" height="400" style="width:100%;border-radius:10px" id="gPoster"></canvas></div>
      <div style="flex:1;min-width:0"><div class="row"><span class="pill ${t.cat}">${CATN[t.cat]}</span>${t.confirmed ? `<span class="pill">Data oficial</span>` : `<span class="pill">Data prevista</span>`}</div>
      <div class="title-l" style="margin:6px 0 2px">${esc(t.name)}</div><div class="mut small">${flag(t.country)} ${esc(t.venue)}, ${esc(t.city)} · ${dRange(t.startD, t.endD)}</div>
      <div class="small" style="margin:6px 0">Punts al campió: <b>${E.fmt(POINTS[t.cat].W)}</b> · Inscripció: ${vib(ENTRY_FEE[t.cat])}</div>
      ${champ ? `<div class="small">🏆 Campions: <b>${pairName(champ)}</b></div>` : ""}
      ${st === "locked" ? `<div class="small" style="color:#ffb3c1">🔒 ${esc(E.unlockInfo(t).why)}</div>` : ""}
      <div class="row" style="margin-top:8px">${st === "next" || st === "open" ? `<button class="btn sm" id="gGo">${st === "open" ? "Saltar-hi i inscriure's" : "Inscriure's"}</button>` : ""}<button class="btn ghost sm" id="gClose">Tancar</button></div></div></div>`;
    drawPoster($("#gPoster", d), t, { mini: true });
    $("#gClose", d).onclick = () => d.innerHTML = "";
    const go = $("#gGo", d); if (go) go.onclick = () => { globe.stop(); tournamentDetail(t); };
  }
}

// ───────── fitxa del torneig ─────────
async function tournamentDetail(t) {
  hubVisible(false);
  const S = E.S;
  const cal = E.calendar(); t = cal[t.idx];
  if (S.current) { resumeTournament(); return; }
  const info = E.unlockInfo(t);
  const n = show(el(`<div class="overlay fip-bg"><div class="ov-head"><button class="back" id="tBack">←</button><h2>${esc(t.name)}</h2></div>
    <div class="ov-body"><div class="split">
      <div class="poster"><canvas id="tPoster" width="900" height="1200"></canvas></div>
      <div class="card">
        <div class="row"><span class="pill ${t.cat}">${CATN[t.cat]}</span><span class="pill">${t.confirmed ? "Dates oficials" : "Dates previstes"}</span></div>
        <p class="small">${flag(t.country)} <b>${esc(t.venue)}</b>, ${esc(t.city)}<br>${dRange(t.startD, t.endD)}</p>
        <table class="t small"><tr><th>Ronda</th><th>Punts FIP</th></tr>${Object.entries(POINTS[t.cat]).map(([k, v]) => `<tr><td>${k === "W" ? "Campió" : k === "F" ? "Finalista" : k === "Q" ? "Prèvia" : (ROUND_NAMES[k] || k)}</td><td>${E.fmt(v)}</td></tr>`).join("")}</table>
        <p class="small">Inscripció: ${vib(ENTRY_FEE[t.cat])} · Tens ${vib(S.vibores)}</p>
        ${t.idx > S.calIndex ? `<p class="note">⏩ Es simularan ${t.idx - S.calIndex} torneig(s) previ(s) sense tu.</p>` : ""}
        ${!info.ok ? `<p style="color:#ffb3c1">🔒 ${esc(info.why)}</p>` : ""}
        <div class="row"><button class="btn gold" id="tGo" ${!info.ok || t.idx < S.calIndex ? "disabled" : ""}>Triar company i inscriure's</button><button class="btn ghost sm" id="tDl">Descarregar cartell</button></div>
        ${!info.ok && t.idx === S.calIndex ? `<button class="btn ghost sm" id="tSkip" style="margin-top:8px">Simular aquest torneig</button>` : ""}
      </div></div></div></div>`));
  drawPoster($("#tPoster", n), t, {});
  $("#tBack", n).onclick = goHub;
  $("#tDl", n).onclick = () => downloadCanvas($("#tPoster", n), `cartell-${t.id}.png`);
  const sk = $("#tSkip", n); if (sk) sk.onclick = () => { E.advanceTo(t.idx + 1); afterEvents(); toast(`Simulat: ${esc(t.name)}`); goHub(); };
  $("#tGo", n).onclick = () => {
    const st = E.pendingSteal(); if (st) { toast(`Abans, parla amb ${esc(E.player(st.from).name)}: té una oferta i s'ho està pensant`); chatScreen(st.id); return; }
    if (S.vibores < ENTRY_FEE[t.cat] && t.cat !== "P2") { toast(`No tens prou ${E.CURRENCY}`); return; }
    if (S.vibores < ENTRY_FEE[t.cat]) toast("Beca de la federació: inscripció gratuïta al P2");
    if (t.idx > S.calIndex) { const sims = E.advanceTo(t.idx); afterEvents(); sims.slice(-2).forEach(s => s.champ && toast(`${esc(s.t.name)}: guanyen ${pairName(s.champ)}`)); }
    partnerScreen("entry", E.calendar()[t.idx]);
  };
}

// ───────── companys ─────────
function partnerScreen(mode, t) {
  hubVisible(false);
  const S = E.S;
  const ids = E.availablePartners().sort((a, b) => E.pts(b) - E.pts(a));
  const need = S.profile.side === "D" ? "revés" : "drive";
  const n = show(el(`<div class="overlay fip-bg"><div class="ov-head">${mode === "first" ? "" : `<button class="back" id="pBack">←</button>`}<h2>${mode === "first" ? "Tria el teu primer company" : mode === "entry" ? "Inscripció · " + esc(t.name) : "Companys"}</h2></div>
    <div class="ov-body">
      <p class="small mut" style="margin-top:0">Jugues de <b>${S.profile.side === "D" ? "drive" : "revés"}</b>: només pots fitxar jugadors de <b>${need}</b>. Per desbloquejar els millors necessites ${E.CURRENCY}, nivell de coneixement, punts FIP i reputació. Tens ${vib(S.vibores)} · Nivell <b>${E.level()}</b> · Reputació <b>${Math.round(S.rep)}</b> · <b>${E.fmt(E.userPoints())}</b> pts FIP.</p>
      <input class="i search" id="pSearch" placeholder="Cerca jugador…" style="margin:0 0 10px">
      <div class="pgrid" id="pGrid"></div></div></div>`));
  if ($("#pBack", n)) $("#pBack", n).onclick = goHub;
  const grid = $("#pGrid", n);
  const render = (q = "") => {
    grid.innerHTML = "";
    for (const id of ids) {
      const p = E.player(id); if (q && !p.name.toLowerCase().includes(q)) continue;
      const unlocked = S.unlocked.includes(id); const cu = E.canUnlock(id);
      const pr = E.pairOf(id); const mate = pr ? E.player(pr.d === id ? pr.r : pr.d) : null;
      const card = el(`<button class="pc ${unlocked ? "" : "lock"} ${S.partner === id ? "sel" : ""}"><div class="rkb">#${E.playerRank(id)}</div>${unlocked ? "" : `<div class="lockb">🔒</div>`}
        <div class="pimg">${cutout(id, 'loading="lazy"')}</div><div class="pb"><b>${esc(p.name)}</b><small>${flag(p.c)} ${p.c} · ${E.fmt(E.pts(id))} pts${p.nick ? " · <i>" + esc(p.nick) + "</i>" : ""}</small>
        <small>${S.partner === id ? "⭐ El teu company" : mate ? "Juga amb " + esc(mate.sur) : "Sense parella"}</small>
        ${unlocked ? "" : `<div class="req">${cu.req.cost ? "◆ " + E.fmt(cu.req.cost) + " · " : ""}Nv ${cu.req.level}${cu.req.fip ? " · " + E.fmt(cu.req.fip) + " FIP" : ""}${cu.req.rep ? " · Rep " + cu.req.rep : ""}${cu.ok ? " · <b style='color:#9ff0c0'>Disponible</b>" : ""}</div>`}</div></button>`);
      card.onclick = () => choose(id);
      grid.append(card);
    }
  };
  render();
  $("#pSearch", n).oninput = (e) => render(e.target.value.toLowerCase());
  async function choose(id) {
    if (!S.unlocked.includes(id)) {
      const cu = E.canUnlock(id);
      if (!cu.ok) { toast(`🔒 Et falta: ${cu.miss.join(", ")}`); return; }
      const ok = await confirmBox("Fitxar " + esc(E.player(id).name) + "?", `Costa ${E.fmt(cu.req.cost)} ${E.CURRENCY}. Quedarà desbloquejat per sempre.`, "Fitxar");
      if (!ok) return; E.unlockPartner(id); toast("Company desbloquejat!");
    }
    if (mode === "entry") {
      if (S.partner !== id) { const log = E.setPartner(id); E.pushEvent({ type: "user_pair", who: id, log }); News.flush(); await marketModal(log); }
      registerTournament(t);
    } else {
      if (S.partner !== id) { const log = E.setPartner(id); E.pushEvent({ type: "user_pair", who: id, log }); News.flush(); await marketModal(log); }
      if (mode === "first") goHub(); else partnerScreen(mode, t);
    }
  }
}
function marketModal(log) {
  return new Promise(res => {
    const lines = log.filter(x => x.type !== "break").slice(0, 6).map(x => x.type === "pair" ? `<div class="urow">${avatar(x.who)}<div style="flex:1"><b>${esc(E.player(x.who).name)}</b> queda sol → s'uneix a <b>${esc(E.player(x.with).name)}</b><div class="note">${esc(x.reason)}</div></div>${avatar(x.with)}</div>` : `<div class="urow">${avatar(x.who)}<div><b>${esc(E.player(x.who).name)}</b> es queda sense parella aquest torneig</div></div>`).join("");
    const brk = log.find(x => x.type === "break");
    const n = el(`<div class="overlay res" style="z-index:60"><div class="card" style="text-align:left"><div class="kicker">Mercat de parelles</div><div class="title-l">${brk ? `Es trenca ${esc(E.player(brk.from).sur)} / ${esc(E.player(brk.who).sur)}` : "Nova parella"}</div>
      <p class="small mut">Ara jugues amb <b>${esc(E.player(E.S.partner).name)}</b>. El quadre es reorganitza prioritzant amistat/historial, edat (veterania + joventut) i rànquing.</p>
      <div class="ulist">${lines || "<p class='mut'>Cap moviment més.</p>"}</div><button class="btn block" style="margin-top:12px">Entesos</button></div></div>`);
    n.querySelector("button").onclick = () => { n.remove(); res(); };
    $("#app").append(n);
  });
}

// ───────── torneig ─────────
let CUR = null; // { t, dr }
function registerTournament(t) {
  const S = E.S;
  S.vibores = Math.max(0, S.vibores - ENTRY_FEE[t.cat]);
  const dr = E.buildDraw(t);
  const userInQ = dr.previa.find(m => m.a?.user || m.b?.user);
  if (!userInQ) { simPrevia(dr); E.placeMainDraw(dr); }
  dr.phase = userInQ ? "Q" : "main";
  S.current = { tid: t.id, dr, stats: { c: 0, w: 0, b: 0 }, startXp: S.xp, startV: S.vibores };
  E.save();
  CUR = { t, dr };
  toast(dr.wildcard ? "Entres a la prèvia amb una wild card!" : userInQ ? "Has d'aconseguir el bitllet a la prèvia" : "Entrada directa al quadre!");
  drawScreen();
}
function simPrevia(dr) {
  for (const m of dr.previa) { if (m.res) continue; if (m.a?.user || m.b?.user) continue; m.res = E.simMatch(m.a, m.b); }
  dr.qualified = dr.previa.map(m => m.res?.w).filter(Boolean);
}
function resumeTournament() {
  const S = E.S; const t = E.calendar().find(x => x.id === S.current.tid);
  CUR = { t, dr: S.current.dr }; hubVisible(false); drawScreen();
}
function currentUserMatch() {
  const dr = CUR.dr;
  if (dr.phase === "Q") return { m: dr.previa.find(m => (m.a?.user || m.b?.user) && !m.res), key: "Q", ri: -1 };
  // avança rondes on l'usuari no juga (exempt)
  for (let guard = 0; guard < 8; guard++) {
    const ri = dr.rounds.length - 1;
    const m = dr.rounds[ri].find(x => (x.a?.user || x.b?.user));
    if (m && !m.res && m.a && m.b) return { m, key: dr.roundKeys[ri], ri };
    if (m && !m.res && (!m.a || !m.b)) m.res = { w: m.a || m.b, l: null, score: "Exempt" };
    E.simRound(dr, ri);
    if (!E.nextRound(dr)) return null;
  }
  return null;
}
function drawScreen() {
  hubVisible(false); setMode("hub");
  const { t, dr } = CUR;
  const um = currentUserMatch();
  E.save();
  const cols = [];
  if (dr.phase === "Q" || (dr.previa.length && dr.rounds.length <= 1)) cols.push({ title: "Prèvia", matches: dr.previa });
  const startR = Math.max(0, dr.rounds.length - 3);
  dr.rounds.forEach((r, i) => { if (i >= startR) cols.push({ title: ROUND_NAMES[dr.roundKeys[i]] || dr.roundKeys[i], matches: r }); });
  const line = (e, res, m) => {
    if (!e) return `<div class="dl l"><span class="nm">${m && m.res ? "BYE" : "—"}</span></div>`;
    const isW = res && res.w && res.w.d === e.d && res.w.r === e.r; const isL = res && res.l && res.l.d === e.d && res.l.r === e.r;
    return `<div class="dl ${e.user ? "u" : ""} ${isW ? "w" : ""} ${isL ? "l" : ""}"><span class="fl">${flag(E.player(e.d).c)}${flag(E.player(e.r).c)}</span><span class="nm">${pairName(e)}</span>${e.seed ? `<span class="sd">(${e.seed})</span>` : ""}${isW && res.score ? `<span class="sc">${esc(res.score)}</span>` : ""}</div>`;
  };
  const n = show(el(`<div class="overlay burg-bg"><div class="ov-head"><button class="back" id="dBack">←</button><div style="flex:1;text-align:center"><div class="kicker" style="color:#ffb8cf">${esc(t.name)}</div><h1 class="official">OFFICIAL DRAW</h1><div class="small mut">${dRange(t.startD, t.endD)} | ${esc(t.venue).toUpperCase()}</div></div><div style="width:40px"></div></div>
    <div class="draw-wrap"><div class="draw">${cols.map(c => `<div class="rcol"><h4>${c.title}</h4>${c.matches.map(m => `<div class="dm ${(m.a?.user || m.b?.user) ? "mine" : ""}">${line(m.a, m.res, m)}${line(m.b, m.res, m)}</div>`).join("")}</div>`).join("")}</div></div>
    <div class="draw-foot">${um ? `<button class="btn gold" id="dPlay">Jugar ${esc(um.key === "Q" ? "la prèvia" : (ROUND_NAMES[um.key] || um.key).toLowerCase())}</button>` : `<button class="btn" id="dEnd">Veure resultat</button>`}<button class="btn ghost sm" id="dLeave">Sortir</button></div></div>`));
  $("#dBack", n).onclick = goHub; $("#dLeave", n).onclick = goHub;
  // situa el scroll al partit de l'usuari
  requestAnimationFrame(() => { const mine = $(".dm.mine", n); if (mine) mine.scrollIntoView({ block: "center", inline: "center" }); });
  if (um) $("#dPlay", n).onclick = () => f2fScreen(um);
  else $("#dEnd", n).onclick = () => endTournament(false, lostRound(dr));
}

// ───────── presentació F2F ─────────
function f2fScreen(um, opts = {}) {
  const { m, key } = um;
  const me = m.a?.user ? m.a : m.b, riv = m.a?.user ? m.b : m.a;
  const t = opts.t || CUR?.t;
  setMode("present");
  const vk = E.pairKey(E.pairKey(riv.d, riv.r), "u");
  const vh = E.S.vsHist[vk] || { w: 0, l: 0 };
  const ph = E.S.partnerHist[E.S.partner] || { mp: 0, mw: 0, titles: 0 };
  const rk = E.pairRankIdx(riv); const nick = E.pairNick(riv);
  const plRow = (id) => { const p = E.player(id); return `<div class="pl">${avatar(id)}<div>${esc(p.name)}<small>${flag(p.c)} ${id === E.USER_ID ? (E.userPoints() ? "#" + E.playerRank(id) : "Debutant") : "#" + E.playerRank(id)}${p.nick ? " · " + esc(p.nick) : ""}</small></div></div>`; };
  const n = show(el(`<div class="overlay h2h-bg f2f">
    <div class="f2f-top"><div class="round">${esc(t ? t.name : "Partit ràpid")} · ${esc(ROUND_NAMES[key] || key || "Exhibició")}</div><h2 class="official" style="font-size:40px">FIP HEAD2HEAD</h2></div>
    <div class="f2f-mid">
      <div class="team left"><div class="phs">${cutout(me.d)}${cutout(me.r)}</div>
        <div class="pairbox"><h5>${E.S.profile.nick ? "«" + esc(E.S.profile.nick) + "»" : "LA TEVA PARELLA"}</h5>${plRow(me.d)}${plRow(me.r)}<div class="tog">Junts: ${ph.mp} partits · ${ph.mw} guanyats · ${ph.titles} títols</div></div></div>
      <div class="vs"><small>PARTITS GUANYATS</small><b>${vh.w}-${vh.l}</b><small>${vh.w + vh.l} JUGATS</small></div>
      <div class="team right"><div class="phs">${cutout(riv.d)}${cutout(riv.r)}</div>
        <div class="pairbox"><h5>${nick ? esc(nick.nick) + (nick.real ? " ✦" : "") : "PARELLA RIVAL"}</h5>${plRow(riv.d)}${plRow(riv.r)}<div class="tog">Parella #${rk || "—"} · ${E.fmt(E.pairPoints(riv))} pts${riv.seed ? " · Cap de sèrie " + riv.seed : ""}</div></div></div>
    </div>
    <div class="f2f-bot"><div class="small" style="text-align:center;opacity:.9">Dificultat de les preguntes: ${"★".repeat(Math.round(E.rivalLevel(riv)))}${"☆".repeat(5 - Math.round(E.rivalLevel(riv)))} · ${E.FORMATS[E.S.settings.format].label}${nick && nick.real ? " · ✦ sobrenom real" : ""}</div>
      <div class="row" style="justify-content:center"><button class="btn gold" id="fGo">Començar el partit</button><button class="btn ghost sm" id="fDl">Descarregar F2F</button><button class="btn ghost sm" id="fBack">Enrere</button></div></div></div>`));
  music("main");
  $("#fGo", n).onclick = () => matchScreen(um, opts);
  $("#fBack", n).onclick = () => opts.quick ? goHub() : drawScreen();
  $("#fDl", n).onclick = () => f2fPoster(me, riv, t, key);
}
async function f2fPoster(me, riv, t, key) {
  const cv = document.createElement("canvas"); cv.width = 1080; cv.height = 1350; const g = cv.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 1080, 1350); gr.addColorStop(0, "#0a7cc4"); gr.addColorStop(0.45, "#0b3f86"); gr.addColorStop(1, "#6a3aa0"); g.fillStyle = gr; g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = "#fff"; g.textAlign = "center"; g.font = '64px "Bebas Neue"'; g.fillText("FACE TO FACE", 540, 110);
  g.font = '700 34px "Barlow Condensed"'; g.fillStyle = "#cfe9ff"; g.fillText(`${(t ? t.name : "Exhibició").toUpperCase()} · ${(ROUND_NAMES[key] || "").toUpperCase()}`, 540, 158);
  const ids = [me.d, me.r, riv.d, riv.r]; const ims = await Promise.all(ids.map(id => loadImg(E.photoURL(id))));
  ims.forEach((im, i) => { if (!im) return; const h = 640, w = h * im.width / im.height; const x = [40, 250, 600, 810][i], y = 300;
    g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 30;
    if (ids[i] === E.USER_ID && !E.userIsCut()) { roundRect(g, x, y + 120, 250, 330, 24); g.clip(); g.drawImage(im, x, y + 120, 250, 330); } else g.drawImage(im, x + 115 - w / 2, y, w, h);
    g.restore(); });
  g.beginPath(); g.arc(540, 620, 110, 0, 7); g.fillStyle = "#062a58"; g.fill(); g.lineWidth = 12; g.strokeStyle = "#2aa8ff"; g.stroke();
  g.fillStyle = "#fff"; g.font = '120px "Bebas Neue"'; g.fillText("VS", 540, 662);
  const box = (x, pair) => { g.fillStyle = "#fff"; g.fillRect(x, 980, 470, 70); g.fillStyle = "#062a58"; g.font = '48px "Bebas Neue"'; g.fillText(pairName(pair).replace(/&amp;/g, "&"), x + 235, 1033);
    [pair.d, pair.r].forEach((id, j) => { g.fillStyle = j ? "#082c5c" : "#0a3a78"; g.fillRect(x, 1050 + j * 70, 470, 70); g.fillStyle = "#fff"; g.font = '700 32px "Barlow Condensed"'; g.fillText(`${E.player(id).name.toUpperCase()}  ${E.player(id).c}`, x + 235, 1098 + j * 70); }); };
  box(40, me); box(570, riv);
  g.fillStyle = "#fff"; g.font = '40px "Bebas Neue"'; g.fillText("✦ STAR POINT TOUR", 540, 1300);
  downloadCanvas(cv, "f2f.png");
}

// ───────── partit ─────────
function matchScreen(um, opts = {}) {
  const { m, key } = um; const S = E.S;
  const me = m.a?.user ? m.a : m.b, riv = m.a?.user ? m.b : m.a;
  const t = opts.t || CUR?.t;
  const score = new E.Score(S.settings.format);
  let lvl = E.rivalLevel(riv) + (key === "F" ? 0.3 : key === "SF" ? 0.15 : 0);
  if (opts.exam) lvl = 3;
  const ms = { c: 0, w: 0, b: 0, n: 0, lets: 0, starW: 0, starL: 0, games: [0, 0], log: [] };
  let q = null, lastUnit = null, answered = false, timerI = null, server = 0;
  setMode("match"); showPlayers(true);
  setFaces([me.d, me.r, riv.d, riv.r].map(id => E.photoURL(id)));
  const n = show(el(`<div class="overlay clear"><div class="hud">
    <div class="scoreboard"><div class="sb-row me" id="sbA"></div><div class="sb-row" id="sbB"></div><div class="sb-sub" id="sbSub"></div></div>
    <button class="quit" id="mQuit" title="Abandonar">✕</button>
    <div class="qwrap" id="qWrap"></div></div></div>`));
  $("#mQuit", n).onclick = async () => { if (await confirmBox("Abandonar el partit?", "Es comptarà com a derrota (retirada).", "Abandonar")) finish(1, true); };
  const nameCell = (pair, isMe) => `<div class="sb-name"><span class="n1">${esc(E.player(pair.d).sur)}</span><span class="n2">/ ${esc(E.player(pair.r).sur)}</span><span class="srv ${(server === 0) === isMe ? "on" : ""}"></span></div>`;
  function renderSB(flashRow) {
    const rows = [[me, 0, "#sbA"], [riv, 1, "#sbB"]];
    for (const [pair, i, sel] of rows) {
      const setsHtml = score.sets.map((s, si) => `<div class="sb-g ${si === score.sets.length - 1 && !score.done ? "cur" : ""}">${s[i]}</div>`).join("");
      $(sel, n).innerHTML = nameCell(pair, i === 0) + setsHtml + (score.done ? "" : `<div class="sb-p ${score.star ? "star" : ""}">${score.ptsLabel(i)}</div>`);
      if (flashRow === i) { $(sel, n).classList.remove("sb-flash"); void $(sel, n).offsetWidth; $(sel, n).classList.add("sb-flash"); }
    }
    const g = E.examGrade(ms.c, ms.w, ms.n);
    $("#sbSub", n).innerHTML = `<span>${esc(ROUND_NAMES[key] || key || "Exhibició")}</span><span>Nota examen ${ms.n ? g.toFixed(1) : "—"}</span>${score.tb ? "<span>TIE-BREAK</span>" : ""}${score.star ? "<span style='color:#ffd77a'>★ STAR POINT</span>" : score.deuces ? `<span>Iguals ${score.deuces}/3</span>` : ""}`;
  }
  function banner(txt, cls = "") { const b = el(`<div class="banner ${cls}">${txt}</div>`); n.append(b); setTimeout(() => b.remove(), 1700); }
  function nextQ() {
    answered = false;
    const star = score.star;
    q = E.pickQuestion(lvl, { star, unit: star ? lastUnit : null });
    lastUnit = q.u;
    const dots = Math.round(q.d);
    const w = $("#qWrap", n);
    w.innerHTML = `${S.settings.timer ? `<div class="timer"><i id="tBar"></i></div>` : ""}<div class="qcard ${star ? "star" : ""}">
      <div class="qmeta"><span>${star ? "★ STAR POINT · " : ""}${q.u} · ${esc(E.UNITS[q.u])}</span><span class="dots">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= dots ? "on" : ""}"></i>`).join("")}</span></div>
      <div class="qtext">${gloss(q.q, q)}</div>
      <div class="opts">${q.opts.map((o, i) => `<button class="opt" data-i="${i}"><span class="k">${"ABCD"[i]}</span><span>${gloss(o, q)}</span></button>`).join("")}</div>
      <div id="qFoot"></div></div>
      <div class="qactions"><button class="btn ghost sm" id="qBlank" ${ms.lets >= 2 ? "disabled" : ""}>En blanc (${2 - ms.lets})</button><span class="small" style="text-shadow:0 1px 4px #000">✓ ${ms.c} · ✗ ${ms.w} · ○ ${ms.b}</span></div>`;
    $$(".opt", w).forEach(b => b.onclick = () => answer(+b.dataset.i));
    $("#qBlank", w).onclick = () => answer(-1);
    if (S.settings.timer) {
      const T = S.settings.timer * 1000, t0 = performance.now();
      clearInterval(timerI);
      timerI = setInterval(() => { const k = 1 - (performance.now() - t0) / T; const bar = $("#tBar", n); if (bar) bar.style.transform = `scaleX(${Math.max(0, k)})`; if (k <= 0) { clearInterval(timerI); if (!answered) answer(-2); } }, 100);
    }
  }
  function answer(i) {
    if (answered) return; answered = true; clearInterval(timerI);
    const w = $("#qWrap", n);
    const outcome = i === -1 ? "b" : i === q.correct ? "c" : "w";
    E.recordAnswer(q, outcome); ms.n++; ms[outcome]++;
    if (outcome === "b") {
      ms.lets++;
      $$(".opt", w).forEach((b, j) => { b.classList.add(j === q.correct ? "ok" : "dim"); b.disabled = true; });
      $(".opts", w).classList.add("hidden");
      $("#qFoot", w).innerHTML = `${explainHTML(q, -1, "b")}<button class="btn block sm" style="margin-top:8px" id="qNext">Següent pregunta</button>`;
      $("#qNext", w).onclick = nextQ; renderSB(); return;
    }
    $$(".opt", w).forEach((b, j) => { b.disabled = true; if (j === q.correct) b.classList.add("ok"); else if (j === i) b.classList.add("bad"); else b.classList.add("dim"); });
    const who = outcome === "c" ? 0 : 1;
    const wasStar = score.star;
    const ev = score.point(who);
    playPoint(who);
    if (wasStar) { if (who === 0) { ms.starW++; S.stats.starWon++; } else { ms.starL++; S.stats.starLost++; } }
    renderSB(who);
    if (ev.match !== undefined) banner(who === 0 ? "PARTIT!" : "PARTIT PERDUT", who === 0 ? "" : "bad");
    else if (ev.set !== undefined) banner(who === 0 ? "SET!" : "SET RIVAL", who === 0 ? "" : "bad");
    else if (ev.game !== undefined) { ms.games[who]++; server = 1 - server; ms.lets = 0; banner(ev.starPoint ? (who === 0 ? "★ STAR POINT GUANYAT" : "★ STAR POINT PERDUT") : who === 0 ? "JOC!" : "JOC RIVAL", ev.starPoint ? "star" : who === 0 ? "" : "bad"); }
    else if (ev.starNext) banner("★ STAR POINT", "star");
    else if (ev.tiebreak) banner("TIE-BREAK");
    else if (ev.deuce) banner(`IGUALS · ${ev.deuce}/3`);
    const done = score.done;
    $(".opts", w).classList.add("hidden");
    $("#qFoot", w).innerHTML = `${explainHTML(q, i, outcome)}<button class="btn block sm" style="margin-top:8px" id="qNext">${done ? "Veure resultat" : "Continuar"}</button>`;
    $(".qcard", w).scrollTop = 0; $(".qcard", w).classList.add("answered");
    $("#qNext", w).onclick = () => done ? finish(score.winner) : nextQ();
    if (outcome === "c" && !done) setTimeout(() => { if (answered && $("#qNext", n)) { /* auto */ } }, 0);
    E.save();
  }
  function finish(winner, retired = false) {
    clearInterval(timerI); showPlayers(false);
    const won = winner === 0;
    const scoreStr = score.sets.map(s => `${s[0]}-${s[1]}`).join(" ") + (retired ? " ret." : "");
    afterMatch({ um, me, riv, won, scoreStr, ms, t, opts });
  }
  renderSB(); nextQ();
}

function afterMatch({ um, me, riv, won, scoreStr, ms, t, opts }) {
  const S = E.S;
  const grade = E.examGrade(ms.c, ms.w, ms.n);
  // historial
  const vk = E.pairKey(E.pairKey(riv.d, riv.r), "u");
  const vh = S.vsHist[vk] = S.vsHist[vk] || { w: 0, l: 0 }; won ? vh.w++ : vh.l++;
  if (!opts.quick) { won ? S.stats.mw++ : S.stats.ml++; const ph = S.partnerHist[S.partner] = S.partnerHist[S.partner] || { mp: 0, mw: 0, titles: 0, tourn: 0 }; ph.mp++; if (won) ph.mw++; }
  const roundIdx = um.ri ?? 0;
  let money = E.matchReward(opts.quick ? null : t, Math.max(0, roundIdx), won, grade);
  if (opts.quick) { const cut = Math.round(money * 0.6); S.vibores -= cut; money -= cut; } // a l'exhibició es guanya menys
  // resultat al quadre
  if (!opts.quick) { try { News.chronicle({ t, roundKey: um.key, me, riv, won, scoreStr, ms }); } catch (e) { console.warn(e); } }
  if (!opts.quick) {
    const res = { w: won ? me : riv, l: won ? riv : me, score: won ? scoreStr : scoreStr.split(" ").map(s => s.split("-").reverse().join("-")).join(" ") };
    um.m.res = res;
    if (CUR.dr.phase === "Q") {
      simPrevia(CUR.dr);
      if (won) { CUR.dr.phase = "main"; E.placeMainDraw(CUR.dr); }
    }
    S.current.dr = CUR.dr;
  }
  E.save(); renderChip();
  const n = show(el(`<div class="overlay res"><div class="card">
    <div class="kicker">${esc(opts.quick ? "Exhibició" : t.name)} · ${esc(ROUND_NAMES[um.key] || um.key || "")}</div>
    <div class="title-xl" style="color:${won ? "var(--ok)" : "var(--bad)"}">${won ? "VICTÒRIA" : "DERROTA"}</div>
    <div class="big-score">${esc(scoreStr)}</div>
    <div class="mut small">${pairName(me)} vs ${pairName(riv)}</div>
    <div class="kv"><div class="stat"><b style="color:var(--ok)">${ms.c}</b><span>Encerts</span></div><div class="stat"><b style="color:var(--bad)">${ms.w}</b><span>Errades</span></div><div class="stat"><b>${ms.b}</b><span>En blanc</span></div><div class="stat"><b>${ms.starW}/${ms.starW + ms.starL}</b><span>Star points</span></div></div>
    <div>Nota si fos l'examen (−0,33 per errada): <span class="grade">${grade.toFixed(2)}<small>/10</small></span></div>
    <p class="small">+${E.fmt(Math.max(0, money))} ${E.CURRENCY} · Nivell ${E.level()} · Reputació ${Math.round(S.rep)}</p>
    <button class="btn block gold" id="rNext">Continuar</button></div></div>`));
  $("#rNext", n).onclick = () => {
    if (opts.quick) { goHub(); return; }
    if (!won) { endTournament(false, um.key); return; }
    // ha guanyat
    if (um.key === "F") { finalWin(); return; }
    if (CUR.dr.phase === "main" && um.key !== "Q") { E.simRound(CUR.dr, um.ri); E.nextRound(CUR.dr); }
    E.save(); drawScreen();
  };
}
function lostRound(dr) {
  for (let ri = 0; ri < dr.rounds.length; ri++) for (const m of dr.rounds[ri]) if (m.res?.l?.user) return dr.roundKeys[ri];
  return dr.previa.some(m => m.res?.l?.user) ? "Q" : (dr.roundKeys?.[0] || "Q");
}
function finishSim(dr) {
  // simula fins al final
  for (let guard = 0; guard < 10; guard++) { const ri = dr.rounds.length - 1; E.simRound(dr, ri); if (!E.nextRound(dr)) { E.simRound(dr, dr.rounds.length - 1); break; } }
}
function endTournament(champion, lostKey) {
  const S = E.S; const { t, dr } = CUR;
  if (dr.phase === "Q") { simPrevia(dr); E.placeMainDraw(dr); }
  finishSim(dr);
  const key = champion ? "W" : lostKey;
  const aw = E.awardUser(t, key, champion);
  const fin = dr.rounds.at(-1)[0];
  const champ = fin?.res?.w;
  S.log.unshift({ t: t.id, name: t.name, cat: t.cat, season: S.season, round: key, partner: S.partner, pts: aw.fip, champion: !!champion });
  const result = { round: key, champion: champ ? { d: champ.d, r: champ.r } : null };
  S.current = null;
  E.finishTournament(t, dr, result);
  CUR = null; afterEvents();
  const n = show(el(`<div class="overlay res"><div class="card"><div class="kicker">${esc(t.name)}</div>
    <div class="title-xl">${key === "Q" ? "Eliminat a la prèvia" : "Eliminat a " + esc((ROUND_NAMES[key] || key).toLowerCase())}</div>
    <p>+<b>${E.fmt(aw.fip)}</b> punts FIP · +${E.fmt(aw.money)} ${E.CURRENCY}</p>
    ${champ ? `<p class="small">🏆 Campions: <b>${pairName(champ)}</b></p>` : ""}
    <p class="small mut">Rànquing FIP: ${E.userPoints() ? "#" + E.playerRank(E.USER_ID) : "—"} (${E.fmt(E.userPoints())} pts) · Millor: ${E.S.bestRank < 999 ? "#" + E.S.bestRank : "—"}</p>
    <button class="btn block" id="eOk">Tornar al circuit</button></div></div>`));
  $("#eOk", n).onclick = goHub;
}
async function finalWin() {
  const S = E.S; const { t, dr } = CUR;
  finishSim(dr);
  const aw = E.awardUser(t, "W", true);
  S.log.unshift({ t: t.id, name: t.name, cat: t.cat, season: S.season, round: "W", partner: S.partner, pts: aw.fip, champion: true });
  const me = { d: S.profile.side === "D" ? E.USER_ID : S.partner, r: S.profile.side === "D" ? S.partner : E.USER_ID };
  S.current = null;
  E.finishTournament(t, dr, { round: "W", champion: me });
  CUR = null; afterEvents();
  trophyScreen(t, aw);
}
function trophyScreen(t, aw) {
  setMode("trophy");
  const S = E.S;
  const n = show(el(`<div class="overlay" style="background:none"><div class="trophy-stage"><div class="rays"></div>
    <div class="kicker" style="font-size:14px;z-index:2">${esc(t.name)} · ${S.season}</div>
    <div class="champs"><div class="c">${cutout(E.USER_ID)}</div><div class="trophy"><img src="assets/trophies/${t.trophy}.jpg" alt="Trofeu"></div><div class="c">${cutout(S.partner)}</div></div>
    <div class="champ-title">CAMPIONS!</div>
    <p style="z-index:2;text-align:center">+${E.fmt(aw.fip)} punts FIP · +${E.fmt(aw.money)} ${E.CURRENCY} · Títol núm. ${S.titles.length}</p>
    <div class="row" style="z-index:2;justify-content:center"><button class="btn gold" id="trOk">Continuar</button><button class="btn ghost sm" id="trDl">Cartell de campions</button></div>
    <div class="confetti" id="conf"></div></div></div>`));
  const conf = $("#conf", n); const cols = ["#ffd77a", "#2aa8ff", "#ffffff", "#ff3d7f", "#2fd479"];
  for (let i = 0; i < 120; i++) { const c = document.createElement("i"); c.style.left = Math.random() * 100 + "%"; c.style.background = cols[i % cols.length]; c.style.animationDuration = 2.5 + Math.random() * 3 + "s"; c.style.animationDelay = Math.random() * 2.5 + "s"; conf.append(c); }
  $("#trOk", n).onclick = goHub;
  $("#trDl", n).onclick = async () => { const cv = document.createElement("canvas"); cv.width = 900; cv.height = 1200; await drawPoster(cv, t, { label: "CAMPIONS " + S.season }); downloadCanvas(cv, `campions-${t.id}.png`); };
}

// ───────── rànquing ─────────
function rankingScreen(kind = "fip") {
  hubVisible(false);
  const list = E.rankingList(kind);
  const n = show(el(`<div class="overlay fip-bg"><div class="ov-head"><button class="back" id="rBack">←</button><h2>${kind === "race" ? "RACE " + E.S.season : kind === "pairs" ? "PARELLES" : "RÀNQUING FIP"}</h2><button class="btn ghost sm" id="rMe">On sóc?</button></div>
    <div class="tabs"><button data-k="fip" class="${kind === "fip" ? "on" : ""}">Masculí FIP</button><button data-k="race" class="${kind === "race" ? "on" : ""}">Race</button><button data-k="pairs" class="${kind === "pairs" ? "on" : ""}">Parelles</button></div>
    <div class="ov-body"><div class="rk-list" id="rkList"></div></div></div>`));
  $("#rBack", n).onclick = goHub;
  $$(".tabs button", n).forEach(b => b.onclick = () => rankingScreen(b.dataset.k));
  const box = $("#rkList", n);
  if (kind === "pairs") {
    const pairs = E.S.pairs.map(p => ({ p, v: E.pairPoints(p) }));
    if (E.S.partner) pairs.push({ p: { d: E.S.profile.side === "D" ? E.USER_ID : E.S.partner, r: E.S.profile.side === "D" ? E.S.partner : E.USER_ID, user: true }, v: E.userPoints() + E.pts(E.S.partner) });
    pairs.sort((a, b) => b.v - a.v);
    box.style.paddingTop = "0";
    box.innerHTML = pairs.map((x, i) => { const nk = E.pairNick(x.p); return `<div class="urow ${x.p.user ? "me" : ""}" style="${x.p.user ? "outline:2px solid var(--gold)" : ""}"><b style="font-family:var(--disp);font-size:26px;width:40px;text-align:center">${i + 1}</b>${avatar(x.p.d)}${avatar(x.p.r)}<div style="flex:1;min-width:0"><b style="font-family:var(--cond);font-size:15px">${pairName(x.p)}</b><div class="note">${nk ? esc(nk.nick) + (nk.real ? " ✦" : "") + " · " + nk.status : ""}</div></div><b>${E.fmt(x.v)}</b></div>`; }).join("");
    $("#rMe", n).onclick = () => $(".me", box)?.scrollIntoView({ block: "center" });
    return;
  }
  let shown = 0;
  const more = () => {
    const chunk = list.slice(shown, shown + 30); shown += chunk.length;
    for (const x of chunk) {
      const p = E.player(x.id); const me = x.id === E.USER_ID;
      const r = el(`<div class="rk ${me ? "me" : ""}" data-id="${x.id}"><div class="num ${x.rank > 99 ? "s" : ""}">${x.rank ?? "—"}</div><div class="ph">${me ? avatar(x.id) : cutout(x.id, 'loading="lazy"')}</div>
        <div class="info"><h3>${esc(p.name.toUpperCase())}</h3>${p.nick ? `<div class="nick">«${esc(p.nick)}»</div>` : ""}<div class="meta"><span>${flag(p.c)} ${p.c}</span><span class="pt">Punts<b>${E.fmt(x.pts)}</b></span></div></div></div>`);
      box.append(r);
    }
  };
  more();
  $(".ov-body", n).onscroll = (e) => { const b = e.target; if (b.scrollTop + b.clientHeight > b.scrollHeight - 400 && shown < list.length) more(); };
  $("#rMe", n).onclick = () => { while (!$(".rk.me", box) && shown < list.length) more(); $(".rk.me", box)?.scrollIntoView({ block: "center", behavior: "smooth" }); };
}

// ───────── perfil ─────────
function profileScreen() {
  hubVisible(false);
  const S = E.S; const st = S.stats;
  const acc = st.answered ? Math.round(st.correct / st.answered * 100) : 0;
  const units = Object.keys(E.UNITS).map(u => { const b = st.byUnit[u] || { c: 0, w: 0, b: 0 }; const tot = b.c + b.w + b.b; return { u, pct: tot ? Math.round(b.c / tot * 100) : 0, tot }; });
  const partners = Object.entries(S.partnerHist).sort((a, b) => b[1].mp - a[1].mp);
  const n = show(el(`<div class="overlay h2h-bg"><div class="ov-head"><button class="back" id="prBack">←</button><h2>EL MEU PERFIL</h2><button class="btn ghost sm" id="prEdit">Editar</button></div>
    <div class="ov-body">
      <div class="prof-head">${avatar(E.USER_ID)}<div><div class="title-xl">${esc(S.profile.name)}</div><div class="mut">${S.profile.nick ? "«" + esc(S.profile.nick) + "» · " : ""}${flag(S.profile.country)} ${COUNTRIES[S.profile.country]?.n || ""} · ${S.profile.side === "D" ? "Drive" : "Revés"}</div><div class="row" style="margin-top:6px"><span class="pill">${E.repLabel()}</span><span class="pill">Nivell ${E.level()}</span><span class="pill" style="color:var(--gold2)">◆ ${E.fmt(S.vibores)}</span></div></div></div>
      <div class="kv">
        <div class="stat"><b>${E.userPoints() ? "#" + E.playerRank(E.USER_ID) : "—"}</b><span>Rànquing FIP</span></div>
        <div class="stat"><b>${E.fmt(E.userPoints())}</b><span>Punts FIP</span></div>
        <div class="stat"><b>${S.bestRank < 999 ? "#" + S.bestRank : "—"}</b><span>Millor rànquing</span></div>
        <div class="stat"><b>${E.fmt(S.race)}</b><span>Race ${S.season}</span></div>
        <div class="stat"><b>${S.titles.length}</b><span>Títols</span></div>
        <div class="stat"><b>${S.finals}</b><span>Finals perdudes</span></div>
        <div class="stat"><b>${st.mw}-${st.ml}</b><span>Partits (V-D)</span></div>
        <div class="stat"><b>${st.mw + st.ml ? Math.round(st.mw / (st.mw + st.ml) * 100) : 0}%</b><span>% victòries</span></div>
        <div class="stat"><b>${st.answered}</b><span>Preguntes</span></div>
        <div class="stat"><b>${acc}%</b><span>Encerts</span></div>
        <div class="stat"><b>${E.examGrade(st.correct, st.wrong, st.answered).toFixed(1)}</b><span>Nota mitjana examen</span></div>
        <div class="stat"><b>${st.starWon}/${st.starWon + st.starLost}</b><span>Star points</span></div>
      </div>
      <div class="sect">Títols</div>
      <div class="titles">${S.titles.length ? S.titles.map(x => `<div class="tt"><img src="assets/trophies/${x.trophy}.jpg" alt=""><div>${esc(x.name)}</div><div class="mut">${x.season} · amb ${esc(E.player(x.partner)?.sur || "")}</div></div>`).join("") : `<p class="mut small">Encara cap. A per ells!</p>`}</div>
      <div class="sect">Domini per unitat</div>
      <div class="ulist">${units.map(x => `<div class="urow"><div class="lbl">${x.u} · ${esc(E.UNITS[x.u])}</div><div class="bar"><i style="width:${x.pct}%;background:${x.pct >= 70 ? "linear-gradient(90deg,#2fd479,#9ff0c0)" : x.pct >= 50 ? "linear-gradient(90deg,#ffb23e,#ffd77a)" : "linear-gradient(90deg,#ff4d6d,#ff9fb0)"}"></i></div><b class="small" style="width:70px;text-align:right">${x.tot ? x.pct + "%" : "—"} <span class="mut">(${x.tot})</span></b></div>`).join("")}</div>
      <div class="sect">Historial de parelles</div>
      <div class="ulist">${partners.length ? partners.map(([id, h]) => `<div class="urow">${avatar(id)}<div style="flex:1"><b>${esc(E.player(id).name)}</b><div class="note">${h.tourn || 0} tornejos · ${h.mp} partits · ${h.mw} victòries · ${h.titles} títols</div></div></div>`).join("") : `<p class="mut small">Encara no has jugat cap partit oficial.</p>`}</div>
      <div class="sect">Historial de tornejos</div>
      <table class="t"><tr><th>Torneig</th><th>Ronda</th><th>Company</th><th>Punts</th></tr>${S.log.slice(0, 40).map(l => `<tr><td>${esc(l.name)} <span class="mut">${l.season}</span></td><td>${l.champion ? "🏆 Campió" : esc(l.round === "Q" ? "Prèvia" : ROUND_NAMES[l.round] || l.round)}</td><td>${esc(E.player(l.partner)?.sur || "")}</td><td>${l.pts}</td></tr>`).join("") || `<tr><td colspan="4" class="mut">—</td></tr>`}</table>
      <div class="sect">Dades</div>
      <div class="row"><button class="btn ghost sm" id="prExp">Exportar partida</button><button class="btn ghost sm" id="prImp">Importar</button><button class="btn red sm" id="prReset">Reiniciar</button><input type="file" id="prFile" accept="application/json" hidden></div>
      <p class="note">La partida es guarda al navegador d'aquest dispositiu (sense comptes ni autenticació).</p>
    </div></div>`));
  $("#prBack", n).onclick = goHub;
  $("#prEdit", n).onclick = editProfile;
  $("#prExp", n).onclick = () => { const b = new Blob([E.exportSave()], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "star-point-tour.json"; a.click(); };
  $("#prImp", n).onclick = () => $("#prFile", n).click();
  $("#prFile", n).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { E.importSave(await f.text()); toast("Partida importada"); goHub(); } catch (err) { toast("Fitxer no vàlid"); } };
  $("#prReset", n).onclick = async () => { if (await confirmBox("Reiniciar la carrera?", "S'esborrarà tot el progrés d'aquest dispositiu.", "Esborrar")) { E.resetSave(); location.reload(); } };
}
function editProfile() {
  const S = E.S; let photo = S.profile.photo, photoCut = S.profile.photoCut || null;
  const n = el(`<div class="overlay onb" style="z-index:40"><div class="card"><div class="title-l">Editar perfil</div>
    <label class="f">Nom</label><input class="i" id="eName" value="${esc(S.profile.name)}" maxlength="28">
    <label class="f">Sobrenom</label><input class="i" id="eNick" value="${esc(S.profile.nick)}" maxlength="24">
    <label class="f">Nacionalitat</label><select class="i" id="eC">${Object.entries(COUNTRIES).sort((a, b) => a[1].n.localeCompare(b[1].n)).map(([k, v]) => `<option value="${k}" ${k === S.profile.country ? "selected" : ""}>${v.f} ${v.n}</option>`).join("")}</select>
    <label class="f">Edat</label><input class="i" id="eAge" type="number" min="10" max="70" inputmode="numeric" value="${S.profile.age || ""}" placeholder="Opcional">
    <label class="f">Foto</label><div class="photo-up"><div class="cut-prev" id="eAv">${E.photoURL(E.USER_ID) ? `<img src="${E.photoURL(E.USER_ID)}">` : `<span>${initials(S.profile.name)}</span>`}</div><div><input type="file" id="eF" accept="image/*" hidden><button class="btn ghost sm" id="eFB">Canviar foto</button>${S.profile.photo && !S.profile.photoCut ? ` <button class="btn ghost sm" id="eCutNow">✂️ Retallar fons</button>` : ""}<div class="note" id="eNote" style="margin-top:4px"></div></div></div>
    <label class="chk"><input type="checkbox" id="eCut" ${S.profile.cutOn !== false ? "checked" : ""}> Retallar el fons de la foto (com els jugadors)</label>
    <p class="note">La posició (drive/revés) no es pot canviar a mitja carrera perquè condiciona els companys.</p>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost sm" id="eX">Cancel·la</button><button class="btn sm" id="eOk">Desar</button></div></div></div>`);
  $("#app").append(n);
  $("#eFB", n).onclick = () => $("#eF", n).click();
  const cn = $("#eCutNow", n); if (cn) cn.onclick = async () => {
    const pv = $("#eAv", n), nt = $("#eNote", n); pv.classList.add("busy"); nt.textContent = "Retallant el fons…"; cn.disabled = true;
    try { photoCut = await cutoutPhoto(S.profile.photo); pv.innerHTML = `<img src="${photoCut}">`; nt.textContent = "✓ Fons retallat. Desa per aplicar-ho."; cn.remove(); }
    catch (e) { nt.textContent = "No s'ha pogut retallar. Prova amb una foto on es vegi bé la persona."; cn.disabled = false; }
    pv.classList.remove("busy");
  };
  $("#eF", n).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; const r = await pickPhoto(f, $("#eAv", n), $("#eNote", n)); photo = r.photo; photoCut = r.cut; };
  $("#eX", n).onclick = () => n.remove();
  $("#eOk", n).onclick = () => { S.profile.name = $("#eName", n).value.trim() || S.profile.name; S.profile.nick = $("#eNick", n).value.trim(); S.profile.country = $("#eC", n).value; S.profile.photo = photo; S.profile.photoCut = photoCut; S.profile.cutOn = $("#eCut", n).checked; S.profile.cutTries = photoCut ? 0 : 1;
    const age = parseInt($("#eAge", n).value, 10); S.profile.age = age >= 10 && age <= 70 ? age : null; E.save(); n.remove(); renderChip(); profileScreen(); };
}

// ───────── partit ràpid ─────────
function quickScreen() {
  hubVisible(false);
  if (!E.S.partner) { toast("Primer tria un company"); partnerScreen("manage"); return; }
  const pairs = E.S.pairs.slice().sort((a, b) => E.pairPoints(b) - E.pairPoints(a)).slice(0, 40);
  const n = show(el(`<div class="overlay fip-bg"><div class="ov-head"><button class="back" id="qBack">←</button><h2>PARTIT RÀPID</h2></div><div class="ov-body">
    <p class="small mut" style="margin-top:0">Exhibició sense punts FIP per practicar contra qui vulguis. La dificultat depèn del rànquing de la parella rival.</p>
    <div class="ulist">${pairs.map((p, i) => { const nk = E.pairNick(p); return `<button class="urow" data-i="${i}" style="text-align:left"><b style="font-family:var(--disp);font-size:24px;width:34px;text-align:center">${i + 1}</b>${avatar(p.d)}${avatar(p.r)}<div style="flex:1"><b style="font-family:var(--cond)">${pairName(p)}</b><div class="note">${nk ? esc(nk.nick) + (nk.real ? " ✦" : "") : ""} · ${"★".repeat(Math.round(E.rivalLevel(p)))}</div></div></button>`; }).join("")}</div></div></div>`));
  $("#qBack", n).onclick = goHub;
  $$(".urow", n).forEach(b => b.onclick = () => {
    const riv = pairs[+b.dataset.i];
    const me = { d: E.S.profile.side === "D" ? E.USER_ID : E.S.partner, r: E.S.profile.side === "D" ? E.S.partner : E.USER_ID, user: true };
    f2fScreen({ m: { a: me, b: riv, res: null }, key: "", ri: 0 }, { quick: true, t: null });
  });
}

// ───────── simulacre d'examen ─────────
function examSetup() {
  hubVisible(false);
  const S = E.S; const sel = new Set(S.settings.units);
  const n = show(el(`<div class="overlay fip-bg"><div class="ov-head"><button class="back" id="xBack">←</button><h2>SIMULACRE D'EXAMEN</h2></div><div class="ov-body">
    <div class="card"><p style="margin-top:0"><b>Prova escrita individual · tipus test</b><br>20 preguntes d'elecció múltiple (4 opcions) · 1 resposta correcta<br>Correcta +1 · Incorrecta <b>−0,33</b> · En blanc 0 · Durada <b>60 minuts</b></p>
    <label class="f">Unitats</label>${Object.entries(E.UNITS).map(([k, v]) => `<label class="chk"><input type="checkbox" value="${k}" ${sel.has(k) ? "checked" : ""}> ${k} · ${esc(v)}</label>`).join("")}
    <button class="btn block gold" id="xGo">Començar (60:00)</button></div></div></div>`));
  $("#xBack", n).onclick = goHub;
  $("#xGo", n).onclick = () => { const units = $$("input:checked", n).map(i => i.value); if (!units.length) { toast("Tria alguna unitat"); return; } examRun(units); };
}
function examRun(units) {
  const qs = []; const used = new Set();
  const pool = E.QUESTIONS.filter(q => units.includes(q.u));
  // barreja de dificultats semblant a un examen real (majoria 2-4)
  const want = [2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 3, 2];
  for (const d of want) { const c = E.shuffle(pool.filter(q => !used.has(q.id) && Math.abs(q.d - d) < 1)); const q = c[0] || E.shuffle(pool.filter(q => !used.has(q.id)))[0]; if (!q) break; used.add(q.id); qs.push(E.prepQ(q)); }
  const ans = new Array(qs.length).fill(null); let i = 0; const end = Date.now() + 60 * 60 * 1000;
  const n = show(el(`<div class="overlay fip-bg"><div class="ov-head"><button class="back" id="xQuit">✕</button><h2 id="xT">60:00</h2><button class="btn sm" id="xEnd">Entregar</button></div><div class="ov-body"><div class="qwrap" style="position:static;transform:none;margin:0 auto" id="xQ"></div><div class="row" style="justify-content:center;margin-top:10px" id="xNav"></div></div></div>`));
  const tick = setInterval(() => { const ms = end - Date.now(); if (ms <= 0) { clearInterval(tick); grade(); return; } const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; $("#xT", n).textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`; }, 500);
  const render = () => {
    const q = qs[i];
    $("#xQ", n).innerHTML = `<div class="qcard"><div class="qmeta"><span>Pregunta ${i + 1}/${qs.length} · ${q.u}</span><span>${esc(E.UNITS[q.u])}</span></div><div class="qtext">${gloss(q.q, q)}</div><div class="opts">${q.opts.map((o, j) => `<button class="opt ${ans[i] === j ? "sel" : ""}" data-j="${j}"><span class="k">${"ABCD"[j]}</span><span>${gloss(o, q)}</span></button>`).join("")}</div>
      <div class="row" style="margin-top:10px;justify-content:space-between"><button class="btn ghost sm" id="xPrev" ${i ? "" : "disabled"}>←</button><button class="btn ghost sm" id="xBl">Deixar en blanc</button><button class="btn sm" id="xNext">${i < qs.length - 1 ? "→" : "Entregar"}</button></div></div>`;
    $$(".opt", n).forEach(b => b.onclick = () => { ans[i] = +b.dataset.j; render(); });
    $("#xPrev", n).onclick = () => { i--; render(); };
    $("#xBl", n).onclick = () => { ans[i] = null; render(); };
    $("#xNext", n).onclick = () => { if (i < qs.length - 1) { i++; render(); } else grade(); };
    $("#xNav", n).innerHTML = qs.map((_, k) => `<button class="pill" data-k="${k}" style="${k === i ? "background:#fff;color:#062a58" : ans[k] !== null ? "background:rgba(47,212,121,.3)" : ""}">${k + 1}</button>`).join("");
    $$("#xNav .pill", n).forEach(b => b.onclick = () => { i = +b.dataset.k; render(); });
  };
  render();
  $("#xEnd", n).onclick = async () => { if (await confirmBox("Entregar l'examen?", `Has respost ${ans.filter(a => a !== null).length}/${qs.length}.`, "Entregar")) grade(); };
  $("#xQuit", n).onclick = async () => { if (await confirmBox("Sortir?", "Perdràs aquest intent.", "Sortir")) { clearInterval(tick); goHub(); } };
  function grade() {
    clearInterval(tick);
    let c = 0, w = 0, b = 0;
    qs.forEach((q, k) => { const o = ans[k] === null ? "b" : ans[k] === q.correct ? "c" : "w"; if (o === "c") c++; else if (o === "w") w++; else b++; E.recordAnswer(q, o); });
    const g = E.examGrade(c, w, qs.length); E.S.vibores += Math.round(g * 8); E.save();
    show(el(`<div class="overlay fip-bg"><div class="ov-head"><button class="back" onclick="">←</button><h2>RESULTAT</h2></div><div class="ov-body">
      <div class="card" style="text-align:center"><div class="grade" style="font-size:72px">${g.toFixed(2)}<small>/10</small></div><p>✓ ${c} · ✗ ${w} (−${(w / 3).toFixed(2)}) · ○ ${b}</p><p class="small mut">+${Math.round(g * 8)} ${E.CURRENCY}</p></div>
      <div class="sect">Correcció</div>${qs.map((q, k) => { const o = ans[k] === null ? "b" : ans[k] === q.correct ? "c" : "w"; return `<div class="qcard static" style="margin-bottom:10px"><div class="qmeta"><span>${k + 1}. ${q.u} · ${esc(E.UNITS[q.u])}</span></div><div class="qtext">${gloss(q.q, null)}</div>${explainHTML(q, ans[k] === null ? -1 : ans[k], o)}</div>`; }).join("")}
      <button class="btn block" id="xHome">Tornar</button></div></div>`));
    $(".back", screen).onclick = goHub; $("#xHome", screen).onclick = goHub;
  }
}

// ───────── repàs d'errades ─────────
function reviewScreen() {
  hubVisible(false);
  const S = E.S;
  const ids = Object.entries(S.wrongQ).sort((a, b) => b[1] - a[1]).map(([id]) => E.QUESTIONS[+id]).filter(Boolean);
  const n = show(el(`<div class="overlay fip-bg"><div class="ov-head"><button class="back" id="vBack">←</button><h2>REPÀS D'ERRADES</h2>${ids.length ? `<button class="btn sm" id="vPlay">Practicar</button>` : ""}</div><div class="ov-body">
    <p class="small mut" style="margin-top:0">Les preguntes que falles surten més sovint als partits (repetició espaiada) fins que les encertes.</p>
    ${ids.length ? ids.map(q0 => { const q = { ...q0, opts: q0.o, whys: q0.w, correct: 0 }; return `<div class="qcard static" style="margin-bottom:10px"><div class="qmeta"><span>${q.u} · ${esc(E.UNITS[q.u])}</span><span>fallada ${S.wrongQ[q.id]}×</span></div><div class="qtext">${gloss(q.q, null)}</div>${explainHTML(q, -2, "c").replace('<div class="ex-head ok">✅ Correcte!</div>', "")}</div>`; }).join("") : `<div class="card"><p>Cap errada pendent. 💪</p></div>`}
  </div></div>`));
  $("#vBack", n).onclick = goHub;
  const p = $("#vPlay", n); if (p) p.onclick = () => drill(ids);
}
function drill(list) {
  let i = 0; const qs = E.shuffle(list).map(q => E.prepQ(q));
  const n = show(el(`<div class="overlay fip-bg"><div class="ov-head"><button class="back" id="dX">←</button><h2>PRÀCTICA</h2></div><div class="ov-body"><div class="qwrap" style="position:static;transform:none;margin:0 auto" id="dQ"></div></div></div>`));
  $("#dX", n).onclick = reviewScreen;
  const render = () => {
    if (i >= qs.length) { reviewScreen(); toast("Ronda de repàs acabada"); return; }
    const q = qs[i];
    $("#dQ", n).innerHTML = `<div class="qcard"><div class="qmeta"><span>${i + 1}/${qs.length} · ${q.u}</span></div><div class="qtext">${gloss(q.q, q)}</div><div class="opts">${q.opts.map((o, j) => `<button class="opt" data-j="${j}"><span class="k">${"ABCD"[j]}</span><span>${gloss(o, q)}</span></button>`).join("")}</div><div id="dF"></div></div>`;
    $$(".opt", n).forEach(b => b.onclick = () => {
      const j = +b.dataset.j; const o = j === q.correct ? "c" : "w"; E.recordAnswer(q, o); E.save();
      $$(".opt", n).forEach((x, k) => { x.disabled = true; x.classList.add(k === q.correct ? "ok" : k === j ? "bad" : "dim"); });
      $(".opts", n).classList.add("hidden");
      $("#dF", n).innerHTML = `${explainHTML(q, j, o)}<button class="btn block sm" style="margin-top:8px" id="dN">Següent</button>`;
      $("#dN", n).onclick = () => { i++; render(); };
    });
  };
  render();
}

// ───────── opcions ─────────
function settingsScreen() {
  hubVisible(false);
  const S = E.S; const st = S.settings;
  const n = show(el(`<div class="overlay fip-bg"><div class="ov-head"><button class="back" id="sBack">←</button><h2>OPCIONS</h2></div><div class="ov-body"><div class="card">
    <label class="f">Format dels partits</label>${Object.entries(E.FORMATS).map(([k, f]) => `<label class="chk"><input type="radio" name="fmt" value="${k}" ${st.format === k ? "checked" : ""}> <span><b>${f.label}</b><br><span class="note">${f.desc}</span></span></label>`).join("")}
    <label class="f">Temps per pregunta</label><select class="i" id="sTimer">${[[0, "Sense límit (recomanat per estudiar)"], [60, "60 s"], [45, "45 s"], [30, "30 s"]].map(([v, l]) => `<option value="${v}" ${st.timer == v ? "selected" : ""}>${l}</option>`).join("")}</select>
    <label class="f">Unitats que entren als partits</label>${Object.entries(E.UNITS).map(([k, v]) => `<label class="chk"><input type="checkbox" class="su" value="${k}" ${st.units.includes(k) ? "checked" : ""}> ${k} · ${esc(v)}</label>`).join("")}
    <label class="f">Música</label><label class="chk"><input type="checkbox" id="sMus" ${st.music ? "checked" : ""}> Activar música</label><input type="range" id="sVol" min="0" max="1" step="0.05" value="${st.vol}" style="width:100%">
    <label class="f">IA als missatges (opcional)</label>
    <p class="note" style="margin-top:0">Sense clau, els jugadors responen amb el sistema de respostes del joc. Si poses la teva clau de l'API d'Anthropic, respon Claude (${AI.MODEL}) en el rol del jugador. La clau es guarda només en aquest mòbil i només s'envia a api.anthropic.com. Cada missatge té un cost petit al teu compte d'Anthropic.</p>
    <input class="i" id="sKey" type="password" autocomplete="off" placeholder="sk-ant-…" value="${AI.hasKey() ? "••••••••••••" : ""}">
    ${AI.hasKey() ? `<button class="btn ghost sm" id="sKeyDel" style="margin-top:6px">Treure la clau</button>` : ""}
    <button class="btn block" id="sSave" style="margin-top:12px">Desar</button>
    <p class="note" style="margin-top:12px">Banc de ${E.QUESTIONS.length} preguntes creades a partir dels apunts del 2n parcial. Dades de jugadors: rànquing FIP real a 14/12/2026. Calendari 2027: dates oficials quan estan anunciades; la resta, previstes.</p></div></div></div>`));
  $("#sBack", n).onclick = goHub;
  const kd = $("#sKeyDel", n); if (kd) kd.onclick = () => { AI.setKey(""); toast("Clau eliminada"); settingsScreen(); };
  $("#sSave", n).onclick = () => {
    st.format = $("input[name=fmt]:checked", n).value; st.timer = +$("#sTimer", n).value;
    const u = $$(".su:checked", n).map(i => i.value); st.units = u.length ? u : Object.keys(E.UNITS);
    const kv = $("#sKey", n).value.trim(); if (kv && !kv.startsWith("•")) AI.setKey(kv);
    st.music = $("#sMus", n).checked; st.vol = +$("#sVol", n).value; E.save(); toast("Desat"); goHub();
  };
}


// ───────── notícies i missatges ─────────
function updateBadge() {
  const b = $('#sidenav [data-go="news"]'); if (!b || !E.S) return;
  const n = E.unreadCount(); let s = b.querySelector(".badge");
  if (!s) { s = document.createElement("span"); s.className = "badge"; b.append(s); }
  s.textContent = n > 99 ? "99+" : n; s.style.display = n ? "grid" : "none";
}
function afterEvents() {
  const before = (E.S.news || []).length; const inb = (E.S.inbox || []).filter(i => i.state === "pending").length;
  News.flush();
  const nn = (E.S.news || []).length - before;
  if (nn > 0) setTimeout(() => toast(`📰 ${nn} notícia${nn > 1 ? "es" : ""} nova${nn > 1 ? "es" : ""} al circuit`), 600);
  setTimeout(notifyPending, 1200);
  E.save(); updateBadge();
}
const OUT = News.OUTLETS;
function heroHTML(nw, big = false) {
  const o = OUT[nw.outlet] || OUT.tv;
  const ids = (nw.ids || []).filter(Boolean).slice(0, 2);
  const figs = ids.map((id, i) => {
    const u = E.photoURL(id);
    if (id === E.USER_ID) return u ? `<img class="${E.userIsCut() ? "nh-p" : "nh-u"} nh-${i}" src="${u}" alt="">` : `<div class="avatar nh-av nh-${i}">${initials(E.S.profile.name)}</div>`;
    return u ? `<img class="nh-p nh-${i}" src="${u}" alt="" loading="lazy">` : `<div class="avatar nh-av nh-${i}">${initials(E.player(id).name)}</div>`;
  }).join("");
  return `<div class="nhero ${big ? "big" : ""}" style="--oc:${o.color}"><img class="nh-bg" src="assets/img/${nw.bg}.jpg" alt="" loading="lazy"><div class="nh-shade"></div>${figs}
    <span class="nh-outlet" style="background:${o.color};color:${o.ink}">${esc(o.name)}</span>${nw.tag ? `<span class="nh-tag">${esc(nw.tag)}</span>` : ""}</div>`;
}
function newsScreen(tab = "news") {
  hubVisible(false); setMode("hub");
  const S = E.S; News.flush();
  if (tab === "news") S.newsSeen = (S.news || []).length;
  E.save();
  const inbox = S.inbox || [];
  const pendingN = inbox.filter(i => i.state === "pending").length;
  const n = show(el(`<div class="overlay news-bg"><div class="ov-head"><button class="back" id="nBack">←</button><h2>${tab === "news" ? "NOTÍCIES" : "MISSATGES"}</h2></div>
    <div class="tabs"><button data-t="news" class="${tab === "news" ? "on" : ""}">📰 Notícies</button><button data-t="inbox" class="${tab === "inbox" ? "on" : ""}">💬 Missatges${pendingN ? ` (${pendingN})` : ""}</button></div>
    <div class="ov-body" id="nBody"></div></div>`));
  $("#nBack", n).onclick = goHub;
  $$(".tabs button", n).forEach(b => b.onclick = () => newsScreen(b.dataset.t));
  const body = $("#nBody", n);
  if (tab === "news") {
    const list = S.news || [];
    if (!list.length) { body.innerHTML = `<div class="card"><p>Encara no hi ha notícies. Juga o simula un torneig i la premsa començarà a parlar del circuit… i de tu. 🗞️</p></div>`; return; }
    body.innerHTML = `<p class="note" style="margin:0 0 10px">Premsa fictícia del circuit Star Point: notícies generades pel que passa al joc.</p>` + list.map((nw, i) => {
      const o = OUT[nw.outlet] || OUT.tv;
      return i === 0 ? `<button class="ncard lead" data-i="${i}">${heroHTML(nw, true)}<div class="nc-b">${nw.hype ? `<div class="nc-hype">${esc(nw.hype)}</div>` : ""}<h3>${esc(nw.title)}</h3><p>${esc(nw.sub || "")}</p><span class="nc-meta" style="color:${o.color}">${esc(o.name)} · Temp. ${nw.season}</span></div></button>`
        : `<button class="ncard" data-i="${i}">${heroHTML(nw)}<div class="nc-b">${nw.hype ? `<div class="nc-hype">${esc(nw.hype)}</div>` : ""}<h3>${esc(nw.title)}</h3><span class="nc-meta" style="color:${o.color}">${esc(o.name)}</span></div></button>`;
    }).join("");
    $$(".ncard", body).forEach(b => b.onclick = () => articleScreen(list[+b.dataset.i]));
  } else {
    if (!inbox.length) { body.innerHTML = `<div class="card"><p>Cap missatge. Després de cada torneig que juguis, algun jugador et pot proposar fer parella o intentar endur-se el teu company: t'escriurà aquí.</p></div>`; return; }
    body.innerHTML = inbox.map(it => {
      const p = E.player(it.from); const last = it.msgs[it.msgs.length - 1];
      const st = it.state === "pending" ? `<span class="pill ${it.kind === "steal" ? "lock" : "P1"}">${it.kind === "steal" ? "Urgent" : "Vol jugar amb tu"}</span>` : `<span class="pill">${{ accepted: "Acceptada", rejected: "Rebutjada", expired: "Caducada", left: "Ha marxat", stayed: "Es queda", info: "El teu company" }[it.state] || ""}</span>`;
      return `<button class="urow inbox-row ${it.read ? "" : "unread"}" data-id="${it.id}">${avatar(it.from)}<div style="flex:1;min-width:0;text-align:left"><b>${esc(p.name)}</b> ${st}<div class="note ellip">${esc(last.me ? "Tu: " + last.text : last.text)}</div></div></button>`;
    }).join("");
    $$(".inbox-row", body).forEach(b => b.onclick = () => chatScreen(b.dataset.id));
  }
}
function articleScreen(nw) {
  const o = OUT[nw.outlet] || OUT.tv;
  const n = show(el(`<div class="overlay news-bg"><div class="ov-head"><button class="back" id="aBack">←</button><h2 style="font-size:24px;color:${o.color};text-shadow:0 1px 0 #fff">${esc(o.name)}</h2></div>
    <div class="ov-body"><article class="article">${heroHTML(nw, true)}
      ${nw.hype ? `<div class="nc-hype big">${esc(nw.hype)}</div>` : ""}<h1>${esc(nw.title)}</h1><p class="a-sub">${esc(nw.sub || "")}</p>
      <div class="a-meta">Redacció ${esc(o.name)} · Temporada ${nw.season} · <i>${nw.real ? "Resultat real" : "Notícia del joc"}</i></div>
      ${(nw.body || []).map(p => `<p>${esc(p)}</p>`).join("")}
    </article></div></div>`));
  $("#aBack", n).onclick = () => newsScreen("news");
}
function chatScreen(id) {
  hubVisible(false);
  const S = E.S; const it = (S.inbox || []).find(x => x.id === id); if (!it) { newsScreen("inbox"); return; }
  it.read = true; it.notified = true; E.save(); updateBadge();
  const p = E.player(it.from); const first = p.name.split(" ")[0];
  const n = show(el(`<div class="overlay news-bg chat"><div class="ov-head"><button class="back" id="cBack">←</button>${avatar(it.from)}<div style="flex:1;min-width:0"><h2 style="font-size:26px">${esc(p.name)}</h2><div class="note">${COUNTRIES[p.c]?.f || ""} ${p.age ? p.age + " anys · " : ""}#${E.playerRank(it.from)} FIP · ${p.side === "D" ? "drive" : "revés"}${it.kind === "steal" || it.from === S.partner ? " · el teu company" : ""}</div></div></div>
    <div class="ov-body chat-body" id="cBody"></div>
    <div class="chat-actions" id="cAct"></div>
    <form class="chat-input" id="cForm"><input id="cText" autocomplete="off" maxlength="300" placeholder="Escriu a ${esc(first)}…"><button class="send" aria-label="Enviar">➤</button></form>
    <div class="chat-ai">${AI.hasKey() ? "🤖 Respostes generades amb IA (Claude) en el rol del jugador. No són del jugador real." : "💬 Respostes automàtiques del joc en el rol del jugador. Pots activar la IA a Opcions."}</div></div>`));
  $("#cBack", n).onclick = () => newsScreen("inbox");
  let busy = false;
  const render = () => {
    const body = $("#cBody", n);
    body.innerHTML = it.msgs.map(m => `<div class="bub ${m.me ? "me" : "them"}">${esc(m.text)}</div>`).join("")
      + (it.kind === "steal" && it.state === "pending" ? `<div class="chat-hint">${esc(E.player(it.suitor).name)} (#${E.playerRank(it.suitor)}) li ofereix jugar junts. Convence'l: escriu-li o fes servir un dels arguments. Et queden ${Math.max(0, 2 - it.args.length)} intent${2 - it.args.length === 1 ? "" : "s"} abans que decideixi.</div>` : "")
      + (busy ? `<div class="bub them typing-b"><i></i><i></i><i></i></div>` : "");
    const act = $("#cAct", n); act.innerHTML = "";
    if (it.state === "pending" && it.kind === "offer") {
      const cu = E.partnerReq(it.from);
      act.innerHTML = `<div class="note" style="text-align:center">Jugar amb ${esc(p.name)}${S.partner ? ` vol dir deixar ${esc(E.player(S.partner).name)}` : ""}${cu.cost ? ` · fitxatge gratis (val ${E.fmt(cu.cost)} ${E.CURRENCY})` : ""}.</div>
        <div class="yn"><button class="yn-b no" id="cNo" aria-label="Rebutjar">✕</button><button class="yn-b yes" id="cYes" aria-label="Acceptar">✓</button></div>
        <div class="yn-l"><span>Rebutjar</span><span>Acceptar</span></div>`;
      $("#cYes", n).onclick = async () => { const log = E.answerOffer(it, true); News.flush(); render(); renderChip(); toast(`🤝 Ja jugues amb ${esc(p.name)}!`); if (log) await marketModal(log); };
      $("#cNo", n).onclick = () => { E.answerOffer(it, false); render(); };
    } else if (it.state === "pending" && it.kind === "steal") {
      const chips = el(`<div class="chips"></div>`);
      for (const [k, a] of Object.entries(E.RETAIN_ARGS)) {
        if (it.args.includes(k)) continue;
        const b = el(`<button class="chip">${esc(k === "money" ? `◆ Prima de ${E.retainBonus(it)} ${E.CURRENCY}` : a.label)}</button>`);
        b.onclick = async () => { if (busy) return; const r = E.retainArg(it, k); if (r.error) { toast(r.error); return; } render(); await maybeDecide(r); };
        chips.append(b);
      }
      act.append(chips);
    } else if (it.state === "left") {
      act.innerHTML = `<button class="btn gold block" id="cNew">Buscar un nou company</button>`; $("#cNew", n).onclick = () => partnerScreen("manage");
    }
    requestAnimationFrame(() => { body.scrollTop = body.scrollHeight; });
  };
  const maybeDecide = async (r) => {
    if (r.decided) { News.flush(); render(); afterDecision(); return; }
    if (r.done) { busy = true; render(); await sleep(1500); busy = false; E.decideSteal(it); News.flush(); render(); afterDecision(); }
  };
  const afterDecision = () => { renderChip(); updateBadge(); toast(it.state === "left" ? `💔 ${esc(p.name)} ha marxat amb ${esc(E.player(it.suitor).name)}` : `💪 ${esc(p.name)} es queda amb tu!`); };
  $("#cForm", n).onsubmit = async (ev) => {
    ev.preventDefault(); if (busy) return;
    const inp = $("#cText", n); const text = inp.value.trim(); if (!text) return; inp.value = "";
    it.msgs.push({ me: true, text, tmp: true }); busy = true; render();
    let res = null;
    if (AI.hasKey()) { try { res = await AI.aiReply(E.chatContext(it), it.msgs.filter(m => !m.tmp), text); } catch (e) { console.warn(e); toast("La IA no ha respost; responc amb el mode del joc"); } }
    if (!res) { await sleep(700 + Math.random() * 900); res = E.localReply(it, text); }
    it.msgs = it.msgs.filter(m => !m.tmp); busy = false;
    const r = E.chatTurn(it, text, res); render();
    await maybeDecide(r);
  };
  render();
}
// notificació tipus mòbil a dalt de la pantalla
var pushQ = [], pushOn = false;
function notifyBanner(it) { pushQ.push(it); if (!pushOn) nextPush(); }
function nextPush() {
  const it = pushQ.shift(); if (!it) { pushOn = false; return; } pushOn = true;
  const p = E.player(it.from);
  const txt = it.kind === "offer" ? `<b>${esc(p.name)}</b> vol jugar amb tu! 🎾` : it.kind === "steal" ? `<b>${esc(p.name)}</b>: «Tinc una oferta de ${esc(E.player(it.suitor).name)}…» 😬` : `<b>${esc(p.name)}</b> t'ha escrit`;
  const b = el(`<button class="push"><span class="push-av">${avatar(it.from)}</span><span class="push-t"><span class="push-k">💬 MISSATGES · ara</span><span>${txt}</span></span></button>`);
  document.body.append(b);
  requestAnimationFrame(() => b.classList.add("in"));
  let gone = false; const close = () => { if (gone) return; gone = true; b.classList.remove("in"); setTimeout(() => { b.remove(); nextPush(); }, 450); };
  b.onclick = () => { gone = true; b.remove(); pushQ = []; pushOn = false; chatScreen(it.id); };
  setTimeout(close, 5500);
  try { navigator.vibrate && navigator.vibrate(60); } catch (e) {}
}
function notifyPending() {
  if (!E.S) return;
  const list = (E.S.inbox || []).filter(i => i.state === "pending" && !i.notified);
  list.slice(0, 3).forEach(it => { it.notified = true; notifyBanner(it); });
  if (list.length) E.save();
}

// exposa per a proves
window.__spt = { E, News, AI, gloss, explainHTML, newsScreen, chatScreen, notifyBanner, goHub, drawScreen, globeScreen, rankingScreen, profileScreen, trophyScreen, partnerScreen, quickScreen, examSetup, reviewScreen, settingsScreen };
window.addEventListener("resize", () => { if (globe && globe.running) globe.resize(); });
