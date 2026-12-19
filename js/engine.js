// Lògica del joc: estat, rànquing, parelles, quadres, simulació, preguntes i puntuació de pàdel.
import { PLAYERS, PAIRS_2027, HISTORY, COUNTRIES } from "./data/players.js";
import { CAL_2027, POINTS, DRAW, UNLOCK, ENTRY_FEE, CAT_MULT } from "./data/calendar.js";
import { QDATA } from "./data/questions.js";

export const UNITS = {
  U1:"LTAD", U2:"Overreaching · OT · Recovery", U3:"Tschiene i Badillo", U4:"Off season", U5:"Pretemporada",
  U6:"Coadjuvant i força", U7:"Resistència col·lectius", U8:"Cas perxa", U9:"Cas eslàlom",
};
// Cada pregunta: u (unitat), d (dificultat), q, o (opcions, la 0 és la correcta), w (raonament de cada opció), r (retall dels apunts), a (aplicada)
export const QUESTIONS = QDATA.map((q, i) => ({ id: i, ...q, e: q.w[0] }));
export const QBANK_VERSION = 2;
export const CURRENCY = "Víbores";
const SAVE_KEY = "spt_save_v1";
export const USER_ID = "__user";

// ───────── util ─────────
export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const fmt = (n) => Math.round(n).toLocaleString("ca-ES");

// ───────── estat ─────────
export let S = null;
export function newState(profile) {
  const players = {};
  for (const p of PLAYERS) players[p.id] = { pts: p.pts, race: 0, best: 999 };
  const pairs = PAIRS_2027.map(p => ({ d: p.d, r: p.r }));
  // la resta de jugadors: s'aparellen per rànquing (drive amb revés)
  autoPairRest(pairs);
  S = {
    v: 1, qv: QBANK_VERSION, created: Date.now(),
    profile: { name: profile.name, nick: profile.nick || "", country: profile.country, side: profile.side, photo: profile.photo || null, age: profile.age || null, photoCut: profile.photoCut || null, cutOn: true, cutTries: profile.photo && !profile.photoCut ? 1 : 0 },
    season: 2027, calIndex: 0, played: {}, // played[tid] = {userRound, champion,...}
    players, pairs, // pairs AI actuals
    partner: null, unlocked: [], // ids desbloquejats
    vibores: 300, xp: 0, rep: 10,
    results: [], // resultats FIP de l'usuari {t, season, date, cat, round, pts}
    race: 0, bestRank: 999, titles: [], finals: 0,
    stats: { mw: 0, ml: 0, answered: 0, correct: 0, wrong: 0, blank: 0, byUnit: {}, starWon: 0, starLost: 0, games: 0, sets: 0 },
    partnerHist: {}, // id -> {mp, mw, titles}
    vsHist: {}, // pairKey -> {w,l}
    wrongQ: {}, // qid -> count (per repàs)
    seenQ: {},
    log: [], // historial de tornejos
    events: [], news: [], inbox: [], rumors: [], newsSeen: 0, // notícies i mercat
    settings: { format: "expres", timer: 0, units: Object.keys(UNITS), music: true, vol: 0.35 },
  };
  // desbloqueja gratuïtament els jugadors fora del top 40
  for (const p of PLAYERS) if (playerRank(p.id) > 40) S.unlocked.push(p.id);
  computeBest();
  save();
  return S;
}
function autoPairRest(pairs) {
  const used = new Set(pairs.flatMap(p => [p.d, p.r]));
  const restD = PLAYERS.filter(p => !used.has(p.id) && p.side === "D").map(p => p.id);
  const restR = PLAYERS.filter(p => !used.has(p.id) && p.side === "R").map(p => p.id);
  while (restD.length && restR.length) pairs.push({ d: restD.shift(), r: restR.shift() });
  // sobrants del mateix costat: un canvia de costat
  const left = [...restD, ...restR];
  while (left.length >= 2) pairs.push({ d: left.shift(), r: left.shift() });
}
export function load() {
  try { const raw = localStorage.getItem(SAVE_KEY); if (!raw) return null; S = JSON.parse(raw); migrate(); return S; } catch (e) { console.warn(e); return null; }
}
function migrate() {
  S.settings = Object.assign({ format: "expres", timer: 0, units: Object.keys(UNITS), music: true, vol: 0.35 }, S.settings || {});
  S.stats.byUnit = S.stats.byUnit || {};
  S.events = S.events || []; S.news = S.news || []; S.inbox = S.inbox || []; S.rumors = S.rumors || []; S.newsSeen = S.newsSeen || 0;
  if (S.qv !== QBANK_VERSION) { S.wrongQ = {}; S.seenQ = {}; S.qv = QBANK_VERSION; }
}
export function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { console.warn("No s'ha pogut desar", e); } }
export function resetSave() { localStorage.removeItem(SAVE_KEY); S = null; }
export function exportSave() { return JSON.stringify(S); }
export function importSave(json) { S = JSON.parse(json); migrate(); save(); }

// ───────── jugadors ─────────
export const PMAP = Object.fromEntries(PLAYERS.map(p => [p.id, p]));
export function player(id) {
  if (id === USER_ID) return { id: USER_ID, name: S.profile.name, sur: (S.profile.name.split(" ").slice(-1)[0] || S.profile.name).toUpperCase(), c: S.profile.country, side: S.profile.side, photo: null, userPhoto: S.profile.photo, nick: S.profile.nick, age: S.profile.age, isUser: true };
  return PMAP[id];
}
export function pts(id) { return id === USER_ID ? userPoints() : (S.players[id]?.pts || 0); }
export function racePts(id) { return id === USER_ID ? S.race : (S.players[id]?.race || 0); }
export function photoURL(id) {
  if (id === USER_ID) return (S.profile.cutOn !== false && S.profile.photoCut) || S.profile.photo || null;
  const p = PMAP[id]; return p && p.photo ? `assets/players/${p.photo}.webp` : null;
}
export function userIsCut() { return !!(S.profile.cutOn !== false && S.profile.photoCut); }
export function userPoints() {
  // millors 21 resultats en les darreres 52 setmanes (dates del joc)
  const now = gameDate();
  const valid = S.results.filter(r => (now - new Date(r.date)) / 864e5 <= 364).map(r => r.pts).sort((a, b) => b - a).slice(0, 21);
  return valid.reduce((a, b) => a + b, 0);
}
export function gameDate() {
  const t = CAL_2027[Math.min(S.calIndex, CAL_2027.length - 1)];
  const d = new Date(t.start); d.setFullYear(d.getFullYear() + (S.season - 2027));
  if (S.calIndex >= CAL_2027.length) d.setDate(d.getDate() + 20);
  return d;
}
export function rankingList(kind = "fip") {
  const arr = PLAYERS.map(p => ({ id: p.id, pts: kind === "race" ? S.players[p.id].race : S.players[p.id].pts }));
  arr.push({ id: USER_ID, pts: kind === "race" ? S.race : userPoints() });
  arr.sort((a, b) => b.pts - a.pts);
  let rank = 0, prev = null;
  arr.forEach((x, i) => { if (x.pts !== prev) rank = i + 1; x.rank = x.pts > 0 ? rank : null; prev = x.pts; });
  return arr;
}
export function playerRank(id, kind = "fip") {
  if (!S) { const i = PLAYERS.findIndex(p => p.id === id); return i + 1; }
  const l = rankingList(kind); const x = l.find(e => e.id === id); return x && x.rank ? x.rank : l.length;
}
function computeBest() {
  const l = rankingList();
  for (const x of l) {
    if (x.id === USER_ID) { if (x.rank) S.bestRank = Math.min(S.bestRank, x.rank); }
    else S.players[x.id].best = Math.min(S.players[x.id].best || 999, x.rank || 999);
  }
}

// ───────── nivell, reputació ─────────
export function level() { return 1 + Math.floor(S.xp / 350); }
export function levelProgress() { return (S.xp % 350) / 350; }
export function repLabel() {
  const r = S.rep;
  return r >= 80 ? "Llegenda" : r >= 60 ? "Estrella" : r >= 40 ? "Top 10" : r >= 25 ? "Professional" : r >= 12 ? "Promesa" : "Debutant";
}

// ───────── parelles ─────────
export function pairKey(a, b) { return [a, b].sort().join("|"); }
export function pairOf(id) { return S.pairs.find(p => p.d === id || p.r === id) || null; }
export function pairPoints(pair) { return pts(pair.d) + pts(pair.r); }
export function pairRacePoints(pair) { return racePts(pair.d) + racePts(pair.r); }
export function pairNick(pair) {
  const def = PAIRS_2027.find(x => (x.d === pair.d && x.r === pair.r) || (x.d === pair.r && x.r === pair.d));
  if (def) return { nick: def.nick, real: def.nickReal, status: def.status, note: def.note };
  return null;
}
export function pairLabel(pair) {
  const a = player(pair.d), b = player(pair.r);
  return `${a.sur} / ${b.sur}`;
}
// Requisits per poder jugar amb un company (segons el seu rànquing real actual)
export function partnerReq(id) {
  const r = playerRank(id);
  const tiers = [
    [2, 6000, 16, 3000, 70], [4, 4000, 13, 2000, 55], [6, 2800, 10, 1400, 40], [10, 1800, 8, 800, 28],
    [20, 900, 5, 300, 15], [30, 450, 3, 100, 8], [40, 200, 2, 0, 0], [999, 0, 1, 0, 0],
  ];
  const t = tiers.find(t => r <= t[0]);
  return { rank: r, cost: t[1], level: t[2], fip: t[3], rep: t[4] };
}
export function canUnlock(id) {
  const q = partnerReq(id);
  const miss = [];
  if (S.vibores < q.cost) miss.push(`${fmt(q.cost)} ${CURRENCY}`);
  if (level() < q.level) miss.push(`nivell ${q.level}`);
  if (userPoints() < q.fip) miss.push(`${fmt(q.fip)} punts FIP`);
  if (S.rep < q.rep) miss.push(`reputació ${q.rep}`);
  return { ok: miss.length === 0, miss, req: q };
}
export function unlockPartner(id) {
  const c = canUnlock(id); if (!c.ok) return false;
  S.vibores -= c.req.cost; S.unlocked.push(id); save(); return true;
}
export function availablePartners() {
  const need = S.profile.side === "D" ? "R" : "D";
  return PLAYERS.filter(p => p.side === need).map(p => p.id);
}

// Treu el company escollit de la seva parella i reorganitza qui queda sol.
// Prioritats: 1) excompanys/amics (historial), 2) veterania + joventut, 3) mateixa nacionalitat, 4) rànquing proper.
export function setPartner(id) {
  const log = [];
  // si l'usuari tenia company, aquest torna al mercat
  const freed = [];
  if (S.partner && S.partner !== id) freed.push(S.partner);
  const pr = pairOf(id);
  if (pr) { const other = pr.d === id ? pr.r : pr.d; S.pairs = S.pairs.filter(p => p !== pr); freed.push(other); log.push({ type: "break", who: other, from: id }); }
  S.partner = id;
  cascade(freed.filter(x => x && x !== id), log);
  save();
  return log;
}
// Reparella en cascada els jugadors que han quedat sols
function cascade(singles, log) {
  let guard = 0, recruits = 0;
  while (singles.length && guard++ < 40) {
    singles.sort((a, b) => pts(b) - pts(a));
    const s = singles.shift();
    // només els 3 primers moviments poden «fitxar» d'altres parelles; la resta s'aparellen entre els que queden sols
    const res = findPartnerFor(s, singles, recruits >= 3);
    if (!res) { log.push({ type: "out", who: s }); continue; }
    const { cand, reason, fromPair } = res;
    if (fromPair) { recruits++; S.pairs = S.pairs.filter(p => p !== fromPair); const ex = fromPair.d === cand ? fromPair.r : fromPair.d; singles.push(ex); }
    singles = singles.filter(x => x !== cand);
    const ps = PMAP[s], pc = PMAP[cand];
    const pair = ps.side === "D" || pc.side === "R" ? { d: s, r: cand } : { d: cand, r: s };
    S.pairs.push(pair);
    log.push({ type: "pair", who: s, with: cand, reason });
  }
}
function findPartnerFor(s, singles, onlySingles = false) {
  const me = PMAP[s];
  const need = me.side === "D" ? "R" : "D";
  const myRank = playerRank(s);
  const hist = HISTORY[s] || [];
  const cands = [];
  // solters del costat contrari
  for (const c of singles) if (PMAP[c].side === need) cands.push({ cand: c, fromPair: null });
  if (onlySingles && !cands.length && singles.length) cands.push({ cand: singles[0], fromPair: null, switchSide: true });
  // jugadors de parelles amb menys punts (el jugador sol «fitxa» algú per sota)
  const myPairPts = pts(s) * 2;
  for (const p of S.pairs) {
    const c = need === "D" ? p.d : p.r;
    if (onlySingles) break;
    if (c === S.partner) continue;
    if (pairPoints(p) < myPairPts * 0.98 || hist.includes(c)) cands.push({ cand: c, fromPair: p });
  }
  if (!cands.length) return null;
  let best = null;
  for (const x of cands) {
    const pc = PMAP[x.cand];
    const rk = playerRank(x.cand);
    let sc = 1 - Math.min(1, Math.abs(rk - myRank) / 60) * 0.6 + Math.log10(pts(x.cand) + 10) * 0.25;
    const reasons = [];
    if (hist.includes(x.cand) || (HISTORY[x.cand] || []).includes(s)) { sc += 0.55; reasons.push("ja havien jugat junts (amistat)"); }
    if (me.age && pc.age) {
      const old = Math.max(me.age, pc.age), young = Math.min(me.age, pc.age);
      if (old >= 32 && young <= 25) { sc += 0.3; reasons.push("veterania + jove promesa"); }
      else if (Math.abs(me.age - pc.age) <= 3) { sc += 0.12; reasons.push("edats semblants"); }
    }
    if (me.c === pc.c) { sc += 0.12; reasons.push("mateixa nacionalitat"); }
    if (x.fromPair && x.fromPair === pairOf(x.cand) && pairPoints(x.fromPair) > myPairPts) sc -= 0.4;
    if (!x.fromPair) sc += 0.15;
    if (!reasons.length) reasons.push("rànquing proper");
    if (!best || sc > best.sc) best = { ...x, sc, reason: reasons.join(" · ") };
  }
  return best;
}

// ───────── calendari ─────────
export function calendar() {
  return CAL_2027.map((t, i) => {
    const s = new Date(t.start), e = new Date(t.end);
    s.setFullYear(s.getFullYear() + S.season - 2027); e.setFullYear(e.getFullYear() + S.season - 2027);
    return { ...t, idx: i, startD: s, endD: e, state: tState(t, i) };
  });
}
function tState(t, i) {
  if (i < S.calIndex) return S.played[t.id + S.season]?.user ? "played" : "done";
  const u = unlockInfo(t);
  return u.ok ? (i === S.calIndex ? "next" : "open") : "locked";
}
export function unlockInfo(t) {
  if (t.cat === "Finals") {
    const q = finalsQualified();
    return { ok: q, why: q ? "Classificat per la Race" : "Has d'estar entre les 8 millors parelles de la Race " + S.season };
  }
  const need = UNLOCK[t.cat];
  const have = userPoints();
  return { ok: have >= need, why: have >= need ? "" : `Necessites ${fmt(need)} punts FIP (en tens ${fmt(have)})` };
}
export function finalsQualified() {
  if (!S.partner) return false;
  const userPair = { d: USER_ID, r: S.partner };
  const all = S.pairs.map(p => ({ p, v: pairRacePoints(p) }));
  all.push({ p: userPair, v: pairRacePoints(userPair) });
  all.sort((a, b) => b.v - a.v);
  return all.slice(0, 8).some(x => x.p === userPair) && S.race > 0;
}

// ───────── simulació ─────────
function strength(pair) { return Math.max(150, pairPoints(pair)); }
export function winProb(a, b) {
  const x = Math.log(strength(a)) - Math.log(strength(b));
  return 1 / (1 + Math.exp(-x * 1.7));
}
export function fakeScore(winnerStrong) {
  const sets = [];
  const nSets = Math.random() < (winnerStrong ? 0.72 : 0.55) ? 2 : 3;
  const opts = [[6, 1], [6, 2], [6, 3], [6, 4], [7, 5], [7, 6]];
  if (nSets === 2) { sets.push(pick(opts), pick(opts)); }
  else { const a = pick(opts), b = pick(opts), c = pick(opts); sets.push(a, [b[1], b[0]], c); }
  return sets.map(s => s.join("-")).join(" ");
}
export function simMatch(a, b) {
  if (!a) return { w: b, l: a, score: "W.O." };
  if (!b) return { w: a, l: b, score: "W.O." };
  const pa = winProb(a, b);
  const aw = Math.random() < pa;
  return { w: aw ? a : b, l: aw ? b : a, score: fakeScore((aw ? pa : 1 - pa) > 0.5) };
}

// Construeix el quadre d'un torneig segons els punts de les parelles
export function buildDraw(t) {
  const D = DRAW[t.cat];
  const user = S.partner ? { d: S.profile.side === "D" ? USER_ID : S.partner, r: S.profile.side === "D" ? S.partner : USER_ID, user: true } : null;
  let entries = S.pairs.map(p => ({ ...p }));
  if (user) entries.push(user);
  entries.forEach(e => e.ep = pairPoints(e));
  entries.sort((a, b) => b.ep - a.ep);
  let field, previa = [], wildcard = false;
  if (t.cat === "Finals") {
    entries.forEach(e => e.rp = pairRacePoints(e));
    entries.sort((a, b) => b.rp - a.rp);
    field = entries.slice(0, 8);
  } else {
    field = entries.slice(0, D.direct);
    previa = entries.slice(D.direct, D.direct + D.qualifiers * 2);
    if (user && !field.includes(user) && !previa.includes(user)) { previa[previa.length - 1] = user; wildcard = true; }
  }
  // prèvia: una ronda; guanyadors al quadre
  const qMatches = [];
  const qp = shuffle(previa);
  for (let i = 0; i < qp.length; i += 2) qMatches.push({ a: qp[i], b: qp[i + 1], res: null });
  const seeds = field.slice(0, D.seeds).map((e, i) => ({ ...e, seed: i + 1 }));
  field.forEach(e => { const s = seeds.find(x => x.d === e.d && x.r === e.r); if (s) e.seed = s.seed; });
  return { tid: t.id, cat: t.cat, field, previa: qMatches, wildcard, rounds: [], userAlive: true, userRound: null, qualified: [] };
}
// Ordre estàndard de quadre
function bracketOrder(n) { let pos = [1]; while (pos.length < n) { const m = pos.length * 2; pos = pos.flatMap(p => [p, m + 1 - p]); } return pos; }
export function placeMainDraw(dr) {
  const D = DRAW[dr.cat];
  const field = dr.field.slice();
  // afegeix els classificats de la prèvia
  for (const q of dr.qualified) field.push(q);
  const lines = D.size === 48 ? 64 : D.size === 28 ? 32 : 8;
  const order = bracketOrder(lines);
  const seeded = field.filter(e => e.seed).sort((a, b) => a.seed - b.seed);
  const unseeded = shuffle(field.filter(e => !e.seed));
  // sorteig dins grups de caps de sèrie (3-4, 5-8, 9-16), com al Premier Padel
  const groups = [[1], [2], [3, 4], [5, 6, 7, 8], [9, 10, 11, 12, 13, 14, 15, 16]];
  const seedNumOf = {};
  for (const g of groups) {
    const ss = g.filter(n => n <= seeded.length);
    const perm = shuffle(ss);
    ss.forEach((n, i) => { seedNumOf[n] = seeded[perm[i] - 1]; });
  }
  const slots = new Array(lines).fill(null);
  const byeCount = lines - field.length;
  order.forEach((num, idx) => {
    if (num <= seeded.length) slots[idx] = seedNumOf[num];
    else if (num > lines - byeCount) slots[idx] = "BYE";
  });
  for (let i = 0; i < lines; i++) if (slots[i] === null) slots[i] = unseeded.shift() || "BYE";
  dr.slots = slots;
  // primera ronda
  const first = [];
  for (let i = 0; i < lines; i += 2) first.push({ a: slots[i] === "BYE" ? null : slots[i], b: slots[i + 1] === "BYE" ? null : slots[i + 1], res: null });
  dr.rounds = [first];
  dr.roundKeys = lines === 64 ? ["R64", "R32", "R16", "QF", "SF", "F"] : lines === 32 ? ["R32", "R16", "QF", "SF", "F"] : ["QF", "SF", "F"];
  return dr;
}
export function isUserEntry(e) { return e && e.user; }
// Simula tots els partits d'una ronda menys el de l'usuari
export function simRound(dr, ri) {
  for (const m of dr.rounds[ri]) {
    if (m.res) continue;
    if (isUserEntry(m.a) || isUserEntry(m.b)) { if (!m.a || !m.b) m.res = { w: m.a || m.b, l: null, score: "Exempt" }; continue; }
    if (!m.a && !m.b) { m.res = { w: null, l: null, score: "" }; continue; }
    if (!m.a || !m.b) { m.res = { w: m.a || m.b, l: null, score: "Exempt" }; continue; }
    m.res = simMatch(m.a, m.b);
  }
}
export function nextRound(dr) {
  const cur = dr.rounds[dr.rounds.length - 1];
  if (cur.length === 1) return false;
  const nx = [];
  for (let i = 0; i < cur.length; i += 2) nx.push({ a: cur[i].res?.w || null, b: cur[i + 1].res?.w || null, res: null });
  dr.rounds.push(nx);
  return true;
}
export function userMatch(dr) {
  const ri = dr.rounds.length - 1;
  return dr.rounds[ri].find(m => !m.res && (isUserEntry(m.a) || isUserEntry(m.b))) || null;
}

// Simula un torneig sencer (quan l'usuari no hi juga)
export function simulateTournament(t) {
  const saved = S.partner; const dr = buildDraw({ ...t });
  // l'usuari no participa
  dr.field = dr.field.filter(e => !e.user); dr.previa = dr.previa.map(m => ({ a: m.a?.user ? null : m.a, b: m.b?.user ? null : m.b }));
  for (const m of dr.previa) { const r = simMatch(m.a, m.b); if (r.w) dr.qualified.push(r.w); }
  if (t.cat === "Finals") { const all = S.pairs.map(p => ({ ...p, rp: pairRacePoints(p), ep: pairPoints(p) })).sort((a, b) => b.rp - a.rp); dr.field = all.slice(0, 8).map((e, i) => ({ ...e, seed: i + 1 })); dr.qualified = []; }
  placeMainDraw(dr);
  for (let ri = 0; ; ri++) { simRound(dr, ri); if (!nextRound(dr)) break; }
  S.partner = saved;
  awardAI(t, dr);
  return dr;
}
// Punts per a la IA (rànquing «rodant» aproximat: decaïment 1/22 + punts guanyats)
export function awardAI(t, dr) {
  const P = POINTS[t.cat];
  const rankBefore = S.pairs.slice().sort((a, b) => pairPoints(b) - pairPoints(a)).map(p => pairKey(p.d, p.r));
  const topBefore = rankBefore.slice(0, 3);
  const rkB = (e) => e ? rankBefore.indexOf(pairKey(e.d, e.r)) + 1 || 99 : 99;
  const earned = {};
  const give = (e, key) => { if (!e) return; for (const id of [e.d, e.r]) if (id !== USER_ID) earned[id] = Math.max(earned[id] || 0, P[key] || 0); };
  for (const m of dr.previa) if (m.res && m.res.l) give(m.res.l, "Q");
  dr.rounds.forEach((round, ri) => {
    const key = dr.roundKeys[ri];
    for (const m of round) { if (m.res && m.res.l) give(m.res.l, key); }
  });
  const fin = dr.rounds[dr.rounds.length - 1][0];
  if (fin && fin.res && fin.res.w) give(fin.res.w, "W");
  const champ = fin?.res?.w;
  if (champ) for (const id of [champ.d, champ.r]) if (id !== USER_ID && S.players[id]) S.players[id].titles = (S.players[id].titles || 0) + 1;
  for (const p of PLAYERS) {
    const st = S.players[p.id];
    const e = earned[p.id] || 0;
    st.pts = Math.max(0, Math.round(st.pts * (1 - 1 / 22) + e));
    st.race += e;
  }
  computeBest();
  // esdeveniment per a les notícies: campió, finalista, marcador i sorpreses dels favorits
  const upsets = [];
  dr.rounds.forEach((round, ri) => { const key = dr.roundKeys[ri]; for (const m of round) { if (!m.res?.l || !m.res.w) continue; const k = pairKey(m.res.l.d, m.res.l.r); const rank = topBefore.indexOf(k); if (rank >= 0 && ["R64", "R32", "R16", "QF"].includes(key)) upsets.push({ pair: { d: m.res.l.d, r: m.res.l.r }, by: { d: m.res.w.d, r: m.res.w.r }, round: key, score: m.res.score, rank: rank + 1 }); } });
  // camí del campió (i del finalista) ronda per ronda: rival, rànquing del rival i marcador
  const pathOf = (e) => {
    if (!e) return [];
    const k = pairKey(e.d, e.r), out = [];
    const scan = (m, round) => { if (m.res?.w && m.res.l && pairKey(m.res.w.d, m.res.w.r) === k) out.push({ round, opp: { d: m.res.l.d, r: m.res.l.r }, oppRank: rkB(m.res.l), score: m.res.score }); };
    for (const m of dr.previa || []) scan(m, "Q");
    dr.rounds.forEach((round, ri) => { for (const m of round) scan(m, dr.roundKeys[ri]); });
    return out;
  };
  if (champ) pushEvent({ type: "result", path: pathOf(champ), runnerPath: fin.res.l ? pathOf(fin.res.l) : [], champRank: rkB(champ), runnerRank: rkB(fin.res.l), fromQ: (dr.previa || []).some(m => m.res?.w && pairKey(m.res.w.d, m.res.w.r) === pairKey(champ.d, champ.r)), tid: t.id, name: t.name, city: t.city, cat: t.cat, champ: { d: champ.d, r: champ.r }, runner: fin.res.l ? { d: fin.res.l.d, r: fin.res.l.r } : null, score: fin.res.score, champTop: topBefore.indexOf(pairKey(champ.d, champ.r)) + 1, upsets, userIn: !!dr.field.concat(dr.qualified || []).find(e => e && e.user) });
  S.played[t.id + S.season] = S.played[t.id + S.season] || { champion: champ ? { d: champ.d, r: champ.r } : null, sim: true };
  if (champ && !S.played[t.id + S.season].champion) S.played[t.id + S.season].champion = { d: champ.d, r: champ.r };
  return champ;
}
// Avança el calendari fins a l'índex i (simulant els intermedis)
export function advanceTo(i) {
  const cal = calendar();
  const sims = [];
  while (S.calIndex < i && S.calIndex < cal.length) { const t = cal[S.calIndex]; const dr = simulateTournament(t); sims.push({ t, champ: dr.rounds.at(-1)[0].res?.w }); S.calIndex++; marketTick(false); }
  if (S.calIndex >= CAL_2027.length) newSeason();
  save();
  return sims;
}
export function finishTournament(t, dr, userResult) {
  awardAI(t, dr);
  S.played[t.id + S.season] = { champion: userResult.champion, user: userResult };
  S.calIndex = t.idx + 1;
  marketTick(true, userResult);
  if (S.calIndex >= CAL_2027.length) newSeason();
  computeBest();
  save();
}
export function newSeason() {
  S.season += 1; S.calIndex = 0; S.race = 0;
  pushEvent({ type: "season", season: S.season });
  for (const id in S.players) { S.players[id].race = 0; S.players[id].titles = 0; }
}

// ───────── recompenses ─────────
export function awardUser(t, roundKey, isChampion) {
  const P = POINTS[t.cat];
  const key = isChampion ? "W" : roundKey;
  const p = P[key] || 0;
  if (p > 0) S.results.push({ t: t.id, name: t.name, season: S.season, date: t.startD.toISOString(), cat: t.cat, round: key, pts: p });
  S.race += p;
  // (el company suma els seus punts a awardAI, perquè forma part de l'entrada de la parella)
  const money = Math.round(p * 0.45 * (isChampion ? 1.3 : 1));
  S.vibores += money;
  if (isChampion) { S.titles.push({ t: t.id, name: t.name, cat: t.cat, season: S.season, partner: S.partner, trophy: t.trophy }); S.rep = clamp(S.rep + { P2: 4, P1: 7, Major: 12, Finals: 15 }[t.cat], 0, 100); }
  if (key === "F") S.finals++;
  const ph = S.partnerHist[S.partner] = S.partnerHist[S.partner] || { mp: 0, mw: 0, titles: 0, tourn: 0 };
  ph.tourn++; if (isChampion) ph.titles++;
  computeBest();
  save();
  return { fip: p, money };
}
export function matchReward(t, roundIdx, won, grade) {
  const mult = CAT_MULT[t ? t.cat : "P2"] || 1;
  const v = won ? Math.round((20 + roundIdx * 8) * mult + grade * 3) : Math.round(grade * 2);
  S.vibores += v;
  S.rep = clamp(S.rep + (won ? 0.8 : -0.4), 0, 100);
  return v;
}
export function entryFee(t) { return ENTRY_FEE[t.cat]; }

// ───────── preguntes ─────────
// Dificultat segons el rànquing de la parella rival (posició del rànquing de parelles)
export function rivalLevel(pair) {
  const all = S.pairs.slice().sort((a, b) => pairPoints(b) - pairPoints(a));
  const idx = all.findIndex(p => p.d === pair.d && p.r === pair.r) + 1 || all.length;
  if (idx <= 1) return 5; if (idx <= 3) return 4.6; if (idx <= 6) return 4; if (idx <= 10) return 3.5; if (idx <= 16) return 3; if (idx <= 25) return 2.5; if (idx <= 40) return 2; return 1.5;
}
export function pairRankIdx(pair) {
  const all = S.pairs.slice().sort((a, b) => pairPoints(b) - pairPoints(a));
  return all.findIndex(p => p.d === pair.d && p.r === pair.r) + 1;
}
const recent = [];
export function pickQuestion(lvl, opts = {}) {
  const units = opts.units || S.settings.units;
  let pool = QUESTIONS.filter(q => units.includes(q.u));
  if (opts.unit) { const pu = pool.filter(q => q.u === opts.unit); if (pu.length) pool = pu; }
  if (!pool.length) pool = QUESTIONS;
  const target = opts.star ? Math.min(5, Math.ceil(lvl) + 1) : lvl;
  const weights = pool.map(q => {
    const dd = Math.abs(q.d - target);
    let w = dd < 0.6 ? 6 : dd < 1.1 ? 3 : dd < 1.6 ? 1 : 0.15;
    if (opts.star && q.d < 4) w *= 0.2;
    if (recent.includes(q.id)) w *= 0.02;
    const wr = S.wrongQ[q.id] || 0; if (wr) w *= 1 + Math.min(3, wr) * 0.8; // repàs espaiat
    const seen = S.seenQ[q.id] || 0; w *= 1 / (1 + seen * 0.35);
    if (q.a) w *= 1.35; // casos pràctics de futbol, handbol, bàsquet…
    return w;
  });
  const tot = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * tot, q = pool[0];
  for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) { q = pool[i]; break; } }
  recent.push(q.id); if (recent.length > 60) recent.shift();
  return prepQ(q);
}
export function prepQ(q) {
  const idx = shuffle([0, 1, 2, 3]);
  return { ...q, opts: idx.map(i => q.o[i]), whys: idx.map(i => q.w[i]), correct: idx.indexOf(0) };
}
export function recordAnswer(q, outcome) {
  // outcome: "c" | "w" | "b"
  const st = S.stats; st.answered++;
  const bu = st.byUnit[q.u] = st.byUnit[q.u] || { c: 0, w: 0, b: 0 };
  S.seenQ[q.id] = (S.seenQ[q.id] || 0) + 1;
  if (outcome === "c") { st.correct++; bu.c++; S.xp += 6 + q.d * 4; if (q.d >= 4) S.rep = clamp(S.rep + 0.15, 0, 100); if (S.wrongQ[q.id]) { S.wrongQ[q.id]--; if (!S.wrongQ[q.id]) delete S.wrongQ[q.id]; } }
  else if (outcome === "w") { st.wrong++; bu.w++; S.xp = Math.max(0, S.xp - 2); S.wrongQ[q.id] = (S.wrongQ[q.id] || 0) + 1; }
  else { st.blank++; bu.b++; }
}
export function examGrade(c, w, n) { return n ? Math.max(0, (c - w / 3) / n * 10) : 0; }

// ───────── marcador de pàdel amb Star Point ─────────
export const FORMATS = {
  expres: { label: "Exprés · 1 set a 3 jocs", sets: 1, games: 3, tb: false, desc: "≈ 15–30 preguntes per partit" },
  estandard: { label: "Estàndard · 1 set a 6 jocs", sets: 1, games: 6, tb: true, desc: "≈ 30–60 preguntes, tie-break a 6-6" },
  pro: { label: "Pro · al millor de 3 sets", sets: 3, games: 6, tb: true, desc: "Com a la realitat (llarg!)" },
};
export class Score {
  constructor(fmtKey) { this.f = FORMATS[fmtKey] || FORMATS.expres; this.sets = [[0, 0]]; this.pts = [0, 0]; this.deuces = 0; this.tb = false; this.done = false; this.winner = null; this.setsWon = [0, 0]; }
  get star() { return !this.tb && this.pts[0] === 3 && this.pts[1] === 3 && this.deuces >= 3; }
  ptsLabel(i) {
    if (this.tb) return String(this.pts[i]);
    const [a, b] = this.pts;
    if (a >= 3 && b >= 3) { if (a === b) return this.deuces >= 3 ? "★" : "40"; return (i === 0 ? a > b : b > a) ? "AD" : "40"; }
    return ["0", "15", "30", "40"][this.pts[i]] || "40";
  }
  point(i) {
    if (this.done) return null;
    const o = 1 - i; const ev = { type: "point", who: i };
    if (this.tb) {
      this.pts[i]++;
      if (this.pts[i] >= 7 && this.pts[i] - this.pts[o] >= 2) return this._game(i, ev);
      return ev;
    }
    const [a, b] = this.pts;
    if (a === 3 && b === 3 && this.deuces >= 3) { return this._game(i, { ...ev, starPoint: true }); }
    if (this.pts[i] === 3 && this.pts[o] < 3) return this._game(i, ev);
    if (this.pts[i] === 4 && this.pts[o] === 3) return this._game(i, ev); // guanya amb avantatge
    this.pts[i]++;
    if (this.pts[0] === 4 && this.pts[1] === 4) { this.pts = [3, 3]; }
    if (this.pts[0] === 3 && this.pts[1] === 3) { this.deuces++; ev.deuce = this.deuces; if (this.deuces >= 3) ev.starNext = true; }
    return ev;
  }
  _game(i, ev) {
    const o = 1 - i; const s = this.sets[this.sets.length - 1];
    s[i]++; this.pts = [0, 0]; this.deuces = 0; ev.game = i;
    const G = this.f.games; let setWon = false;
    if (this.tb) { this.tb = false; setWon = true; }
    else if (!this.f.tb) setWon = s[i] >= G; // exprés: primer a G jocs
    else if (s[0] === G && s[1] === G) { this.tb = true; ev.tiebreak = true; }
    else if (s[i] >= G && s[i] - s[o] >= 2) setWon = true;
    if (setWon) {
      this.setsWon[i]++; ev.set = i;
      const need = Math.ceil(this.f.sets / 2);
      if (this.setsWon[i] >= need) { this.done = true; this.winner = i; ev.match = i; }
      else this.sets.push([0, 0]);
    }
    return ev;
  }
}


// ───────── mercat: rumors, fitxatges oficials, ofertes i «robatoris» de company ─────────
let evId = 0;
export function pushEvent(ev) { S.events = S.events || []; S.events.push({ ...ev, at: S.calIndex, season: S.season, id: Date.now() + "-" + (evId++) }); }
function pairRankOf(p) { return S.pairs.slice().sort((a, b) => pairPoints(b) - pairPoints(a)).findIndex(x => x === p) + 1; }
function sortedPairs() { return S.pairs.slice().sort((a, b) => pairPoints(b) - pairPoints(a)); }
// Intercanvi entre dues parelles IA: (d1,r1)+(d2,r2) → (d1,r2)+(d2,r1)
function aiSwap(a, b) {
  const pa = S.pairs.find(p => p.d === a.d && p.r === a.r), pb = S.pairs.find(p => p.d === b.d && p.r === b.r);
  if (!pa || !pb) return false;
  const n1 = { d: pa.d, r: pb.r }, n2 = { d: pb.d, r: pa.r };
  S.pairs = S.pairs.filter(p => p !== pa && p !== pb); S.pairs.push(n1, n2);
  return [n1, n2];
}
export function marketTick(userPlayed, userResult) {
  S.rumors = S.rumors || [];
  // 1) els rumors antics es confirmen o es desmenteixen
  const keep = [];
  for (const r of S.rumors) {
    if (S.calIndex - r.at < 1 && r.season === S.season) { keep.push(r); continue; }
    const ok = Math.random() < 0.62;
    const involvesUser = [r.a.d, r.a.r, r.b.d, r.b.r].includes(S.partner);
    if (ok && !involvesUser) { const np = aiSwap(r.a, r.b); if (np) { pushEvent({ type: "official", pairs: np, top: r.top }); continue; } }
    pushEvent({ type: "denied", pair: { d: r.a.d, r: r.b.r }, top: r.top });
  }
  S.rumors = keep;
  // 2) rumors nous (de tant en tant afecten les parelles top)
  const sp = sortedPairs();
  const nNew = Math.random() < 0.7 ? (Math.random() < 0.25 ? 2 : 1) : 0;
  for (let k = 0; k < nNew; k++) {
    const top = Math.random() < 0.28;
    const i = top ? Math.floor(Math.random() * 6) : 4 + Math.floor(Math.random() * 24);
    const j = Math.min(sp.length - 1, i + 1 + Math.floor(Math.random() * 3));
    const a = sp[i], b = sp[j]; if (!a || !b || a === b) continue;
    if ([a.d, a.r, b.d, b.r].includes(S.partner)) continue;
    if (S.rumors.some(r => [r.a.d, r.a.r, r.b.d, r.b.r].some(x => [a.d, a.r, b.d, b.r].includes(x)))) continue;
    const r = { a: { d: a.d, r: a.r }, b: { d: b.d, r: b.r }, top: Math.min(i, j) < 6, at: S.calIndex, season: S.season };
    S.rumors.push(r);
    pushEvent({ type: "rumor", pair: { d: a.d, r: b.r }, other: { d: b.d, r: a.r }, from: [{ d: a.d, r: a.r }, { d: b.d, r: b.r }], top: r.top });
  }
  if (!userPlayed) { save(); return; }
  // 3) ofertes de jugadors per jugar amb tu i intents de «robar-te» el company
  S.inbox = S.inbox || [];
  // les ofertes no contestades caduquen
  for (const it of S.inbox) if (it.state === "pending" && it.kind === "offer" && S.calIndex - it.at >= 1) { it.state = "expired"; it.msgs.push({ me: false, text: "Ja he trobat parella per al proper torneig. Una altra vegada serà! 👋" }); }
  const need = S.profile.side === "D" ? "R" : "D";
  const urank = userPoints() > 0 ? playerRank(USER_ID) : 160;
  const repBoost = S.rep / 100;
  if (!S.firstOfferDone || Math.random() < 0.42 + repBoost * 0.2) {
    const lo = Math.max(1, Math.round(urank * (0.35 - repBoost * 0.2))), hi = Math.round(urank * 1.4 + 20);
    const cands = PLAYERS.filter(p => p.side === need && p.id !== S.partner).map(p => ({ id: p.id, rk: playerRank(p.id) })).filter(x => x.rk >= lo && x.rk <= hi);
    if (cands.length) {
      const c = pick(cands);
      S.firstOfferDone = true;
      S.inbox.unshift({ id: "o" + Date.now(), kind: "offer", from: c.id, state: "pending", at: S.calIndex, season: S.season, read: false, interest: 0, msgs: offerPitch(c.id), used: [] });
      pushEvent({ type: "offer_rumor", who: c.id });
    }
  }
  const pend = S.inbox.some(it => it.kind === "steal" && it.state === "pending");
  if (S.partner && !pend) {
    const lostEarly = userResult && !["W", "F", "SF"].includes(userResult.round);
    const pRk = playerRank(S.partner);
    const pStealBase = 0.18 + (lostEarly ? 0.14 : 0) + (pRk < urank ? 0.1 : -0.05);
    if (Math.random() < pStealBase) {
      // pretendent: jugador del teu costat amb més punts que tu
      const mySide = S.profile.side;
      const cands = PLAYERS.filter(p => p.side === mySide && pts(p.id) > userPoints() && playerRank(p.id) >= Math.max(1, pRk - 12) && playerRank(p.id) <= pRk + 25).map(p => p.id);
      if (cands.length) {
        const suitor = pick(cands);
        const ph = S.partnerHist[S.partner] || { mp: 0, mw: 0, titles: 0 };
        const adv = Math.log(pts(suitor) + pts(S.partner) + 50) - Math.log(userPoints() + pts(S.partner) + 50);
        const loyalty = Math.min(0.9, ph.titles * 0.18 + ph.mw * 0.02 + S.rep / 200);
        const pLeave = clamp(1 / (1 + Math.exp(-(adv * 2.2 - 0.2 - loyalty * 2))), 0.12, 0.9);
        const name = S.profile.nick || S.profile.name.split(" ")[0];
        S.inbox.unshift({ id: "s" + Date.now(), kind: "steal", from: S.partner, suitor, state: "pending", at: S.calIndex, season: S.season, read: false, pLeave, args: [],
          msgs: [{ me: false, text: pick([
            `${name}, t'he de ser sincer… ${PMAP[suitor].name} m'ha proposat jugar amb ell el proper torneig. M'ho estic pensant seriosament. 😬`,
            `Ei ${name}. Abans que ho llegeixis enlloc: m'ha trucat ${PMAP[suitor].name} per fer parella. Encara no he dit res, però em tempta…`,
            `Hola ${name}, tinc una oferta de ${PMAP[suitor].name} sobre la taula. No et vull enganyar: m'ho estic plantejant. 🤔`]) }] });
        pushEvent({ type: "steal_rumor", who: S.partner, suitor });
      }
    }
  }
  save();
}
// Arguments per convèncer el company que es quedi
export const RETAIN_ARGS = {
  friend: { label: "🤝 Som un equip: mira tot el que hem fet junts", cost: 0 },
  money: { label: "◆ Et dono una prima perquè et quedis", cost: -1 },
  ambition: { label: "🏆 Confia en mi: el proper torneig el guanyem", cost: 0 },
  release: { label: "👋 Si vols marxar, endavant", cost: 0 },
};
export function retainBonus(it) { return Math.round(Math.max(120, partnerReq(it.from).cost * 0.25 + 80)); }
export function retainArg(it, key) {
  const ph = S.partnerHist[it.from] || { mp: 0, mw: 0, titles: 0 };
  const name = S.profile.nick || S.profile.name.split(" ")[0];
  let delta = 0, reply = "", me = RETAIN_ARGS[key].label.replace(/^\S+\s/, "");
  if (key === "friend") { delta = -(0.08 + Math.min(0.35, ph.titles * 0.12 + ph.mw * 0.015)); reply = ph.titles ? `És veritat… ${ph.titles} títol${ph.titles > 1 ? "s" : ""} junts no s'obliden fàcilment.` : ph.mw ? `Hem guanyat ${ph.mw} partits junts, sí… però encara no hem tocat cap títol.` : `Bé… la veritat és que encara no hem guanyat gaire res junts.`; }
  if (key === "money") { const c = retainBonus(it); if (S.vibores < c) return { error: `Necessites ${c} ${CURRENCY}` }; S.vibores -= c; delta = -0.28; me = `T'ofereixo ${c} ${CURRENCY} de prima perquè et quedis.`; reply = `Uf, això és un detall important. Ho valoro molt. 💸`; }
  if (key === "ambition") { const lv = level(); delta = -(0.04 + S.rep / 260 + Math.min(0.2, lv / 80)); reply = S.rep > 40 ? `Amb el nivell que estàs mostrant… sí, m'ho crec.` : `Les paraules estan bé, però necessito veure resultats.`; }
  if (key === "release") { it.pLeave = 1; it.args.push(key); it.msgs.push({ me: true, text: "Si vols marxar, endavant. Et desitjo sort." }, { me: false, text: "Gràcies per entendre-ho, de debò. Ens veurem a la pista! 🙏" }); return decideSteal(it, true); }
  it.pLeave = clamp(it.pLeave + delta, 0.03, 0.97); it.args.push(key);
  it.msgs.push({ me: true, text: me }, { me: false, text: reply });
  save();
  return { ok: true, done: it.args.length >= 2 };
}
export function decideSteal(it, forced) {
  const leave = forced === true ? true : Math.random() < it.pLeave;
  it.state = leave ? "left" : "stayed";
  const name = S.profile.nick || S.profile.name.split(" ")[0];
  if (leave) {
    if (forced !== true) it.msgs.push({ me: false, text: `Ho he pensat molt, ${name}… He decidit acceptar l'oferta de ${PMAP[it.suitor].name}. Gràcies per tot, de debò. 💔` });
    // el company marxa amb el pretendent; l'antic company del pretendent queda sol
    const log = [];
    const sp = pairOf(it.suitor); const freed = [];
    if (sp) { S.pairs = S.pairs.filter(p => p !== sp); freed.push(sp.d === it.suitor ? sp.r : sp.d); }
    const P1 = PMAP[it.from], P2 = PMAP[it.suitor];
    S.pairs.push(P1.side === "D" ? { d: it.from, r: it.suitor } : { d: it.suitor, r: it.from });
    S.partner = null;
    cascade(freed, log);
    pushEvent({ type: "stolen", who: it.from, suitor: it.suitor, log });
  } else {
    it.msgs.push({ me: false, text: `Saps què? Em quedo amb tu. Anem a per totes! 💪🎾` });
    S.rep = clamp(S.rep + 2, 0, 100);
    pushEvent({ type: "retained", who: it.from, suitor: it.suitor });
  }
  save();
  return { ok: true, decided: true, leave };
}
export function answerOffer(it, accept) {
  if (accept) {
    if (!S.unlocked.includes(it.from)) S.unlocked.push(it.from);
    const log = setPartner(it.from);
    it.state = "accepted"; it.msgs.push({ me: true, text: "Fet! Juguem junts. 🙌" }, { me: false, text: "Genial!! Ens veiem a la pista. Anem a per ells! 🔥" });
    pushEvent({ type: "user_pair", who: it.from, log, viaOffer: true });
    save(); return log;
  }
  it.state = "rejected"; it.msgs.push({ me: true, text: "Gràcies per pensar en mi, però de moment continuo amb la meva parella." }, { me: false, text: "Cap problema, potser més endavant. Sort! 👍" });
  save(); return null;
}
export function pendingSteal() { return (S.inbox || []).find(it => it.kind === "steal" && it.state === "pending"); }
export function unreadCount() { return (S.inbox || []).filter(it => !it.read || it.state === "pending").length + Math.max(0, (S.news || []).length - (S.newsSeen || 0)); }


// ───────── xat amb els jugadors ─────────
const FLAGN = (c) => (COUNTRIES[c] ? COUNTRIES[c].n : c);
// «de» + país en català: d'Espanya, dels Emirats Àrabs, del Regne Unit, de França
export function deC(c) {
  const n = FLAGN(c);
  if (/^(Emirats|Països|Estats)/.test(n)) return "dels " + n;
  if (/^(Regne|Japó|Brasil|Paraguai|Uruguai|Marroc|Perú|Xile|Canadà|Qatar|Kuwait|Senegal|Mèxic)/.test(n)) return "del " + n;
  return /^[AEIOUÀÈÉÍÒÓÚH]/i.test(n) ? "d'" + n : "de " + n;
}
function userFacts() {
  const acc = S.stats.answered ? Math.round(S.stats.correct / S.stats.answered * 100) : 0;
  const urank = userPoints() > 0 ? playerRank(USER_ID) : null;
  return { acc, urank, titles: S.titles.length, lvl: level(), age: S.profile.age || null, country: S.profile.country, tourn: S.log.length };
}
function aiTitles(id) { return (S.players[id] && S.players[id].titles) || 0; }
// Missatges de la proposta: per què vol fer parella (edat, nacionalitat, experiència, títols, rànquing…)
export function offerReasons(id) {
  const p = PMAP[id], u = userFacts(), rk = playerRank(id), out = [];
  const myName = S.profile.nick || S.profile.name.split(" ")[0];
  if (p.c === u.country) out.push(`Som tots dos ${deC(p.c)} ${COUNTRIES[p.c]?.f || ""}: als tornejos de casa el públic ens empenyerà a cada punt.`);
  else out.push(`Jo soc ${deC(p.c)} ${COUNTRIES[p.c]?.f || ""} i tu ${deC(u.country)} ${COUNTRIES[u.country]?.f || ""}: una parella internacional ven molt i ens obre portes amb els patrocinadors.`);
  if (!p.age) out.push(rk <= 30 ? `Porto anys competint al màxim nivell i sé com es guanyen els partits igualats.` : `Estic en plena progressió i vull fer un salt amb algú que tingui ambició.`);
  else if (p.age >= 32) out.push(`Tinc ${p.age} anys i ${Math.max(6, p.age - 18)} temporades al circuit. Jo poso l'experiència i la lectura dels partits; tu, la frescor.`);
  else if (p.age <= 24) out.push(`Tinc ${p.age} anys i moltes ganes de créixer. Busco un projecte llarg, no una parella d'un sol torneig.`);
  else out.push(`Estic en el millor moment de la meva carrera (${p.age} anys) i vull aprofitar-lo amb algú que estigui a l'alça.`);
  if (u.age && p.age) { const d = Math.abs(u.age - p.age); out.push(d <= 3 ? `A més, tenim quasi la mateixa edat (${u.age} i ${p.age}): podem créixer junts molts anys.` : u.age < p.age ? `Tu ets més jove (${u.age}): veterania + joventut és la combinació que millor funciona al pàdel.` : `Tu tens més experiència que jo (${u.age} anys): m'aniria molt bé aprendre al teu costat.`); }
  if (u.titles) out.push(`Ja tens ${u.titles} títol${u.titles > 1 ? "s" : ""} al circuit. Vull jugar amb algú que sàpiga guanyar finals.`);
  if (aiTitles(id)) out.push(`Aquesta temporada ja he guanyat ${aiTitles(id)} torneig${aiTitles(id) > 1 ? "s" : ""}: sé el que cal per aixecar trofeus.`);
  if (u.acc >= 60 && S.stats.answered >= 20) out.push(`Encertes el ${u.acc}% dels punts. Amb aquest cap als Star Points, som molt perillosos.`);
  if (u.urank && u.urank < rk) out.push(`Tu ets el #${u.urank} i jo el #${rk}: amb tu puc fer el salt al rànquing, i et prometo deixar-m'hi la pell.`);
  else out.push(`Amb els meus ${fmt(pts(id))} punts, junts entraríem directament als quadres grans, sense passar per la prèvia.`);
  if (S.partner && pairOf(S.partner)) { const pr = PMAP[S.partner]; out.push(`Sé que jugues amb ${pr.name}, però crec que amb mi tens més recorregut. Pensa-t'ho, ${myName}.`); }
  return out;
}
function offerGoal(id) {
  const comb = Math.round(((userPoints() || 0) + pts(id)) / 2), rk = playerRank(id);
  return rk <= 12 ? "classificar-nos per a les Finals de Barcelona" : rk <= 40 || comb > 2500 ? "arribar als quarts dels Majors i lluitar pels P1" : "guanyar un P2 i entrar al top 50";
}
export function offerPitch(id) {
  const p = PMAP[id], name = S.profile.nick || S.profile.name.split(" ")[0];
  const rs = offerReasons(id);
  const picks = [rs[rs.length - 1 - (rs.length > 4 ? 1 : 0)], rs[1], rs[0]].filter((v, i, a) => v && a.indexOf(v) === i);
  return [
    { me: false, text: `Hola ${name}! Soc ${p.name}${p.nick ? ` («${p.nick}»)` : ""}, ${p.side === "D" ? "drive" : "revés"}, #${playerRank(id)} del món. Et vull proposar una cosa seriosa: jugar junts. 🎾` },
    { me: false, text: picks.slice(0, 2).join(" ") },
    { me: false, text: `${picks[2] ? picks[2] + " " : ""}El meu objectiu amb tu: ${offerGoal(id)}. Què me'n dius? Contesta'm aquí o decideix amb ✅ / ❌.` },
  ];
}
// Context per a la IA (rol del jugador)
export function chatContext(it) {
  const p = PMAP[it.from], u = userFacts(), uname = S.profile.name;
  const ph = S.partnerHist[it.from] || { mp: 0, mw: 0, titles: 0 };
  const base = `Ets ${p.name}${p.nick ? ` (sobrenom: ${p.nick})` : ""}, jugador professional de pàdel ${deC(p.c)}${p.age ? `, ${p.age} anys` : ""}, juga de ${p.side === "D" ? "drive" : "revés"}, número ${playerRank(it.from)} del rànquing FIP del joc (${fmt(pts(it.from))} punts). Parles amb ${uname} (${FLAGN(u.country)}${u.age ? `, ${u.age} anys` : ""}, ${u.urank ? `#${u.urank} del món` : "encara sense rànquing"}, nivell ${u.lvl}, ${u.titles} títols, ${u.acc}% d'encerts). Això és un joc d'estudi ambientat en un circuit de pàdel fictici (Star Point Tour); el personatge no és el jugador real.`;
  if (it.kind === "steal") return `${base} Ets el company actual de ${uname} (heu jugat ${ph.mp} partits junts, ${ph.mw} victòries, ${ph.titles} títols). ${PMAP[it.suitor].name} (#${playerRank(it.suitor)}) t'ha ofert jugar amb ell i t'ho estàs pensant. Ara mateix la probabilitat que marxis és del ${Math.round(it.pLeave * 100)}%. NO anunciïs encara si et quedes o marxes: digues el que en penses i que t'ho estàs pensant; la decisió la comunicaràs després. ${uname} intenta convèncer-te. Valora els seus arguments amb realisme: el vostre historial, els resultats, la seva ambició i el respecte. Una promesa de diners sense pagar-la no et convenç gaire (si vol pagar una prima, que faci servir el botó de prima). Si et falta al respecte, et molesta.`;
  if (it.kind === "offer") return `${base} Has escrit a ${uname} per proposar-li formar parella. Els teus motius: ${offerReasons(it.from).join(" ")} Objectiu: ${offerGoal(it.from)}. Respon les seves preguntes i defensa el projecte. Recorda-li que per decidir ha de prémer ✅ (acceptar) o ❌ (rebutjar).`;
  return `${base} Ets el company actual de ${uname} (heu jugat ${ph.mp} partits junts, ${ph.mw} victòries, ${ph.titles} títols). Xerreu de manera distesa sobre pàdel, els tornejos i l'estudi.`;
}
// Respostes locals (sense IA externa): detecta la intenció i respon com el jugador
const norm = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function localReply(it, text) {
  const t = norm(text), p = PMAP[it.from], name = S.profile.nick || S.profile.name.split(" ")[0];
  const ph = S.partnerHist[it.from] || { mp: 0, mw: 0, titles: 0 };
  const has = (re) => re.test(t);
  let intent = "other";
  if (has(/(traidor|idiota|imbecil|gilipoll|merda|mierda|capullo|pesat|inutil|cabron|fill de|vete a la)/)) intent = "insult";
  else if (has(/(si vols marxar|ves-te'n|vete|fes el que vulguis|com vulguis|marxa amb ell|endavant amb ell|que et vagi be|adeu|me da igual|m'es igual)/)) intent = "release";
  else if (has(/(diner|prima|vibor|pagar|pago|pagare|cobrar|euro|€|sou|dinero|regal)/)) intent = "money";
  else if (has(/(equip|junts|amist|amic|amigo|lleial|confianc|confia|sempre|famil|juntos|equipo|germa|hermano|projecte|estimo|quedat|queda't|no marxis|no te'n vagis)/)) intent = "loyalty";
  else if (has(/(guany|titol|campio|final|major|top|ranquing|ranking|millor|ganar|entren|estudi|nivell|p1|p2|punts)/)) intent = "ambition";
  else if (has(/^(si|vale|ok|d'acord|dacord|fet|accepto|vinga|som-hi|perfecte|endavant|claro|i tant)\b/)) intent = "accept";
  else if (has(/^(no\b|ni parlar|no gracies|gracies pero|millor no)/)) intent = "reject";
  else if (has(/(\?|per que|perque|quant|qui |com |quin|quina|on )/)) intent = "question";
  else if (has(/^(hola|ei|bones|bon dia|hey|que tal|bona tarda|ep)/)) intent = "greet";
  const r = (arr) => pick(arr);
  let reply = "", persuasion = 0;
  if (it.kind === "steal" && it.state === "pending") {
    const sui = PMAP[it.suitor].name;
    if (intent === "insult") { persuasion = -0.7; reply = r([`Ostres, ${name}… si em parles així em poses molt fàcil la decisió. 😒`, `No cal parlar així. Ara sí que m'estic plantejant marxar amb ${sui}.`]); }
    else if (intent === "release") { reply = r([`Gràcies per entendre-ho, de debò. Ens veurem a la pista! 🙏`, `Ets un crack per dir-m'ho així. Sort, ${name}! 🙏`]); }
    else if (intent === "money") { persuasion = 0.12; reply = r([`Els diners ajuden, no t'enganyaré… però vull veure-ho fet, no només paraules. 💸`, `Una prima? Si de veritat la vols oferir, fes-ho i ho valoraré.`]); }
    else if (intent === "loyalty") { persuasion = 0.22 + Math.min(0.35, ph.titles * 0.12 + ph.mw * 0.015); reply = ph.titles ? r([`Tens raó… ${ph.titles} títol${ph.titles > 1 ? "s" : ""} junts no s'obliden. Això pesa molt. 💙`, `Hem viscut moltes coses junts. Ho tindré molt en compte.`]) : ph.mw ? r([`Hem guanyat ${ph.mw} partits junts, sí… però encara no hem tocat cap títol.`, `M'agrada el bon rotllo que tenim, però també vull resultats.`]) : r([`Bé… la veritat és que encara no hem fet gaire res junts.`, `Ho entenc, però encara no hem tingut temps de construir res.`]); }
    else if (intent === "ambition") { persuasion = 0.1 + S.rep / 220 + Math.min(0.2, level() / 80); reply = S.rep > 40 ? r([`Amb el nivell que estàs mostrant… m'ho crec. 💪`, `Si jugues com als últims partits, podem anar molt lluny.`]) : r([`Les paraules estan bé, però necessito veure resultats.`, `Tothom diu que guanyarà… demostra-m'ho a la pista.`]); }
    else if (intent === "question") { reply = r([`${sui} és el #${playerRank(it.suitor)} del món i em diu que podem entrar directes als quadres grans. És una oferta forta.`, `M'ofereix un projecte per lluitar pels P1 i els Majors. Per això m'ho estic pensant.`]); }
    else if (intent === "greet") { reply = r([`Ei ${name}. Suposo que ja saps per què t'escric…`, `Hola… tenim una conversa pendent, oi?`]); }
    else { persuasion = 0.04; reply = r([`Entenc el que dius. Dona'm un moment per pensar-ho.`, `Hmm… no sé, ${name}. Convence'm.`, `D'acord, ho tindré en compte.`]); }
  } else if (it.kind === "offer" && it.state === "pending") {
    const reasons = offerReasons(it.from); it.used = it.used || [];
    const fresh = reasons.find(x => !it.used.includes(x)) || pick(reasons); it.used.push(fresh);
    if (intent === "insult") { persuasion = -0.6; reply = `Vaja… no esperava aquesta resposta. Si no t'interessa, prem ❌ i ja està.`; }
    else if (intent === "accept") { reply = `Genial!! 🙌 Doncs prem el ✅ i ho fem oficial ara mateix.`; }
    else if (intent === "reject") { reply = `Entesos. Si ho tens clar, prem la ❌. Però que sàpigues que la porta queda oberta.`; }
    else if (intent === "money") { reply = `No et demano res: el fitxatge va de franc. Només vull jugar amb tu.`; }
    else if (intent === "question" && /(edat|anys|quants anys)/.test(t)) { reply = `${p.age ? `Tinc ${p.age} anys.` : "Prou jove per a molts anys de circuit i prou gran per saber el que vull. 😉"} ${fresh}`; }
    else if (intent === "question" && /(on|d'on|pais|nacional)/.test(t)) { reply = `Soc ${deC(p.c)} ${COUNTRIES[p.c]?.f || ""}. ${fresh}`; }
    else if (intent === "question" && /(ranquing|ranking|punts|nivell)/.test(t)) { reply = `Ara mateix soc el #${playerRank(it.from)} amb ${fmt(pts(it.from))} punts. ${fresh}`; }
    else if (intent === "question" || intent === "other") { reply = fresh; }
    else if (intent === "greet") { reply = `Ei! ${fresh}`; }
    else { reply = `${fresh} Pensa-t'ho i decideix amb ✅ o ❌.`; }
  } else {
    if (intent === "insult") reply = `Ei, tranquil… mal dia? 😅`;
    else if (intent === "ambition") reply = r([`Som-hi! El proper torneig el treballem al màxim. 💪`, `Jo hi crec. Tu repassa les errades i jo m'encarrego de la xarxa. 😉`]);
    else if (intent === "loyalty") reply = r([`Igualment, ${name}! Formem un bon equip. 💙`, `Això és el que m'agrada sentir. Junts! 🤝`]);
    else if (intent === "question") reply = r([`Bona pregunta… crec que la clau és no regalar punts als Star Points.`, `Doncs mira, jo diria que sí. Però ho veurem a la pista!`]);
    else if (intent === "greet") reply = r([`Ei ${name}! Tot bé? A punt per al proper torneig? 🎾`, `Hola! Com va l'estudi? 📚`]);
    else reply = r([`Jaja, totalment. 😄`, `Ho tindré en compte!`, `Molt bé! Ens veiem a l'entrenament.`]);
  }
  return { reply, persuasion, intent };
}
// Aplica un missatge de l'usuari i la resposta (local o IA) a la conversa
export function chatTurn(it, text, res) {
  it.msgs.push({ me: true, text }, { me: false, text: res.reply });
  it.read = true;
  const pers = clamp(+res.persuasion || 0, -1, 1);
  if (it.kind === "steal" && it.state === "pending") {
    if (res.intent === "release") { it.pLeave = 1; it.args.push("release"); save(); return { decided: true, ...decideSteal(it, true) }; }
    const cap = res.intent === "money" ? 0.15 : 1;
    it.pLeave = clamp(it.pLeave - Math.min(cap, pers) * 0.3, 0.03, 0.97);
    if (["loyalty", "ambition", "money", "insult"].includes(res.intent) || Math.abs(pers) > 0.15) it.args.push("chat");
    save(); return { done: it.args.length >= 2 };
  }
  if (it.kind === "offer" && it.state === "pending") it.interest = (it.interest || 0) + pers;
  save(); return {};
}
