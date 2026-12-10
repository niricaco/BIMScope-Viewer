# BIMScope Viewer — Fejlesztési ütemterv (Roadmap)

Ez a dokumentum a nyílt forráskódú (MIT) BIMScope Viewer néző technikai fejlesztési irányait foglalja össze.
Ötleteket, hibajelentéseket és hozzájárulásokat szívesen fogadunk — lásd: [CONTRIBUTING.md](CONTRIBUTING.md).

## 1. Kiadás és minőség
- [ ] **GitHub Release-ek ellenőrzése:** a `Build & Release Desktop Installers` és a `Deploy Web & PWA to GitHub Pages` munkafolyamatok sikeres futása (`.exe`, `.dmg`, `.AppImage`, `.deb`, PWA).
- [ ] **Bemutató anyag a README-be:** rövid képernyővideó (GIF/MP4) egy nagy méretű, nyilvánosan elérhető IFC mintamodellről (WASD séta, többirányú metszés, ütközésvizsgálat).
- [ ] **Teljesítménytesztek nagy (200–300 MB) modellekkel:** betöltési idő, memóriahasználat, FPS mérése és dokumentálása.

## 2. Közösségi visszajelzések
- [ ] Hibajelentések és funkciókérések gyűjtése GitHub Issues-on keresztül.
- [ ] A visszajelzések alapján a néző alapfunkcióinak (navigáció, metszés, mérés, rétegkezelés, ütközésvizsgálat) finomítása.

## 3. Kiadások (editions)
A BIMScope Viewer néző nyílt forráskódú marad. A jövőben készülhet hozzá külön, opcionális **Pro / Cloud kiadás** további szolgáltatásokkal; ez nem érinti a nyílt forráskódú néző licencét és meglévő funkcióit.
