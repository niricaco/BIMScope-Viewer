# Változásnapló (Changelog)

## v1.0.0 — Első nyílt forráskódú kiadás

- **Többfájlos IFC2X3 / IFC4 támogatás**: Helyi WebAssembly (`web-ifc`) feldolgozás közös koordináta-igazítással.
- **WASD + Orbit navigáció**: Teljes 3D közlekedés (`W A S D`, `Q/E`, `Shift` gyorsítás) Orbit és belső Séta (`V`) módban.
- **3D Mérés (`M`)**: Sarokpont-illesztett pont–pont mérés `ΔX / ΔY / ΔZ` értékekkel (`m / cm / mm`).
- **Réteg- és szintkezelés**: IFC kategóriák és épületszintek egyenkénti kapcsolása és izolálása.
- **3D Ütközésvizsgálat**: Modellek és rétegek közötti ütközés- és védőtávolság-ellenőrzés CSV exporttal.
- **Keresztplatformos terjesztés**: PWA offline támogatás + Windows (`.exe` Setup & Portable), macOS (`.dmg` arm64 & x64) és Linux (`.AppImage` & `.deb`) csomagolás.
