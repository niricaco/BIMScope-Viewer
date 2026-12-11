import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Crosshair, X } from 'lucide-react';
import { IfcElementRecord, UnitSystem } from '../types/bim';
import { getIfcCategoryLabel } from '../utils/ifcCategories';
import { formatDistance } from '../utils/units';
import { useTranslation } from '../i18n/useTranslation';

interface PropertiesPanelProps {
  element: IfcElementRecord;
  unitSystem: UnitSystem;
  onFocus: () => void;
  onClose: () => void;
}

/** Floating, collapsible properties panel for the selected element (docked on the right of the viewport). */
export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({ element, unitSystem, onFocus, onClose }) => {
  const { lang, t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);

  const dims = useMemo(() => {
    if (element.worldBox.isEmpty()) return null;
    const { min, max } = element.worldBox;
    return { x: Math.abs(max.x - min.x), y: Math.abs(max.y - min.y), z: Math.abs(max.z - min.z) };
  }, [element]);

  return (
    <div
      data-testid="properties-panel"
      className="absolute right-3 top-14 z-20 w-[300px] max-w-[calc(100%-1.5rem)] max-h-[calc(100%-8rem)] flex flex-col rounded-lg bg-[#141922]/95 border border-white/10 shadow-xl backdrop-blur-sm"
    >
      <div className="flex items-start gap-2 px-3 py-2.5 border-b border-white/[0.08]">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-white break-words">{element.name}</div>
          <div className="text-xs text-sky-400 mt-0.5">{getIfcCategoryLabel(element.ifcType, lang)}</div>
        </div>
        <button
          onClick={onFocus}
          title={t.inspector.focus}
          className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.08] shrink-0"
        >
          <Crosshair className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.08] shrink-0"
        >
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
        <button
          onClick={onClose}
          className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.08] shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {!collapsed && (
        <div className="overflow-y-auto p-3 space-y-3">
          <div className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">{t.inspector.storey}</span>
              <span className="text-slate-200 text-right">{element.storeyName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">ExpressID</span>
              <span className="font-mono tabular-nums text-slate-200">#{element.expressID}</span>
            </div>
            {element.globalId && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">{t.inspector.guid}</span>
                <span className="font-mono text-[11px] text-slate-300 truncate max-w-[170px]">
                  {element.globalId}
                </span>
              </div>
            )}
            {dims && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">{t.inspector.dimensions}</span>
                <span className="font-mono tabular-nums text-slate-200 text-right">
                  {formatDistance(dims.x, unitSystem)} × {formatDistance(dims.z, unitSystem)} ×{' '}
                  {formatDistance(dims.y, unitSystem)}
                </span>
              </div>
            )}
          </div>

          {element.propertySets.map((pset, i) => (
            <div key={i} className="pt-3 border-t border-white/[0.08] space-y-2">
              <div className="text-xs font-semibold text-slate-200">{pset.name}</div>
              <div className="space-y-1.5">
                {pset.properties.map((p, j) => (
                  <div key={j} className="flex justify-between gap-2 text-xs">
                    <span className="text-slate-400 truncate">{p.name}</span>
                    <span className="text-slate-200 font-mono tabular-nums text-right break-all">{p.value}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
