import React, { useState } from 'react';
import type { LoadedIfcModel } from '../types/bim';
import { useTranslation } from '../i18n/useTranslation';

/** Copies an anonymous structure report of a CAD drawing to the clipboard (for bug reports). */
export const DiagnosticsButton: React.FC<{ model: LoadedIfcModel }> = ({ model }) => {
  const { t } = useTranslation();
  const [names, setNames] = useState(false);
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const copy = async () => {
    const text = JSON.stringify(model.diagnostics?.(names), null, 1);
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      // clipboard blocked: offer the report as a download instead
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kubiro-diagnostics.json';
      a.click();
      URL.revokeObjectURL(url);
      setState('failed');
    }
    window.setTimeout(() => setState('idle'), 2500);
  };

  return (
    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
      <button
        onClick={copy}
        data-testid="copy-diagnostics"
        className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-slate-200"
        title={t.diagnostics.hint}
      >
        {state === 'copied' ? t.diagnostics.copied : state === 'failed' ? t.diagnostics.downloaded : t.diagnostics.copy}
      </button>
      <label className="flex items-center gap-1 cursor-pointer">
        <input type="checkbox" checked={names} onChange={(e) => setNames(e.target.checked)} />
        {t.diagnostics.names}
      </label>
    </div>
  );
};
