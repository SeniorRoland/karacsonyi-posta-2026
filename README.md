# Karácsonyi posta

![Lovas szánkó egy kivilágított, havas faluban](thumb.jpg)

3D-s böngészős játék: huszonnégy levél, hét kilométer havas út, egy szenteste.

**Játék:** https://seniorroland.github.io/karacsonyi-posta-2026/

Saját gépen: `npm install`, `npm run build`, majd nyisd meg az elkészült `karacsonyi-szanko.html` fájlt (Chrome, Edge vagy Firefox). A kész fájlhoz internet nem kell.

Fejlesztés: `npm install`, majd `npm run build` (újraépíti a HTML-t) vagy `npm run dev` (http://localhost:5178).
Tesztkapcsolók az URL végén: `?auto` önvezetés, `?s=3000` kezdés a 3000. méternél, `?dev` konzolos hozzáférés (`G`).

Forrás: `src/track.js` útvonal, falvak, farkasok és pihenők helye · `src/world.js` levelek szövege, akadályok · `src/creature.js` lovak, farkasok, emberek · `src/audio.js` zene és hangok · `src/main.js` játékmenet.

Telefonon: a bal hüvelykujj kormányoz (oldalra), gyorsít és vágtázik (fel), fékez (le); jobb oldalon a levél, a hógolyó és az ostor gombja.

Saját tárhelyre: `SITE_URL=https://pelda.hu/szanko/ npm run build` (PowerShellben: `$env:SITE_URL='https://pelda.hu/szanko/'; npm run build`), majd töltsd fel a `dist/` mappa tartalmát. A megosztási előnézethez teljes webcím kell, ezért szükséges a `SITE_URL`. Az ikon a HTML-be van ágyazva, forrása: `assets/icon.svg`.

## Telepítés telefonra

- Android (Chrome): a menüben a **Telepítés** gomb, vagy a böngésző menüjében az „Alkalmazás telepítése”.
- iPhone, iPad: Megosztás, majd „Főképernyőhöz adás”.

A telepített játék teljes képernyőn, saját ikonról indul, az első betöltés után internet nélkül is. Az építés a `dist/` mappába teszi a telepíthető változatot (`manifest.webmanifest`, `sw.js`, ikonok).

## Ágak és kiadás

- `develop`: itt folyik a fejlesztés.
- `main`: csak kiadott állapot kerül ide. A rajta elhelyezett `vX.X.X` címke elindítja a kiadást: a GitHub Actions megépíti a játékot, kiteszi a GitHub Pages oldalra, és létrehozza a GitHub-kiadást.

```
git switch main
git merge --no-ff develop
git tag -a v1.1.0 -m "v1.1.0"
git push origin main v1.1.0
git switch develop
```
