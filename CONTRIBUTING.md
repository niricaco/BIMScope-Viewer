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

## Versioning

We follow [Semantic Versioning](https://semver.org/) (`MAJOR.MINOR.PATCH`), and the version is raised with every push to `main`:

- **New feature** → bump MINOR (`1.1.0` → `1.2.0`), reset PATCH.
- **Bug fix or small change** → bump PATCH (`1.1.0` → `1.1.1`).
- **Breaking change** (removed feature, changed file or storage format) → bump MAJOR.

Set the new version in `package.json` and add the entry to `CHANGELOG.md` under that version's heading (`## [x.y.z] - YYYY-MM-DD`). `## Unreleased` is only for work that is not pushed yet.

## Main code modules

- `src/engine/ifcParser.ts` — `web-ifc` WebAssembly loader, storey and property extraction
- `src/engine/clashDetection.ts` — 3D AABB + triangle-level clash detection engine
- `src/engine/sampleIfcModels.ts` — built-in 3-discipline STEP/IFC2X3 sample project generator
- `src/components/BimViewport.tsx` — Three.js PBR viewport, Orbit + WASD walk, vertex-snap measurement, section planes
- `src/components/InspectorPanel.tsx` — Files, Layers, Clash, Measurement and element property panels
- `electron/main.cjs` — Electron desktop entry point
