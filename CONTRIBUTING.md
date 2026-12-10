# Contributing to BIMScope Viewer

Thank you for helping improve **BIMScope Viewer**! Issues and pull requests are welcome in English or Hungarian.

## Development setup

1. Fork the repository and clone it:
   ```bash
   git clone https://github.com/niricaco/BIMScope-Viewer.git
   cd BIMScope-Viewer
   npm install
   npm run dev
   ```
2. Create a feature branch:
   ```bash
   git checkout -b feat/my-feature
   ```
3. Before opening a pull request, check types and the build:
   ```bash
   npm run lint
   npm run build
   ```

## Main code modules

- `src/engine/ifcParser.ts` — `web-ifc` WebAssembly loader, storey and property extraction
- `src/engine/clashDetection.ts` — 3D AABB + triangle-level clash detection engine
- `src/engine/sampleIfcModels.ts` — built-in 3-discipline STEP/IFC2X3 sample project generator
- `src/components/BimViewport.tsx` — Three.js PBR viewport, Orbit + WASD walk, vertex-snap measurement, section planes
- `src/components/InspectorPanel.tsx` — Files, Layers, Clash, Measurement and element property panels
- `electron/main.cjs` — Electron desktop entry point
