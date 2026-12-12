# Kubiro — Roadmap

This document outlines the technical direction of the open-source (AGPL-3.0-or-later) Kubiro.
Ideas, bug reports and contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## 1. Releases & quality
- [ ] **Verify GitHub Releases:** successful runs of the `Build & Release Desktop Installers` and `Deploy Web & PWA to GitHub Pages` workflows (`.exe`, `.dmg`, `.AppImage`, `.deb`, PWA).
- [ ] **Demo material for the README:** short screen recording (GIF/MP4) of a large, publicly available IFC sample model (WASD walk, multi-axis sections, clash detection).
- [ ] **Performance tests with large (200–300 MB) models:** measure and document load time, memory use and FPS.

## 2. Usability
- [x] **English user interface** with a language switcher (English default, Hungarian kept as second language).
- [x] **Saved viewpoints:** store and restore camera positions and section-plane setups per workspace.
- [x] **Touch & tablet polish:** on-screen controls for walk mode and measurement on touch devices.

## 3. File formats
- [x] **Open mesh formats** next to IFC: glTF / GLB, OBJ, STL, FBX, 3MF, DAE (via Three.js loaders, local only).
- [x] **IFC 4.3 (infrastructure)** loading check with `web-ifc` and sample files (roads, bridges, rail).
- [x] Clear message for unsupported proprietary formats (e.g. `.nwd`, `.rvt`) suggesting an IFC export.
- [x] Open `.dwg` and `.dxf` drawings locally (LibreDWG WASM in a Web Worker): lines, polylines, arcs, circles, splines, blocks, layers.

## 4. Coordination
- [ ] **Basic BCF export / import** (open BCF 2.1 / 3.0 `.bcfzip`): clashes and saved viewpoints as BCF topics with camera, section planes and snapshot; import BCF files from other tools (Revit, ArchiCAD, Solibri, Navisworks) and jump to their viewpoints. File-based, local only.

## 5. Community feedback
- [ ] Collect bug reports and feature requests via GitHub Issues.
- [ ] Refine the core viewer features (navigation, sections, measurement, layers, clash detection) based on feedback.

## 6. Editions
Kubiro stays open source. An optional, separate **Kubiro Cloud edition** with additional services may be offered in the future; it will not affect the license or the existing features of the open-source viewer.
