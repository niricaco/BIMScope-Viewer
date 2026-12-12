import React, { useState } from 'react';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  /** Current real-world scale denominator (paper = 1). */
  ratio: number;
  /** Length of the latest measurement in metres, for calibration. */
  lastMeasured: number | null;
  imperial: boolean;
  onApply: (ratio: number) => void;
}

/** Scale of a PDF drawing: type a ratio (1:50) or calibrate from a measured known distance. */
export const ScaleControl: React.FC<Props> = ({ ratio, lastMeasured, imperial, onApply }) => {
  const { t } = useTranslation();
  const [value, setValue] = useState(String(Math.round(ratio * 1000) / 1000));
  const [actual, setActual] = useState('');
  const unitLabel = imperial ? 'ft' : 'm';
  const toMetres = (v: number) => (imperial ? v * 0.3048 : v);
  const parse = (s: string) => parseFloat(s.replace(',', '.'));
  const inputCls = 'w-20 px-1.5 py-1 rounded bg-[#0E1116] border border-white/10 text-xs font-mono text-slate-100';
  const btnCls = 'px-2 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-semibold disabled:opacity-40';
  return (
    <div className="mt-2 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-2 space-y-2" data-testid="scale-control">
      <div className="text-[11px] font-semibold text-slate-200">{t.pdfScale.title}</div>
      <div className="flex items-center gap-1.5 text-xs text-slate-300">
        <span>1 :</span>
        <input aria-label={t.pdfScale.ratio} className={inputCls} value={value} onChange={(e) => setValue(e.target.value)} />
        <button className={btnCls} disabled={!(parse(value) > 0)} onClick={() => onApply(parse(value))}>
          {t.pdfScale.apply}
        </button>
      </div>
      <div className="text-[10px] text-slate-400 leading-snug">{t.pdfScale.hint}</div>
      {lastMeasured !== null && (
        <div className="flex items-center gap-1.5 text-xs text-slate-300">
          <input aria-label={t.pdfScale.actual} placeholder={t.pdfScale.actual} className={inputCls} value={actual} onChange={(e) => setActual(e.target.value)} />
          <span>{unitLabel}</span>
          <button
            className={btnCls}
            disabled={!(parse(actual) > 0) || lastMeasured <= 0}
            onClick={() => onApply((ratio * toMetres(parse(actual))) / lastMeasured)}
          >
            {t.pdfScale.calibrate}
          </button>
        </div>
      )}
    </div>
  );
};
