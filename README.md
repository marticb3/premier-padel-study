# ✦ Star Point Tour — Teoria de l'Entrenament III

Joc web per estudiar el 2n parcial de Teoria de l'Entrenament III jugant el circuit de pàdel 2027 contra les parelles reals del rànquing FIP. Totes les regles i decisions són a [SCOPE.md](SCOPE.md).

## Provar-lo a l'ordinador
Cal un servidor local (els mòduls JavaScript no funcionen obrint l'`index.html` directament):

```bash
cd star-point-tour
python3 -m http.server 8000
# obre http://localhost:8000
```

## Publicar-lo a GitHub Pages (gratis, sense compte de servidor)

1. Entra a <https://github.com> i crea un compte si no en tens.
2. Botó **New repository** → nom, per exemple `star-point-tour` → **Public** → **Create repository**.
3. A la pàgina del repositori: **Add file → Upload files**. Arrossega **tot el contingut** de la carpeta `star-point-tour` (no la carpeta en si: `index.html` ha de quedar a l'arrel). Inclou el fitxer ocult `.nojekyll` (si no el veus, no passa res).
4. **Commit changes**.
5. **Settings → Pages** → *Build and deployment* → Source: **Deploy from a branch** → Branch: **main** / **(root)** → **Save**.
6. Al cap d'1–2 minuts tindràs l'adreça: `https://EL-TEU-USUARI.github.io/star-point-tour/`.

Alternativa amb terminal:
```bash
cd star-point-tour
git init && git add . && git commit -m "Star Point Tour"
git branch -M main
git remote add origin https://github.com/EL-TEU-USUARI/star-point-tour.git
git push -u origin main
```

## Instal·lar-lo al mòbil (sense App Store ni Play Store)
- **Android (Chrome)**: obre l'adreça → menú ⋮ → **Instal·la l'aplicació** / *Afegeix a la pantalla d'inici*.
- **iPhone (Safari)**: obre l'adreça → botó **Compartir** → **Afegeix a la pantalla d'inici**.

S'obre a pantalla completa i, un cop carregat, funciona sense connexió. La partida es desa al dispositiu (sense comptes). Des del Perfil pots **exportar/importar** la partida per passar-la a un altre dispositiu.

## Actualitzar
- Preguntes: `js/data/questions_a.js`, `questions_b.js`, `questions_c.js` (format: `[unitat, dificultat, pregunta, [correcta, 3 incorrectes], explicació]`).
- Jugadors i parelles: `js/data/players.js` (fotos a `assets/players/NOM.webp`, retallades amb fons transparent).
- Calendari i punts: `js/data/calendar.js` (trofeus a `assets/trophies/`).
- Després de canviar fitxers, puja a `CACHE` el número de versió a `sw.js` (p. ex. `spt-v3`) perquè els mòbils descarreguin la versió nova.

## Nota
Projecte d'estudi personal. Les fotos de jugadors, les imatges de trofeus i la música les ha aportat l'usuari; si publiques el repositori en obert, aquests fitxers també queden públics.
