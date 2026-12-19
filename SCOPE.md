# STAR POINT TOUR — Abast del projecte

Joc web (PWA) per estudiar **Teoria de l'Entrenament III (2n parcial)** en format de circuit professional de pàdel. L'usuari avança rondes de tornejos reals responent preguntes tipus test creades a partir dels apunts. Funciona a Android, iOS i ordinador, **sense autenticació**, i es publica a GitHub Pages.

Data de l'estat de les dades: **18/12/2026**. Examen objectiu: dimarts 22/12/2026.

---

## 1. Petició original (resum fidel)

- Joc per estudiar els apunts per a l'examen, en forma de **torneig de Premier Padel**: avances rondes mentre estudies; cada ronda té rivals més difícils fins a la final contra els **números 1**.
- **Rivals reals** amb el seu rànquing; el rànquing marca la **dificultat** de les preguntes.
- Preguntes **inventades a partir dels apunts**, format de l'examen: 20 preguntes d'elecció múltiple, 4 opcions, 1 correcta, incorrecta −0,33, en blanc 0, 60 minuts.
- Puntuació de pàdel: cada encert = punt (15, 30, 40, joc). Cada errada = punt per al rival. A 40-40 hi ha **dos deuces** i al **tercer deuce, Star Point** (com a la realitat), amb una pregunta **més difícil del mateix tema**.
- Número 1: **Golden Boys (Coello–Tapia)**. Buscar els **sobrenoms** de cada parella.
- L'usuari posa **nom** (surt al rànquing i a tot arreu), **sobrenom**, **foto** (perfil, cartells i F2F) i **nacionalitat**.
- L'usuari tria **drive o revés**; si és drive només pot fitxar jugadors de revés i viceversa.
- **Moneda virtual** amb nom creatiu, guanyada per partit, i **punts de rànquing** segons la ronda (com fa Premier Padel). Els diners serveixen per **desbloquejar companys** i **inscriure's a tornejos** (calendari real 2026–2027).
- **Coneixement i reputació** segons les preguntes encertades: amb nivell + diners es tria company (no només amb diners).
- Si **es trenca una parella**, reorganitzar el quadre amb els que queden sols, prioritzant **amics**, **edats** o **veterania + joves promeses**.
- Tenir en compte els **canvis de parelles 2027** (Yanguas–Goñi, Edu Alonso–Momo, Arce–Leal…).
- Interfície amb **pista de pàdel 3D realista**: blau de la pista que ressalti sobre el fons fosc amb públic.
- A l'esquerra, **botó bola del món** amb els tornejos marcats on es juguen; els més importants es desbloquegen amb **punts FIP** de tornejos menors.
- Abans de cada torneig, **triar company** entre els desbloquejats.
- Cada jugador amb la seva **cara com al rànquing FIP**.
- Sota el botó del globus, **botó de rànquing FIP** que s'actualitza després de cada torneig; l'usuari també hi surt.
- En començar el partit, **zoom a la pista vista des de dalt**; preguntes al mig de la pista en **targeta blanca** amb **lletra blava** de la pista.
- **Marcador estil Premier Padel** a dalt a l'esquerra (cognoms de les parelles) que puja segons encerts/errades.
- **Quadres (draws)** segons el rànquing de les parelles, com fa Premier Padel.
- A dalt a la dreta, **perfil de l'usuari** amb foto; dins: estadístiques, rànquing FIP, historial de parelles, millor rànquing històric, tornejos guanyats, etc.
- **Animació de la parella guanyadora aixecant el trofeu** (trofeus reals del circuit).
- **MP3** de fons fluix i com a **tema principal** a la presentació dels jugadors.
- Publicar a **GitHub Pages**.

## 2. Decisions preses

| Tema | Decisió | Motiu |
|---|---|---|
| Nom del joc | **Star Point Tour** | Fa referència a la regla Star Point i evita usar la marca Premier Padel/FIP. |
| Moneda | **Víbores (◆)** | Pel cop de pàdel «víbora». |
| Tecnologia | HTML + CSS + JavaScript (mòduls ES) + **Three.js** inclòs al projecte (`vendor/`) | Sense passos de compilació: es puja tal qual a GitHub Pages i funciona sense connexió. |
| Pista 3D | **Procedural amb Three.js** (20 × 10 m reals, línies de servei a 6,95 m de la xarxa, vidres, malla, xarxa, LED, grades amb ~7.800 espectadors, focus) | Tripo AI / Meshy generen models a partir d'imatges però necessiten compte i clau d'API i després optimitzar a Blender; per a una pista (geometria simple i coneguda) el model procedural és més lleuger, nítid i ràpid al mòbil. Les fotos de pista del zip s'han usat com a referència visual (blau saturat sobre fons fosc). |
| Motor de joc | Web (no Unity/Unreal) | Unity/Unreal per web pesen desenes de MB i van malament a iOS; el requisit és una web-app per a Android i iOS. |
| Globus | Esfera 3D amb textura pròpia generada amb dades de costes (Natural Earth via `world-atlas`) | Sense dependències externes ni imatges amb drets. |
| Instal·lació | **PWA** (manifest + service worker) | «Afegir a la pantalla d'inici» a Android i iOS; funciona sense connexió. |
| Desat | `localStorage` del dispositiu + exportar/importar JSON | Sense autenticació. |
| Temporada inicial | **2027** amb les parelles 2027 | El 2026 ja ha acabat (Finals 10–13/12/2026). |
| Logos oficials | No s'usen | Per no fer passar el joc per un producte oficial. Sí que s'usen noms reals, rànquings i les fotos que va aportar l'usuari. |

## 3. Regles del joc

### 3.1 Partit
- Cada pregunta és un punt. **Encert → punt per a tu. Errada → punt per al rival.**
- Puntuació: 0 · 15 · 30 · 40 · joc. A 40-40: **iguals 1 → avantatge**, **iguals 2 → avantatge**, **iguals 3 → ★ Star Point** (punt decisiu). La pregunta del Star Point és de **dificultat +1** (mínim 4) i de la **mateixa unitat** que la pregunta anterior.
- Formats (Opcions): **Exprés** (1 set a 3 jocs, per defecte, ≈15–30 preguntes), **Estàndard** (1 set a 6 jocs amb tie-break a 6-6), **Pro** (al millor de 3 sets, com a la realitat).
- **En blanc**: es pot deixar una pregunta en blanc (0 punts, com a l'examen) i no puja el marcador; màxim 2 per joc.
- Temporitzador opcional per pregunta (60/45/30 s); si s'acaba, compta com a errada.
- Després de cada resposta es mostra la correcció i l'explicació treta dels apunts.
- Al marcador i al final de cada partit es mostra la **nota que tindries a l'examen** amb la fórmula oficial: `(encerts − errades/3) / preguntes × 10`.

### 3.2 Dificultat segons el rànquing del rival
Les preguntes tenen dificultat 1–5. El nivell objectiu depèn de la posició de la parella rival al rànquing de parelles:

| Posició parella rival | Nivell |
|---|---|
| 1 (Golden Boys) | 5 |
| 2–3 | 4,6 |
| 4–6 | 4 |
| 7–10 | 3,5 |
| 11–16 | 3 |
| 17–25 | 2,5 |
| 26–40 | 2 |
| 41+ | 1,5 |

+0,3 a la final i +0,15 a semifinals. Les preguntes fallades tenen més probabilitat de tornar a sortir (repetició espaiada) i les ja vistes, menys.

### 3.3 Quadres (com Premier Padel masculí 2026)
- **Major i P1**: 48 parelles; 40 entrades directes + 8 de la prèvia; els **16 caps de sèrie** debuten a 2a ronda (setzens).
- **P2**: 28 parelles; 24 directes + 4 de la prèvia; **4 caps de sèrie** exempts.
- **Finals**: 8 millors parelles de la **Race**; directament a quarts.
- Caps de sèrie per suma de punts FIP de la parella. Sorteig: 1 a dalt, 2 a baix, 3–4, 5–8 i 9–16 sortejats dins el seu grup.
- Si la teva parella no entra directa, jugues la **prèvia**; si no hi arriba, entres amb **wild card**.
- La resta de partits es **simulen** segons la força relativa (punts) de cada parella.

### 3.4 Punts FIP per ronda (valors 2027 publicats per la FIP)

| Ronda | Major | P1 | P2 | Finals |
|---|---|---|---|---|
| Campió | 2.000 | 1.000 | 600 | 1.500 |
| Finalista | 1.200 | 600 | 380 | 900 |
| Semifinal | 720 | 380 | 200 | 600 |
| Quarts | 380 | 200 | 110 | 270 |
| Vuitens | 200 | 110 | 55 | — |
| Setzens | 100 | 55 | 35 | — |
| 1a ronda (48) | 50 | 35 | — | — |
| Prèvia | 20 | 10 | 5 | — |

- Rànquing de l'usuari: **millors 21 resultats** de les darreres 52 setmanes (regla 2027).
- Rànquing de la IA: aproximació rodant (cada torneig es descompta 1/22 dels punts i se sumen els guanyats).
- **Race**: punts de la temporada en curs; classifica per a les Finals.

### 3.5 Desbloqueig de tornejos (punts FIP de l'usuari)
- **P2**: oberts des de l'inici.
- **P1**: ≥ 200 punts FIP.
- **Major**: ≥ 900 punts FIP.
- **Finals**: estar entre les 8 millors parelles de la Race.
- El calendari avança en ordre: si saltes a un torneig posterior, els intermedis es simulen sense tu. Després de les Finals comença la temporada següent.

### 3.6 Economia (Víbores ◆)
- Saldo inicial: 300 ◆.
- Inscripció: P2 40 · P1 100 · Major 220 · Finals 0. Si no et queden prou ◆ per a un P2, la «beca de la federació» te l'inscriu gratis (mai et quedes encallat).
- Per partit guanyat: `(20 + 8 × ronda) × multiplicador de categoria + 3 × nota` (P2 ×1, P1 ×1,8, Major ×3,2, Finals ×4). Partit perdut: `2 × nota`.
- En acabar el torneig: 45 % dels punts FIP guanyats en ◆ (×1,3 si ets campió).
- Partit ràpid (exhibició): 40 % de la recompensa. Simulacre d'examen: `8 × nota`.

### 3.7 Coneixement, nivell i reputació
- **XP de coneixement**: +6 + 4 × dificultat per encert; −2 per errada. **Nivell** = 1 + XP/350.
- **Reputació (0–100)**: +0,8 per victòria, −0,4 per derrota, +0,15 per encert de dificultat ≥ 4, +4/+7/+12/+15 per títol P2/P1/Major/Finals. Etiquetes: Debutant, Promesa, Professional, Top 10, Estrella, Llegenda.

### 3.8 Companys
- Només del **costat contrari** (drive ↔ revés).
- Fora del top 40: gratuïts. La resta cal **fitxar-los** un cop (queden desbloquejats):

| Rànquing del company | ◆ | Nivell | Punts FIP | Reputació |
|---|---|---|---|---|
| 1–2 | 6.000 | 16 | 3.000 | 70 |
| 3–4 | 4.000 | 13 | 2.000 | 55 |
| 5–6 | 2.800 | 10 | 1.400 | 40 |
| 7–10 | 1.800 | 8 | 800 | 28 |
| 11–20 | 900 | 5 | 300 | 15 |
| 21–30 | 450 | 3 | 100 | 8 |
| 31–40 | 200 | 2 | 0 | 0 |

### 3.9 Mercat de parelles (quan es trenca una parella)
Quan fitxes un jugador, el seu company queda sol i es reorganitza en cascada:
1. Primer busca jugadors **sols** del costat contrari.
2. Si no n'hi ha, pot «fitxar» d'una parella amb menys punts (o d'un excompany).
3. Puntuació de cada candidat: rànquing proper + **amistat/historial** (+0,55, ja hi havia jugat) + **veterania + jove promesa** (+0,3, ≥32 i ≤25 anys) o **edats semblants** (+0,12) + **mateixa nacionalitat** (+0,12).
4. Màxim 3 «fitxatges» encadenats; després els que queden sols s'aparellen entre ells i, si en sobra un, aquell torneig no juga.
5. El joc mostra cada moviment i el motiu.

### 3.10 Notícies del circuit (📰 al menú lateral, al costat de Tornejos i Rànquing)
- Pestanya **Notícies**: premsa del circuit Star Point generada pel que passa al joc. Mitjans **ficticis** inspirats en l'estil de la premsa esportiva: *Diario Bandeja* (sensacionalista), *Smash*, *Mundo Víbora* (seriosos), *El Punt d'Or* (local, en català, segueix l'usuari), *La Volea* (argentí) i *Star Point TV* (oficial). No s'usen noms de diaris reals perquè les notícies sobre jugadors reals són inventades i el repositori és públic.
- En començar: notícies de pretemporada (parelles 2027 oficials, esperades i projectades, prèvia dels Golden Boys) i, a dalt de tot, la crònica **real** de l'últim torneig: Finals 2026 de Barcelona, Lebrón–Augsburger guanyen Tapia–Coello 7-5 6-7 7-6 (marcada com a «Resultat real»). També un missatge de benvinguda del company.
- **Crònica de cada torneig**: el camí dels campions ronda per ronda (rival, el seu rànquing i el marcador), sets cedits, el rival més dur i la final. El to i el titular depenen del rànquing dels campions: n.º 1 («segueixen manant»), 2–3 (confirmen candidatura), 4–8 («cop sobre la taula»), 9–16 (sorpresa), més enllà (històric) o vinguts de la prèvia («conte de fades»). A la pantalla inicial surt la notícia més recent («Última hora»).
- Tipus: campions i subcampions de cada torneig (amb el resultat de la final), sorpreses (cau una de les 6 primeres parelles abans de semis), cròniques dels partits de l'usuari (resultat, % d'encert, Star Points), rumors de noves parelles, oficialitzacions i desmentits, fitxatges i robatoris de company, inici de temporada i fites de l'usuari al rànquing (top 100/50/25/10/5/1).
- Les parelles del top 8 i els Golden Boys tenen titular amb **hype** (p. ex. «BOMBAZO EN EL PÁDEL MUNDIAL 💣🚨», «¡TERREMOTO EN EL CIRCUITO! 🌋», «LOS GOLDEN BOYS NO PERDONAN 👑»).
- Imatges: retalls dels jugadors del zip de l'usuari damunt les fotos d'arena; la foto/avatar de l'usuari quan surt ell. No es descarreguen fotos de jugadors d'internet.
- Es guarden les 140 últimes. El botó mostra el nombre de notícies i missatges pendents.

### 3.11 Missatges i mercat amb l'usuari (pestanya Missatges)
- **Xat lliure**: a qualsevol conversa pots escriure. El jugador respon en el seu rol:
  - per defecte amb el sistema de respostes del joc (detecta lleialtat, diners, ambició, deixar-lo marxar, insults, preguntes, salutacions…);
  - opcionalment amb IA real (Claude, model `claude-haiku-5-5`) si l'usuari posa la seva clau de l'API d'Anthropic a Opcions. La clau es guarda només al dispositiu (`localStorage`, clau `spt_ai_key`) i només s'envia a api.anthropic.com. Si la IA falla, respon el sistema del joc.
  - En un intent de robatori, cada missatge que convenç (o molesta) mou la probabilitat que el company marxi; després de 2 intents (missatges o arguments) decideix.
- **Propostes**: arriba una notificació a dalt («X vol jugar amb tu!») i, al xat, el jugador explica per què vol fer el projecte segons edat, nacionalitat, experiència, títols, rànquing i encert de l'usuari, amb un objectiu concret. Es decideix amb dos botons: ✓ verd (acceptar) i ✕ vermell (rebutjar). La primera proposta arriba segur després del primer torneig jugat.
- Després de cada torneig hi ha rumors (0–2 nous; 62 % s'oficialitzen al torneig següent, la resta es desmenteixen) i, si l'usuari ha jugat:
  - **Proposta de parella** (probabilitat 0,42 + reputació): un jugador del costat contrari t'escriu. Acceptar = jugar amb ell sense pagar el fitxatge (el teu company actual queda lliure i es recol·loca). Rebutjar = no passa res. Caduca al torneig següent.
  - **Intent de robatori** (18 %, més si has caigut aviat): un jugador del teu mateix costat vol el teu company. El company t'escriu avisant-te. Pots fer servir **2 arguments** (som un equip / prima en Víbores / ambició / deixar-lo marxar) que modifiquen la probabilitat que marxi segons el vostre historial, la teva reputació i el teu nivell. Després ell decideix.
- Si el company marxa, et quedes sense parella (avís al hub) i n'has de triar un abans del proper torneig. No et pots inscriure amb un robatori pendent.
- Cada moviment genera la seva notícia (rumor → oficial / desmentit / «¡SE ROMPE! 💔»).

### 3.12 Foto de l'usuari
En pujar la foto (inici o perfil) es retalla el fons automàticament al mòbil i a partir d'aquí es fa servir **només la foto sense fons a tot arreu** (avatar, xip, rànquing, F2F, cartells, celebració, pista 3D, notícies). Motor principal: MediaPipe Tasks ImageSegmenter en CPU (no depèn de WebGL; `vendor/mediapipe-tasks`, ≈14 MB, amb el model selfie al qual s'han afegit les metadades de normalització). Reserva: MediaPipe Selfie Segmentation amb WebGL (`vendor/mediapipe`). Tot és de Google amb llicència Apache 2.0 i només es baixa quan es retalla. Si falla, es torna a provar sol en obrir l'app (fins a 3 vegades) i al perfil hi ha el botó «✂️ Retallar fons». Es refina la vora amb un filtre guiat i es conserva només la persona. Surt sense fons com els jugadors (F2F, celebració, cartells, notícies). Es pot desactivar al perfil. També es pot indicar l'edat (opcional), que fan servir les propostes.

## 4. Dades reals utilitzades

### 4.1 Rànquing FIP masculí (14/12/2026)
141 jugadors reals amb els seus punts (padelfip.com, padelspeak.com, studypadel.com). Top 10: Coello 19.720 · Tapia 19.720 · Galán 12.580 · Chingotto 12.580 · Lebrón 9.430 · Augsburger 9.430 · Stupaczuk 5.800 · Yanguas 4.860 · Sanz 4.780 · Navarro 4.770.

Costat de joc verificat a la FIP per a Coello (dreta), Tapia (esquerra), Stupaczuk (esquerra), Sanz (dreta), Guerrero (dreta) i Arce (dreta). La resta, segons parelles conegudes; els marcats amb `sideOk:false` a `js/data/players.js` són aproximats.

### 4.2 Parelles 2027 (estat a 18/12/2026)
- **Confirmades**: Coello–Tapia (*Golden Boys*), Chingotto–Galán (*Chingalán*), Lebrón–Augsburger (campions Finals 2026), Sanz–Stupaczuk, Di Nenno–Navarro, Alfonso–Libaak, **Yanguas–Goñi** (nova).
- **Esperades** (pendents d'anunci): Guerrero–Nieto, **Arce–Leal**, Campagnolo–Tello, **Edu Alonso–Momo González**.
- **Projeccions del joc** per als que queden sols: Bergamini–Garrido (continuïtat 2026), Esbri–Álex Ruiz (ja van jugar junts el 2025), Javier García–Sanyo (jove + veterà), Jofre–Bautista (rànquing proper), Aguirre–Arroyo (continuïtat 2026). La resta del rànquing s'aparella per ordre (drive amb revés).
- Sobrenoms reals: *Golden Boys*, *Chingalán*; individuals: *El Rey Arturo*, *El Mozart de Catamarca*, *El Galántico*, *El Superratón*, *El Lobo*, *El Polaco*, *El Turquito*, *El Gato*, *Peter Pan*, *Califa*, *Campiña*, *El Mago de San Luis*, *Capitán América*, *El Tiburón*. La resta de noms de parella són **àlies del joc** (al joc, els reals porten ✦).

### 4.3 Calendari 2027
Dates **oficials**: Gijón P2 (1–7/3), Miami P1 (22–28/3), Brussels P2 (18–25/4), Italy Major Roma (30/5–6/6), Bordeaux P2 (14–20/6), Germany P2 a **Múnic** (18–25/7, substitueix Düsseldorf), Madrid P1 (fins 5/9), Paris Major (5–12/9).
Dates **previstes** (calcades del 2026 fins a l'anunci oficial): Riyadh P1, Cancún P2, Qatar Major, NewGiza P2, Asunción P2, Buenos Aires P1, Valencia P1, Valladolid P2, Málaga P1, Pretoria P1, London P1, Rotterdam P2, Milano P1, Kuwait Major, Dubai P1, Mexico Major (Acapulco), Finals (Barcelona).
Per actualitzar-lo: `js/data/calendar.js`.

## 5. Contingut d'estudi
- **473 preguntes** (`js/data/questions.js`, generat des de `tools/questions/u1…u9.mjs`) de les unitats U1–U9: LTAD, Overreaching/OT/Recovery, Tschiene i Badillo, Off season, Pretemporada, Coadjuvant i força, Resistència en esports col·lectius, Cas perxa i Cas eslàlom.
- **58 casos pràctics** (futbol, handbol, bàsquet…) marcats com a aplicats; surten una mica més sovint als partits.
- Cada pregunta té: unitat, dificultat (1–5), 4 opcions, **el raonament de cada opció** (per què la correcta és correcta i per què cada incorrecta no ho és) i una **referència als apunts**.
- **Correcció**: en respondre es mostren les 4 opcions amb ✓/✗ i el seu raonament, i un **retall de la pàgina dels apunts** amb el tros marcat en groc (si hi ha un gràfic o una taula al costat, s'inclou al retall). «Veure pàgina» obre la pàgina sencera ampliada.
- **Sigles clicables a totes les preguntes** (enunciat, opcions i correcció): 85 sigles al glossari (`js/data/glossary.js`), cadascuna amb **què volen dir les lletres** i una **definició breu**. Abans de respondre, si la definició donaria la resposta només es mostren les lletres, i si la pregunta és precisament què vol dir la sigla, el globus avisa que es veurà a la correcció. A la correcció es mostra tot.
- **Opcions equilibrades**: la correcta no és sistemàticament la més llarga (és la més llarga en un ~31 % de les preguntes i la més curta en un ~18 %, prop de l'atzar del 25 %).
- S'inclouen les «trampes» marcades als apunts (p. ex. frontera NFOR/OTS de 2 mesos vs 1 mes de la infografia, el fàrtlek a la taula de resistència específica, les càries com a possible pregunta).
- Modes: **Circuit**, **Partit ràpid**, **Simulacre d'examen** (20 preguntes, 60 min, −0,33, amb correcció detallada), **Repàs d'errades**.

### Com afegir o editar preguntes
1. Edita `tools/questions/uN.mjs`. Format: `[unitat, dificultat, pregunta, [[correcta, per què], [opció, per què no] ×3], "frase literal dels apunts", "A" si és aplicada]`.
2. Executa `node tools/questions/build.mjs` (localitza la frase als apunts, comprova l'equilibri de llargades i genera `js/data/questions.js`).
3. Puja el número de `CACHE` a `sw.js`.

## 6. Pantalles
Onboarding (nom, sobrenom, nacionalitat, costat, foto) · Hub amb pista 3D · Globus de tornejos · Fitxa i cartell del torneig · Selecció de company · Mercat de parelles · Quadre oficial (estil burdeus) · Presentació F2F (FIP Head2Head) · Partit (vista zenital, marcador, pregunta) · Resultat · Celebració amb trofeu · Rànquing FIP / Race / Parelles · Perfil i estadístiques · Simulacre d'examen · Repàs d'errades · Opcions.

## 6.1 Actualitzacions de l'app
El service worker carrega el codi (HTML/JS/CSS) primer de la xarxa i només fa servir la còpia desada si no hi ha connexió; imatges i fonts surten de la còpia. Quan es publica una versió nova, l'app es recarrega sola un cop.

## 7. Àudio
`assets/audio/anthem.mp3` **només sona en dues pantalles**: a la pantalla inicial de l'usuari (hub, volum configurat ×1,1) i a la presentació dels jugadors abans de cada partit (F2F, tema principal ×2,6, comença al segon 6). A la resta de pantalles (partit, quadre, globus, rànquing, notícies, celebració…) l'himne s'apaga amb fos. Els navegadors mòbils només deixen sonar àudio després del primer toc.

## 8. Fitxers
```
index.html · manifest.webmanifest · sw.js · .nojekyll
css/style.css
js/main.js (interfície) · js/engine.js (lògica) · js/court3d.js (pista 3D) · js/globe3d.js (globus)
js/data/players.js · js/data/calendar.js · js/data/questions.js · js/data/glossary.js
assets/apunts (pàgines dels apunts per als retalls) · tools/questions (fonts de les preguntes i script de generació)
vendor/three.module.min.js (Three.js r170)
assets/players · assets/trophies · assets/img · assets/audio · assets/fonts · assets/icons
```

## 9. Pendents / possibles millores
- Fotos de jugadors que no eren al zip (es mostren amb inicials).
- Actualitzar dates previstes quan Premier Padel publiqui el calendari 2027 complet.
- Verificar els costats (drive/revés) marcats com a aproximats.
- Quadre femení (no demanat).
