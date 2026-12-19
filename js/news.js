// Notícies del circuit Star Point. Diaris FICTICIS (inspirats en l'estil de la premsa esportiva),
// generats a partir del que passa al joc: resultats, cròniques, rumors, fitxatges i mercat.
import * as E from "./engine.js";
import { PAIRS_2027 } from "./data/players.js";

export const OUTLETS = {
  bandeja: { name: "DIARIO BANDEJA", short: "BANDEJA", color: "#d61f2c", ink: "#fff", lang: "es", style: "hype" },
  smash:   { name: "SMASH", short: "SMASH", color: "#0b4fb3", ink: "#fff", lang: "es", style: "serious" },
  vibora:  { name: "MUNDO VÍBORA", short: "MUNDO VÍBORA", color: "#16325c", ink: "#ffd24a", lang: "es", style: "serious" },
  puntdor: { name: "EL PUNT D'OR", short: "PUNT D'OR", color: "#0f766e", ink: "#fff", lang: "ca", style: "local" },
  volea:   { name: "LA VOLEA", short: "LA VOLEA", color: "#2f8fd8", ink: "#fff", lang: "ar", style: "hype" },
  tv:      { name: "STAR POINT TV", short: "SP TV", color: "#b8862b", ink: "#fff", lang: "es", style: "official" },
};
const HYPE = ["BOMBAZO EN EL PÁDEL MUNDIAL 💣🚨", "¡TERREMOTO EN EL CIRCUITO! 🌋🚨", "LO NUNCA VISTO 😱", "¡ESCÁNDALO EN EL MERCADO! 🚨🔥", "BOMBA DE MERCADO 💣💣", "¡SE ROMPE! 💔", "¡NOTICIÓN! 🗞️🔥", "ATENCIÓN, MUNDO DEL PÁDEL ⚠️"];
const HYPE_WIN = ["¡HISTÓRICO! 🏆✨", "¡INTRATABLES! 👑🔥", "¡RECITAL! 🎾💥", "¡QUÉ BESTIAS! 🦾", "MODO LEYENDA 🐐"];
const HYPE_UPSET = ["¡TERREMOTO! 🌋", "¡CAMPANADA HISTÓRICA! 🔔", "¡SE CAEN LOS FAVORITOS! 😱", "¡SORPRESÓN! 🤯"];
const RN_ES = { Q: "la previa", R64: "primera ronda", R32: "dieciseisavos", R16: "octavos", QF: "cuartos", SF: "semifinales", F: "la final", W: "la final" };
const RN_CA = { Q: "la prèvia", R64: "primera ronda", R32: "setzens", R16: "vuitens", QF: "quarts", SF: "semifinals", F: "la final", W: "la final" };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const P = (id) => E.player(id);
const PARTICLES = ["Di", "De", "Del", "Da", "Dal", "Van", "Von", "La", "Le", "Dos", "Das"];
const sur = (id) => { const p = P(id); if (!p) return "?"; const w = p.name.trim().split(/\s+/); return w.length >= 3 && PARTICLES.includes(w[w.length - 2]) ? w.slice(-2).join(" ") : w[w.length - 1]; };
const full = (id) => P(id)?.name || "?";
const pair = (p) => `${sur(p.d)} y ${sur(p.r)}`;
const pairCa = (p) => `${sur(p.d)} i ${sur(p.r)}`;
const nickOf = (p) => { const n = E.pairNick(p); return n && n.real ? n.nick : null; };
const label = (p) => nickOf(p) ? `los ${nickOf(p)}` : pair(p);
const isUserPair = (p) => p && (p.d === E.USER_ID || p.r === E.USER_ID);
const isTopPlayer = (id) => id !== E.USER_ID && E.playerRank(id) <= 8;
const BGS = ["arena1", "arena2", "arena3", "arena4", "finals_court"];

function add(n) {
  const S = E.S;
  S.news = S.news || [];
  n.id = n.id || "n" + Date.now() + Math.random().toString(36).slice(2, 6);
  n.season = S.season; n.at = S.calIndex;
  n.bg = n.bg || pick(BGS);
  S.news.unshift(n);
  if (S.news.length > 140) { S.news.length = 140; }
}

export function flush() {
  const S = E.S; if (!S) return 0;
  let n = 0;
  let seeded = false;
  if (!S.newsSeeded) { S.newsSeeded = true; n += seed(); seeded = true; }
  const evs0 = S.events || []; S.events = [];
  // els resultats (campions) es processen al final perquè quedin a dalt de tot
  const evs = evs0.filter(e => e.type !== "result").concat(evs0.filter(e => e.type === "result"));
  for (const ev of evs) { try { n += handle(ev) || 0; } catch (e) { console.warn("news", e); } }
  if (seeded) { const i = S.news.findIndex(x => x.real); if (i > 0) S.news.unshift(S.news.splice(i, 1)[0]); } // l'últim campió real, a dalt de tot
  // fites de rànquing de l'usuari
  const r = E.userPoints() ? E.playerRank(E.USER_ID) : null;
  S.lastMilestone = S.lastMilestone || 999;
  for (const m of [100, 50, 25, 10, 5, 1]) {
    if (r && r <= m && S.lastMilestone > m) {
      S.lastMilestone = m;
      add(m <= 10 ? { outlet: "bandeja", kind: "milestone", hype: m === 1 ? "¡NÚMERO 1 DEL MUNDO! 👑🌍" : "¡NUEVA ESTRELLA! ⭐🚀", title: `${full(E.USER_ID)} ya es top ${m} del ranking FIP`, sub: `Con ${E.fmt(E.userPoints())} puntos, el fenómeno del circuito Star Point no para de crecer.`, body: [`El ranking FIP confirma lo que se veía en la pista: ${full(E.USER_ID)} entra en el top ${m} mundial después de una racha espectacular.`, `Su secreto, según su entorno: horas de estudio, cabeza fría en los Star Points y una precisión que asusta a cualquier rival.`], ids: [E.USER_ID, S.partner].filter(Boolean) }
        : { outlet: "puntdor", kind: "milestone", title: `${full(E.USER_ID)} entra al top ${m} del rànquing FIP`, sub: `Ja suma ${E.fmt(E.userPoints())} punts i continua escalant posicions.`, body: [`Bona notícia per al pàdel de casa: ${full(E.USER_ID)} ja és top ${m} del món.`, `El següent objectiu és clar: seguir sumant als tornejos grans i colar-se a les Finals.`], ids: [E.USER_ID] });
      n++; break;
    }
  }
  E.save();
  return n;
}

// Notícies de pretemporada i missatge de benvinguda (perquè no estigui buit al començar)
function seed() {
  const S = E.S; let n = 0;
  const has = (p) => E.player(p.d) && E.player(p.r);
  const items = [];
  // Últim torneig real abans de la temporada: Finals 2026 (Barcelona). Només fets verificats.
  if (E.player("lebron") && E.player("augsburger")) items.push({ outlet: "bandeja", kind: "champion", hype: "¡CAMPEONES DE LAS FINALS! 🏆🔥", real: true,
    title: "Lebrón y Augsburger tumban a los Golden Boys y se coronan en Barcelona", sub: "Final ganada 7-5, 6-7, 7-6 ante Tapia y Coello en casi tres horas.",
    body: ["Juan Lebrón y Leo Augsburger cerraron la temporada 2026 como campeones de las Finals de Barcelona, el torneo de maestros que reúne a las ocho mejores parejas del año.",
      "En la final del Palau Sant Jordi derrotaron a Agustín Tapia y Arturo Coello, la pareja número 1 del mundo, por 7-5, 6-7 y 7-6, en un partido que se fue casi a las tres horas.",
      "Un título que los coloca como gran amenaza para los Golden Boys de cara a la temporada " + S.season + ".",
      "Resultado real de las Premier Padel Finals 2026 (13 de diciembre de 2026). A partir de aquí, las noticias del circuito Star Point se generan con lo que pase en el juego."],
    ids: ["lebron", "augsburger"], tag: "CRÓNICA", bg: "finals_court" });
  const gb = PAIRS_2027.find(p => p.d === "coello");
  if (gb && has(gb)) items.push({ outlet: "bandeja", kind: "preview", hype: "LOS GOLDEN BOYS NO PERDONAN 👑", title: `Coello y Tapia arrancan ${S.season} como los grandes favoritos`, sub: `Número 1 del ranking y con un objetivo claro: seguir dominando el circuito Star Point.`,
    body: [`Arturo Coello y Agustín Tapia empiezan la temporada ${S.season} en lo más alto del ranking FIP.`, `Todas las parejas del circuito tienen el mismo objetivo: encontrar la manera de tumbarlos. Quien lo consiga, abrirá todas las portadas.`], ids: ["coello", "tapia"], tag: "PREVIA" });
  for (const p of PAIRS_2027) {
    if (!has(p) || p.status === "confirmada" && !p.note) continue;
    if (p.d === "coello") continue;
    const top = isTopPlayer(p.d) || isTopPlayer(p.r);
    if (p.status === "confirmada") items.push({ outlet: top ? "bandeja" : "tv", kind: "official", hype: top ? pick(HYPE) : "OFICIAL ✅", title: `OFICIAL: ${full(p.d)} y ${full(p.r)} jugarán juntos en ${S.season}`, sub: p.note && !/Campions/.test(p.note) ? "Una de las parejas nuevas de la temporada." : "La pareja continúa.",
      body: [`Ya es oficial: ${full(p.d)} y ${full(p.r)} formarán pareja en el circuito Star Point ${S.season}.`, `Su debut juntos será una de las grandes atracciones de los primeros torneos.`], ids: [p.d, p.r], tag: "OFICIAL" });
    else if (p.status === "esperada") items.push({ outlet: top ? "volea" : pick(["smash", "vibora"]), kind: "rumor", hype: top ? pick(HYPE) : null, title: `${full(p.d)} y ${full(p.r)}, la pareja que todos esperan`, sub: `${p.note ? p.note.replace("Pendent d'anunci oficial", "Falta el anuncio oficial").replace("Anunciada per Arce", "El propio Arce lo ha dejado caer").replace("Retorn d'una parella coneguda", "Vuelve una pareja conocida") : "Falta el anuncio oficial"}.`,
      body: [`Todo apunta a que ${full(p.d)} y ${full(p.r)} jugarán juntos esta temporada.`, `Si se confirma, será una de las parejas a seguir en los primeros torneos del calendario.`], ids: [p.d, p.r], tag: "RUMOR" });
    else items.push({ outlet: "smash", kind: "rumor", title: `Se cocina la pareja ${pair(p)}`, sub: `${p.note ? p.note.replace("Continuïtat: ja jugaven junts el 2026", "Ya jugaron juntos en 2026").replace("Continuïtat 2026", "Ya jugaron juntos en 2026").replace("Historial: van jugar junts el 2025", "Ya fueron pareja en 2025").replace("Veterania (42) + jove promesa (23)", "Veteranía y juventud: 42 y 23 años").replace("Rànquing proper (22–23)", "Muy cerca en el ranking") : ""}.`,
      body: [`Varias fuentes sitúan a ${full(p.d)} y ${full(p.r)} juntos para el inicio de temporada.`, `De momento no hay confirmación oficial.`], ids: [p.d, p.r], tag: "RUMOR" });
  }
  if (S.partner && !(S.events || []).some(e => e.type === "user_pair")) items.unshift({ outlet: "puntdor", kind: "official", title: `${full(E.USER_ID)} debuta al circuit Star Point amb ${full(S.partner)}`, sub: `Nova parella per a la temporada ${S.season}.`,
    body: [`${full(E.USER_ID)} fa el salt al circuit professional i ho fa al costat de ${full(S.partner)}.`, `L'objectiu: sumar punts FIP als P2, desbloquejar els P1 i els Majors i, algun dia, plantar cara als Golden Boys.`], ids: [E.USER_ID, S.partner], tag: "OFICIAL" });
  items.unshift({ outlet: "tv", kind: "season", hype: "ARRANCA LA TEMPORADA 🎾", title: `Todo listo para la temporada ${S.season} del circuito Star Point`, sub: `25 torneos, Majors, P1, P2 y las Finals como gran objetivo.`,
    body: [`El circuito vuelve con nuevas parejas y muchas cuentas pendientes.`, `La Race arranca de cero: solo las 8 mejores parejas del año jugarán las Finals.`], ids: topIds(2), tag: "OFICIAL" });
  for (const it of items.reverse()) { add(it); n++; }
  if (S.partner) {
    const pn = E.player(S.partner);
    S.inbox = S.inbox || [];
    S.inbox.unshift({ id: "w" + Date.now(), kind: "info", from: S.partner, state: "info", read: false,
      msgs: [{ me: false, text: `Ei ${S.profile.nick || S.profile.name.split(" ")[0]}! Soc ${pn.name.split(" ")[0]}. Content de començar junts aquesta temporada! 🎾` },
             { me: false, text: `Aquí rebràs els missatges del circuit: jugadors que et proposin fer parella i… algun que intenti endur-se'm 😅. Si passa, parla amb mi abans que decideixi!` }] });
  }
  return n;
}

function handle(ev) {
  const S = E.S;
  switch (ev.type) {
    case "result": {
      const r = resultNews(ev);
      const i = S.news.findIndex(x => x.kind === "champion" && x.tid === ev.tid);
      if (i > 0) S.news.unshift(S.news.splice(i, 1)[0]); // el campió, primer
      return r;
    }
    case "match": return 0;
    case "rumor": {
      const a = ev.pair, top = ev.top || isTopPlayer(a.d) || isTopPlayer(a.r);
      add({ outlet: top ? pick(["bandeja", "volea"]) : pick(["smash", "vibora"]), kind: "rumor", hype: top ? pick(HYPE) : null,
        title: top ? `${full(a.d)} y ${full(a.r)}, a un paso de unir fuerzas` : `Rumores: ${pair(a)} podrían formar pareja`,
        sub: `Fuentes cercanas a ambos jugadores aseguran que hay conversaciones avanzadas. Eso rompería ${pair(ev.from[0])} y ${pair(ev.from[1])}.`,
        body: [`El mercado del circuito Star Point se mueve. Según ha podido saber este diario, ${full(a.d)} y ${full(a.r)} se han reunido para estudiar la posibilidad de jugar juntos los próximos torneos.`,
          `Si se confirma, se romperían dos parejas a la vez: ${pair(ev.from[0])} y ${pair(ev.from[1])}. ${top ? "Un movimiento que cambiaría por completo el mapa de la zona alta del ranking." : "Un movimiento que podría alterar los cabezas de serie de los próximos cuadros."}`,
          `Por ahora, ninguna de las partes ha querido confirmar ni desmentir la información.`], ids: [a.d, a.r], tag: "RUMOR" });
      return 1;
    }
    case "official": {
      const [n1, n2] = ev.pairs; const top = ev.top || [n1.d, n1.r, n2.d, n2.r].some(isTopPlayer);
      add({ outlet: top ? "bandeja" : "tv", kind: "official", hype: top ? pick(HYPE) : "OFICIAL ✅",
        title: `OFICIAL: ${pair(n1)} y ${pair(n2)}, nuevas parejas`,
        sub: `Se confirma el intercambio de compañeros. Las dos nuevas parejas debutan en el próximo torneo.`,
        body: [`Ya es oficial. Tras varios días de rumores, ${full(n1.d)} jugará junto a ${full(n1.r)}, mientras que ${full(n2.d)} formará pareja con ${full(n2.r)}.`,
          `La organización del circuito Star Point ha recibido ya las nuevas inscripciones, que modificarán los cabezas de serie del próximo cuadro.`], ids: [n1.d, n1.r], tag: "OFICIAL" });
      return 1;
    }
    case "denied": {
      add({ outlet: "smash", kind: "denied", title: `${sur(ev.pair.d)} desmiente los rumores: «Sigo con mi compañero»`, sub: `La posible unión con ${sur(ev.pair.r)} queda descartada, al menos por ahora.`,
        body: [`El entorno de ${full(ev.pair.d)} ha frenado en seco las informaciones que lo situaban junto a ${full(ev.pair.r)}.`, `El mercado, eso sí, sigue abierto y no se descartan movimientos en los próximos torneos.`], ids: [ev.pair.d], tag: "DESMENTIDO" });
      return 1;
    }
    case "user_pair": {
      const brk = (ev.log || []).find(x => x.type === "break");
      const me = E.USER_ID, pa = ev.who;
      const top = isTopPlayer(pa);
      add({ outlet: top ? "bandeja" : "puntdor", kind: "official", hype: top ? pick(HYPE) : null,
        title: top ? `OFICIAL: ${full(pa)} elige a ${full(me)} como nuevo compañero` : `${full(me)} i ${full(pa)}, nova parella del circuit`,
        sub: top ? `${brk ? `Rompe con ${full(brk.who)} y` : "Y"} apuesta por la sensación del circuito.` : `${brk ? `${full(brk.who)} es queda sense company i ja busca parella.` : "Debutaran junts al proper torneig."}`,
        body: top ? [`Movimiento inesperado en el circuito Star Point: ${full(pa)} ${brk ? `deja a ${full(brk.who)} y ` : ""}formará pareja con ${full(me)} a partir del próximo torneo.`, `«Es un proyecto ilusionante», aseguran desde su entorno. La pareja apunta directamente a los puestos de cabeza de serie.`]
          : [`${full(me)} ja té nou company: ${full(pa)}${brk ? `, que deixa ${full(brk.who)}` : ""}.`, `El mercat es mou i el quadre del proper torneig es reorganitza amb els jugadors que han quedat sols.`],
        ids: [me, pa], tag: "OFICIAL" });
      return 1;
    }
    case "stolen": {
      const top = isTopPlayer(ev.who) || isTopPlayer(ev.suitor);
      add({ outlet: top ? "bandeja" : "volea", kind: "stolen", hype: pick(HYPE),
        title: `${full(ev.who)} deja a ${full(E.USER_ID)} y se marcha con ${full(ev.suitor)}`,
        sub: `El mercado no perdona: ${sur(ev.suitor)} se lleva al compañero de ${sur(E.USER_ID)}.`,
        body: [`Golpe sobre la mesa en el mercado del circuito Star Point. ${full(ev.who)} ha aceptado la oferta de ${full(ev.suitor)} y no seguirá junto a ${full(E.USER_ID)}.`,
          `${full(E.USER_ID)} tendrá que buscar nuevo compañero antes del próximo torneo. Su entorno asegura que «ya hay varias opciones encima de la mesa».`], ids: [ev.suitor, ev.who], tag: "MERCADO" });
      return 1;
    }
    case "retained": {
      add({ outlet: "puntdor", kind: "retained", title: `${full(ev.who)} rebutja ${full(ev.suitor)} i continua amb ${full(E.USER_ID)}`, sub: `«Aquí tenim un projecte», assegura l'entorn de la parella.`,
        body: [`L'oferta de ${full(ev.suitor)} no ha estat suficient. ${full(ev.who)} ha decidit continuar al costat de ${full(E.USER_ID)}.`, `Una mostra de confiança que reforça la parella de cara als propers tornejos.`], ids: [E.USER_ID, ev.who], tag: "MERCAT" });
      return 1;
    }
    case "steal_rumor": {
      add({ outlet: "volea", kind: "rumor", hype: isTopPlayer(ev.suitor) ? pick(HYPE) : null, title: `${full(ev.suitor)} tienta a ${full(ev.who)}`, sub: `El compañero de ${sur(E.USER_ID)} tiene una oferta encima de la mesa.`,
        body: [`Según varias fuentes, ${full(ev.suitor)} ha contactado con ${full(ev.who)} para jugar juntos los próximos torneos.`, `La decisión está en el aire y ${full(E.USER_ID)} intentará convencer a su compañero para que se quede.`], ids: [ev.suitor, ev.who], tag: "RUMOR" });
      return 1;
    }
    case "offer_rumor": return 0;
    case "season": {
      add({ outlet: "tv", kind: "season", hype: "ARRANCA LA TEMPORADA 🎾", title: `Comienza la temporada ${ev.season} del circuito Star Point`, sub: `25 torneos, Majors, P1, P2 y las Finals de Barcelona como gran objetivo.`,
        body: [`El circuito vuelve con las parejas listas para pelear por el número 1.`, `La Race se reinicia: solo las 8 mejores parejas del año jugarán las Finals.`], ids: topIds(2), tag: "OFICIAL" });
      return 1;
    }
  }
  return 0;
}
function topIds(n) { const l = E.rankingList().filter(x => x.id !== E.USER_ID).slice(0, n); return l.map(x => x.id); }

// Crònica del camí d'una parella fins al títol, en castellà (to segons el rànquing)
const RN_TO = { Q: "en la previa", R64: "en primera ronda", R32: "en dieciseisavos", R16: "en octavos", QF: "en cuartos", SF: "en semifinales", F: "en la final" };
const sets = (sc) => (sc || "").split(" ").filter(x => /^\d+-\d+$/.test(x));
const tough = (sc) => sets(sc).length >= 3;
const rkTxt = (r) => r && r < 99 ? ` (n.º ${r})` : "";
function pathParagraphs(ev, champ) {
  const path = (ev.path || []).filter(x => x.score && x.score !== "Exempt" && x.score !== "W.O.");
  if (!path.length) return [];
  const lines = path.map(x => `${RN_TO[x.round] || x.round} superaron a ${pair(x.opp)}${rkTxt(x.oppRank)} por ${x.score}`);
  const lostSets = path.filter(x => tough(x.score)).length;
  const bye = (ev.path || []).some(x => x.score === "Exempt") || (ev.champRank && ev.champRank <= 16 && path[0] && path[0].round !== "R64" && path[0].round !== "Q");
  const out = [];
  out.push(`El camino hacia el título: ${bye ? "tras estrenarse directamente en el cuadro, " : ""}${lines.slice(0, -1).join("; ")}${lines.length > 1 ? "; y " : ""}${lines.at(-1).replace(/^en la final superaron/, "en la final derrotaron")}.`);
  const best = path.filter(x => x.round !== "F").sort((a, b) => a.oppRank - b.oppRank)[0];
  if (lostSets === 0) out.push(`Un torneo sin ceder un solo set: ${path.length} partido${path.length > 1 ? "s" : ""} y ${path.length} victoria${path.length > 1 ? "s" : ""} en dos mangas. Pleno absoluto.`);
  else if (lostSets >= 3) out.push(`No fue un camino de rosas: ${lostSets} de sus ${path.length} partidos se fueron al tercer set. Sufrieron, pero supieron competir en los momentos clave.`);
  else out.push(`Solo ${lostSets === 1 ? "un partido se les complicó" : "dos partidos se les complicaron"} hasta el tercer set${best ? `; la gran prueba fue ${RN_TO[best.round]} ante ${pair(best.opp)}${rkTxt(best.oppRank)}` : ""}.`);
  return out;
}
function rankTone(ev) {
  const r = ev.champRank || 99, nk = nickOf(ev.champ), who = nk ? `los ${nk}` : pair(ev.champ);
  if (ev.fromQ) return { hype: "¡CUENTO DE HADAS! 🧚‍♂️✨", lead: `Venían de la previa y se van con el trofeo. ${cap(who)} firman una de las semanas más increíbles que se recuerdan en ${ev.city}.`, title: `¡De la previa al título! ${pair(ev.champ)} conquistan ${ev.name}` };
  if (r === 1) return { hype: pick(["LOS GOLDEN BOYS NO PERDONAN 👑", "¡INTRATABLES! 👑🔥", "MODO LEYENDA 🐐"]).replace("LOS GOLDEN BOYS", nk ? `LOS ${nk.toUpperCase()}` : "LOS NÚMERO 1"), lead: `La pareja número 1 del ranking cumple con el guion y suma otro título en ${ev.city}. Siguen siendo la referencia del circuito.`, title: `${cap(who)} siguen mandando: campeones en ${ev.city}` };
  if (r <= 3) return { hype: pick(HYPE_WIN), lead: `${cap(who)}, número ${r} del ranking de parejas, confirman su candidatura al trono con un título de prestigio en ${ev.city}.`, title: `${cap(who)} reinan en ${ev.city}` };
  if (r <= 8) return { hype: pick(["¡GOLPE SOBRE LA MESA! 👊🔥", "¡AVISO A LOS GRANDES! ⚠️"]), lead: `Sin ser los grandes favoritos (n.º ${r} del ranking), ${who} dan un golpe sobre la mesa y se llevan ${ev.name}.`, title: `${cap(who)} dan el golpe en ${ev.city}` };
  if (r <= 16) return { hype: pick(["¡SORPRESA MAYÚSCULA! 🤯", "¡CAMPANADA! 🔔"]), lead: `Nadie los tenía en las quinielas. ${cap(who)}, pareja número ${r}, sorprenden a todo el circuito y levantan el trofeo en ${ev.city}.`, title: `¡Sorpresa en ${ev.city}! ${pair(ev.champ)}, campeones` };
  return { hype: "¡HISTÓRICO! 🏆✨", lead: `Desde el puesto ${r} del ranking de parejas hasta lo más alto. ${cap(who)} firman la gran sorpresa de la temporada en ${ev.city}.`, title: `¡Histórico! ${pair(ev.champ)} ganan ${ev.name}` };
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function resultNews(ev) {
  let n = 0;
  const ch = ev.champ, ru = ev.runner, userChamp = isUserPair(ch), userRunner = isUserPair(ru);
  const sc = ev.score || "";
  if (userChamp) {
    add({ outlet: "bandeja", kind: "champion", hype: pick(HYPE_WIN), title: `${full(E.USER_ID)} y ${full(ch.d === E.USER_ID ? ch.r : ch.d)} conquistan ${ev.name}`,
      sub: `Final ganada ${sc} ante ${ru ? pair(ru) : "sus rivales"}. ¡Título para la sensación del circuito!`,
      body: [`¡Lo han vuelto a hacer! ${full(E.USER_ID)} levanta el trofeo de ${ev.name} en ${ev.city} tras ganar la final por ${sc}.`, ...pathParagraphs(ev, ch), `Una semana perfecta en la que el campeón resolvió los puntos decisivos con una precisión impresionante.`, `Con este título suma puntos clave en la Race y se consolida entre los nombres a seguir del circuito.`],
      ids: [ch.d, ch.r], tag: "CAMPEONES", tid: ev.tid });
    add({ outlet: "puntdor", kind: "champion", title: `Campions a ${ev.city}! ${pairCa(ch)} s'emporten el ${ev.cat === "Finals" ? "títol de les Finals" : ev.name}`, sub: `Final guanyada ${sc}.`,
      body: [`Un títol que fa història: ${full(E.USER_ID)} guanya ${ev.name}.`, `A la final van superar ${ru ? pairCa(ru) : "els rivals"} per ${sc}.`], ids: [ch.d, ch.r], tag: "CAMPIONS", tid: ev.tid });
    return 2;
  }
  const tone = rankTone(ev);
  const big = ev.cat === "Major" || ev.cat === "Finals" || (ev.champRank || 99) <= 3 || (ev.champRank || 99) > 8 || ev.fromQ;
  const ruTxt = ru ? `${full(ru.d)} y ${full(ru.r)}${rkTxt(ev.runnerRank)}` : "sus rivales";
  add({ outlet: big ? pick(["bandeja", "volea"]) : pick(["smash", "vibora"]), kind: "champion", hype: big ? tone.hype : null,
    title: tone.title, sub: ru ? `Ganan la final a ${pair(ru)} por ${sc}${tough(sc) ? " en un partido a tres sets" : ""}.` : `Título en ${ev.city}.`,
    body: [tone.lead, ...pathParagraphs(ev, ch),
      ru ? `En la final, ${full(ch.d)} y ${full(ch.r)} se impusieron a ${ruTxt} por ${sc}. ${tough(sc) ? "Un final de infarto que se decidió en el tercer set." : sets(sc).every(x => +x.split("-")[0] >= 6 && +x.split("-")[1] <= 3) ? "Un dominio absoluto en el partido decisivo." : "Una final seria y bien gestionada."}` : "",
      userRunner ? `${full(E.USER_ID)} se queda a las puertas, pero firma la mejor semana de su carrera.` : ru ? `Los subcampeones suman igualmente un buen botín de puntos para el ranking y la Race.` : ""].filter(Boolean),
    ids: [ch.d, ch.r], tag: "CRÓNICA", tid: ev.tid });
  n++;
  if (userRunner) {
    add({ outlet: "puntdor", kind: "runnerup", title: `${full(E.USER_ID)}, subcampió a ${ev.city}`, sub: `La final se li escapa davant ${pairCa(ch)} (${sc}).`,
      body: [`Setmana històrica per a ${full(E.USER_ID)}, que arriba a la final de ${ev.name}.`, `Hi cau davant ${pairCa(ch)}, però suma molts punts per al rànquing i la Race.`], ids: [ru.d, ru.r], tag: "SUBCAMPIONS", tid: ev.tid });
    n++;
  }
  for (const u of (ev.upsets || []).slice(0, 1)) {
    if (isUserPair(u.by)) continue;
    const nkU = nickOf(u.pair);
    add({ outlet: "volea", kind: "upset", hype: pick(HYPE_UPSET), title: `${nkU ? `Los ${nkU}` : pair(u.pair)} caen en ${RN_ES[u.round]} de ${ev.city}`, sub: `${pair(u.by)} dan la campanada (${u.score}).`,
      body: [`Nadie lo esperaba: ${full(u.pair.d)} y ${full(u.pair.r)}, número ${u.rank} del ranking de parejas, se despiden en ${RN_ES[u.round]}.`, `${full(u.by.d)} y ${full(u.by.r)} firmaron el partido de su vida para eliminar a uno de los grandes favoritos.`], ids: [u.by.d, u.by.r], tag: "SORPRESA", tid: ev.tid });
    n++;
  }
  return n;
}

// Crònica d'un partit de l'usuari (la crida main.js després de cada partit)
export function chronicle({ t, roundKey, me, riv, won, scoreStr, ms }) {
  const rivRank = E.pairRankIdx(riv) || 99;
  const big = won && rivRank <= 6;
  const acc = ms.n ? Math.round(ms.c / ms.n * 100) : 0;
  const stars = ms.starW + ms.starL ? ` i ${ms.starW} de ${ms.starW + ms.starL} Star Points` : "";
  const mate = me.d === E.USER_ID ? me.r : me.d;
  const rn = RN_CA[roundKey] || roundKey;
  if (big) {
    add({ outlet: "bandeja", kind: "chronicle", hype: rivRank <= 2 ? pick(["BOMBAZO EN EL PÁDEL MUNDIAL 💣🚨", "¡CAMPANADA HISTÓRICA! 🔔", "¡TERREMOTO! 🌋"]) : pick(HYPE_UPSET),
      title: `¡${sur(E.USER_ID).toUpperCase()} TUMBA A ${nickOf(riv) ? "LOS " + nickOf(riv).toUpperCase() : pair(riv).toUpperCase()}!`, sub: `${pair(me)} ganan ${scoreStr} en ${RN_ES[roundKey] || roundKey} de ${t.name}.`,
      body: [`Partidazo en ${t.city}. ${full(E.USER_ID)} y ${full(mate)} superaron ${scoreStr} a ${full(riv.d)} y ${full(riv.r)}, pareja número ${rivRank} del circuito.`, `La clave: un ${acc}% de acierto en los puntos${stars}. Cabeza fría y respuestas exactas en los momentos decisivos.`],
      ids: [E.USER_ID, mate], tag: "CRÓNICA", tid: t.id });
    return;
  }
  add({ outlet: "puntdor", kind: "chronicle",
    title: won ? `${pairCa(me)} superen ${pairCa(riv)} a ${rn} (${scoreStr})` : `${pairCa(riv)} frenen ${pairCa(me)} a ${rn}`,
    sub: won ? `Encert del ${acc}%${stars}. Seguim a ${t.city}!` : `Derrota ${scoreStr.split(" ").map(s => s.split("-").reverse().join("-")).join(" ")} amb un ${acc}% d'encert.`,
    body: [won ? `${full(E.USER_ID)} i ${full(mate)} avancen a ${t.name} després de guanyar ${scoreStr} ${full(riv.d)} i ${full(riv.r)}.` : `S'acaba el camí a ${t.name}: ${full(riv.d)} i ${full(riv.r)} van ser superiors a ${rn}.`,
      `Estadística del partit: ${ms.c} encerts, ${ms.w} errades i ${ms.b} en blanc${stars}.`, won ? `El proper rival serà més exigent: les preguntes també.` : `Toca repassar les errades i tornar més fort al proper torneig.`],
    ids: won ? [E.USER_ID, mate] : [riv.d, riv.r], tag: "CRÒNICA", tid: t.id });
}
