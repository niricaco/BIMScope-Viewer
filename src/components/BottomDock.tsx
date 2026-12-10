import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Box,
  ChevronDown,
  ChevronUp,
  Eye,
  Footprints,
  Grid3x3,
  Maximize2,
  MousePointer,
  Orbit,
  Palette,
  Ruler,
  Scissors,
} from 'lucide-react';
import { ActiveTool, CameraPreset, NavMode, SectionAxis, SectionPlanesState } from '../types/bim';

export const VIEWPORT_BG_PRESETS = [
  { id: 'dark', label: 'Sötét CAD', hex: '#0E1116' },
  { id: 'slate', label: 'Palaszürke', hex: '#26303D' },
  { id: 'steel', label: 'Műszaki szürke', hex: '#64748B' },
  { id: 'light', label: 'Világos BIM', hex: '#E8EEF5' },
  { id: 'white', label: 'Tiszta fehér', hex: '#FFFFFF' },
  { id: 'blueprint', label: 'Tervrajz kék', hex: '#0F2342' },
] as const;

interface BottomDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  navMode: NavMode;
  onChangeNavMode: (mode: NavMode) => void;
  walkSpeed: number;
  onChangeWalkSpeed: (speed: number) => void;
  activeTool: ActiveTool;
  onChangeTool: (tool: ActiveTool) => void;
  bgColor: string;
  onChangeBgColor: (hex: string) => void;
  showEdges: boolean;
  onToggleEdges: () => void;
  xrayMode: boolean;
  onToggleXray: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  sectionEnabled: boolean;
  onToggleSection: () => void;
  sectionPlanes: SectionPlanesState;
  sectionBoundsByAxis: Record<SectionAxis, [number, number]>;
  onToggleSectionAxis: (axis: SectionAxis) => void;
  onChangeSectionPosition: (axis: SectionAxis, pos: number) => void;
  onToggleSectionFlip: (axis: SectionAxis) => void;
  onResetSections: () => void;
  onCameraPreset: (preset: CameraPreset) => void;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  collapsed,
  onToggleCollapse,
  navMode,
  onChangeNavMode,
  walkSpeed,
  onChangeWalkSpeed,
  activeTool,
  onChangeTool,
  bgColor,
  onChangeBgColor,
  showEdges,
  onToggleEdges,
  xrayMode,
  onToggleXray,
  showGrid,
  onToggleGrid,
  sectionEnabled,
  onToggleSection,
  sectionPlanes,
  sectionBoundsByAxis,
  onToggleSectionAxis,
  onChangeSectionPosition,
  onToggleSectionFlip,
  onResetSections,
  onCameraPreset,
}) => {
  const [bgPickerOpen, setBgPickerOpen] = useState(false);

  return (
    <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[95vw]">
      {/* Collapse / Expand toggle */}
      <button
        onClick={onToggleCollapse}
        className="pointer-events-auto mb-1.5 px-3 py-1 rounded-md bg-[#141922]/95 border border-white/10 text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            <span>Eszköztár megjelenítése (H)</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            <span>Elrejtés (H)</span>
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto relative flex flex-col items-center gap-2">
          {/* Background Color Popover */}
          {bgPickerOpen && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#141922]/98 border border-white/15 shadow-2xl flex flex-wrap items-center gap-2.5">
              <span className="text-[11px] font-medium text-slate-300 whitespace-nowrap">
                Viewport háttér:
              </span>
              <div className="flex items-center gap-1.5">
                {VIEWPORT_BG_PRESETS.map((preset) => {
                  const active = bgColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      onClick={() => onChangeBgColor(preset.hex)}
                      title={preset.label}
                      className={`px-2 py-1 rounded-md text-[11px] flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-sky-500/20 border-sky-400 text-white font-medium'
                          : 'bg-[#0E1116] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-sm border border-white/25 shrink-0"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
              <label
                className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#0E1116] border border-white/10 hover:border-white/25 text-[11px] text-slate-300 cursor-pointer whitespace-nowrap"
                title="Egyéni háttérszín kiválasztása"
              >
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => onChangeBgColor(e.target.value)}
                  className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                />
                <span>Egyéni</span>
              </label>
            </div>
          )}

          {/* Stackable Multi-Axis Section Cut Bar (Horizontal Y + Vertical X + Vertical Z) */}
          {sectionEnabled && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#141922]/96 border border-white/10 flex flex-col gap-2 shadow-lg min-w-[360px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'y', label: 'Vízszintes (Y)' },
                      { id: 'x', label: 'Függőleges X' },
                      { id: 'z', label: 'Függőleges Z' },
                    ] as { id: SectionAxis; label: string }[]
                  ).map((opt) => {
                    const active = sectionPlanes[opt.id].enabled;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => onToggleSectionAxis(opt.id)}
                        title="Több metszősík is bekapcsolható egyszerre (stackelhető)"
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-sky-500 border-sky-400 text-slate-950 font-semibold'
                            : 'bg-[#0E1116] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={onResetSections}
                  className="text-[11px] text-slate-400 hover:text-white transition-colors whitespace-nowrap px-1.5"
                  title="Metszősíkok alaphelyzetbe állítása"
                >
                  Alaphelyzet
                </button>
              </div>

              {(['y', 'x', 'z'] as SectionAxis[])
                .filter((axis) => sectionPlanes[axis].enabled)
                .map((axis) => {
                  const state = sectionPlanes[axis];
                  const bounds = sectionBoundsByAxis[axis];
                  const label =
                    axis === 'y'
                      ? 'Magasság (Y)'
                      : axis === 'x'
                        ? 'Függőleges X'
                        : 'Függőleges Z';
                  return (
                    <div key={axis} className="flex items-center gap-2.5">
                      <span className="text-[11px] font-medium text-sky-300 w-24 shrink-0">
                        {label}
                      </span>
                      <input
                        type="range"
                        min={bounds[0]}
                        max={bounds[1]}
                        step={Math.max(
                          0.1,
                          Number(((bounds[1] - bounds[0]) / 200).toFixed(2))
                        )}
                        value={Math.min(bounds[1], Math.max(bounds[0], state.position))}
                        onChange={(e) =>
                          onChangeSectionPosition(axis, parseFloat(e.target.value))
                        }
                        className="flex-1 min-w-[140px] accent-sky-500 cursor-pointer"
                      />
                      <span className="text-xs font-mono tabular-nums text-slate-200 w-16 text-right shrink-0">
                        {state.position.toFixed(1)} m
                      </span>
                      <button
                        onClick={() => onToggleSectionFlip(axis)}
                        title="Vágás irányának megfordítása ezen a tengelyen"
                        className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 ${
                          state.flip
                            ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                            : 'bg-[#0E1116] border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        <span>Irány</span>
                      </button>
                    </div>
                  );
                })}
            </div>
          )}

          {/* Main Dock */}
          <div className="px-2.5 py-2 rounded-xl bg-[#141922]/96 border border-white/10 shadow-xl flex items-center gap-2 overflow-x-auto max-w-full">
            {/* Navigation Mode */}
            <div className="flex items-center gap-1 p-0.5 bg-[#0E1116] rounded-lg border border-white/[0.07] shrink-0">
              <button
                onClick={() => onChangeNavMode('orbit')}
                title="Orbit + WASD mozgás"
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  navMode === 'orbit'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Orbit className="w-3.5 h-3.5" />
                <span>Orbit</span>
              </button>
              <button
                onClick={() => onChangeNavMode('walk')}
                title="Belső WASD séta és repülés (egérrel körülnézés)"
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  navMode === 'walk'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Footprints className="w-3.5 h-3.5" />
                <span>WASD Séta</span>
              </button>
            </div>

            {/* Walk Speed Control */}
            <div className="flex items-center gap-1.5 px-2 border-r border-white/10 shrink-0">
              <span className="text-[11px] text-slate-400 whitespace-nowrap">Sebesség</span>
              <input
                type="range"
                min={0.5}
                max={150}
                step={0.5}
                value={walkSpeed}
                onChange={(e) => onChangeWalkSpeed(parseFloat(e.target.value))}
                className="w-16 accent-sky-500 cursor-pointer"
                title="WASD haladási sebesség (m/s)"
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-300 w-12">
                {walkSpeed}m/s
              </span>
            </div>

            {/* Active Tool: Select / Measure */}
            <div className="flex items-center gap-1 p-0.5 bg-[#0E1116] rounded-lg border border-white/[0.07] shrink-0">
              <button
                onClick={() => onChangeTool('select')}
                title="Elem kijelölése"
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  activeTool === 'select'
                    ? 'bg-white/15 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <MousePointer className="w-3.5 h-3.5" />
                <span>Kijelölés</span>
              </button>
              <button
                onClick={() => onChangeTool(activeTool === 'measure' ? 'select' : 'measure')}
                title="Távolságmérés 2 pont között (M)"
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  activeTool === 'measure'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" />
                <span>Mérés</span>
              </button>
            </div>

            {/* Display Modes */}
            <div className="flex items-center gap-1 px-1.5 border-l border-r border-white/10 shrink-0">
              <button
                onClick={onToggleEdges}
                title="CAD kontúrélek be/ki"
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  showEdges
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>Élek</span>
              </button>
              <button
                onClick={onToggleXray}
                title="Röntgen / Átlátszó nézet"
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  xrayMode
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Röntgen</span>
              </button>
              <button
                onClick={onToggleSection}
                title="Metszősíkok (Vízszintes / Függőleges)"
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  sectionEnabled
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Metszet</span>
              </button>
              <button
                onClick={onToggleGrid}
                title="Alaprács be/ki"
                className={`p-1.5 rounded-md text-xs transition-colors shrink-0 ${
                  showGrid
                    ? 'bg-white/10 text-slate-100'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setBgPickerOpen((v) => !v)}
                title="Háttérszín módosítása"
                className={`px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  bgPickerOpen
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Háttér</span>
                <span
                  className="w-2.5 h-2.5 rounded-sm border border-white/30 shrink-0"
                  style={{ backgroundColor: bgColor }}
                />
              </button>
            </div>

            {/* Camera Views */}
            <div className="flex items-center gap-1 shrink-0">
              {(
                [
                  { id: 'iso', label: '3D' },
                  { id: 'top', label: 'Felül' },
                  { id: 'front', label: 'Elöl' },
                  { id: 'right', label: 'Oldalt' },
                ] as { id: CameraPreset; label: string }[]
              ).map((cam) => (
                <button
                  key={cam.id}
                  onClick={() => onCameraPreset(cam.id)}
                  className="px-2 py-1.5 rounded-md text-xs text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
                >
                  {cam.label}
                </button>
              ))}
              <button
                onClick={() => onCameraPreset('fit')}
                title="Teljes modell a nézetbe (Dupla görgőkatt / Dupla kétujjas kopp vagy F)"
                className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
