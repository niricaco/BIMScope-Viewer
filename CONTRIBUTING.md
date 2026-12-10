# Közreműködés a BIMScope Viewer fejlesztésében

Köszönjük, hogy hozzájárulsz a **BIMScope Viewer** nyílt forráskódú projekt fejlődéséhez!

## Fejlesztői környezet indítása

1. Forkold a repót, majd klónozd a gépedre:
   ```bash
   git clone https://github.com/niricaco/BIMScope-Viewer.git
   cd BIMScope-Viewer
   npm install
   npm run dev
   ```
2. Készíts új feature branch-et:
   ```bash
   git checkout -b feat/uj-funkcio
   ```
3. Mielőtt Pull Requestet nyitsz, ellenőrizd a TypeScript típusokat és a buildet:
   ```bash
   npm run lint
   npm run build
   ```

## Főbb kódmodulok

- `src/engine/ifcParser.ts` — `web-ifc` WebAssembly betöltő, szint- és tulajdonság-kinyerő
- `src/engine/clashDetection.ts` — 3D AABB + háromszög-szintű ütközésvizsgáló motor
- `src/engine/sampleIfcModels.ts` — Beépített 3 szakági STEP/IFC2X3 minta projekt generátor
- `src/components/BimViewport.tsx` — Three.js PBR viewport, Orbit + WASD séta, sarokpont-mérés, metszősík
- `src/components/InspectorPanel.tsx` — Fájlok, Rétegek, Ütközés, Mérés és Elem tulajdonságok panelek
- `electron/main.cjs` — Electron asztali alkalmazás belépési pont
