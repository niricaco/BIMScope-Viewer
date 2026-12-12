import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, Minus, PanelRightClose, Plus, Search, X } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';
import { loadPdfjs } from '../engine/pdfParser';
import 'pdfjs-dist/web/pdf_viewer.css';

export interface DocItem {
  id: string;
  fileName: string;
  buffer: Uint8Array;
}

export const DOC_DEFAULT_WIDTH = 480;
/** The 3D area keeps at least ~460 px: the panel may take what the window has left after the sidebar. */
export const clampDocWidth = (w: number, sidebar = 340) =>
  Math.round(Math.max(240, Math.min(w, 1100, window.innerWidth * 0.7, window.innerWidth - sidebar - 460)));

interface ViewerApi {
  currentPageNumber: number;
  pagesCount: number;
  currentScale: number;
  currentScaleValue: string;
  eventBus: { dispatch(name: string, data: unknown): void; on(name: string, cb: (e: never) => void): void };
}

/** One PDF in pdf.js' normal page view: paging, zoom, text search and selectable text. */
const DocViewer: React.FC<{ doc: DocItem }> = ({ doc }) => {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const api = useRef<ViewerApi | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | null = null;
    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        const lib = await import('pdfjs-dist/web/pdf_viewer.mjs');
        if (disposed || !containerRef.current || !viewerRef.current) return;
        const eventBus = new lib.EventBus();
        // External links open in a new tab (noopener), so the Kubiro page is never replaced.
        const linkService = new lib.PDFLinkService({
          eventBus,
          externalLinkTarget: lib.LinkTarget?.BLANK ?? 2,
          externalLinkRel: 'noopener noreferrer',
        });
        const findController = new lib.PDFFindController({ linkService, eventBus });
        const viewer = new lib.PDFViewer({
          container: containerRef.current,
          viewer: viewerRef.current,
          eventBus,
          linkService,
          findController,
        });
        linkService.setViewer(viewer);
        const task = pdfjs.getDocument({ data: doc.buffer.slice(), verbosity: 0 });
        const pdf = await task.promise;
        if (disposed) {
          await task.destroy();
          return;
        }
        viewer.setDocument(pdf);
        linkService.setDocument(pdf);
        eventBus.on('pagesinit', () => {
          viewer.currentScaleValue = 'page-width';
          setPages(viewer.pagesCount);
        });
        eventBus.on('pagechanging', (e: { pageNumber: number }) => setPage(e.pageNumber));
        api.current = viewer as unknown as ViewerApi;
        cleanup = () => {
          api.current = null;
          void task.destroy();
        };
      } catch {
        if (!disposed) setFailed(true);
      }
    })();
    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [doc]);

  const find = (again = false, prev = false) => {
    api.current?.eventBus.dispatch('find', {
      source: window,
      type: again ? 'again' : '',
      query,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious: prev,
      matchDiacritics: false,
    });
  };
  const zoom = (f: number) => {
    const v = api.current;
    if (v) v.currentScale = Math.max(0.2, Math.min(5, v.currentScale * f));
  };
  const btn = 'p-1.5 rounded text-slate-300 hover:text-white hover:bg-white/[0.08] disabled:opacity-30';

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center gap-1 px-2 py-1.5 border-b border-white/10 text-xs text-slate-300 flex-wrap">
        <button className={btn} aria-label={t.docs.prevPage} title={t.docs.prevPage} disabled={page <= 1} onClick={() => api.current && (api.current.currentPageNumber = page - 1)}>
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <input
          aria-label={t.docs.page}
          className="w-9 px-1 py-0.5 rounded bg-[#0E1116] border border-white/10 text-center font-mono"
          value={page}
          onChange={(e) => {
            const n = parseInt(e.target.value, 10);
            if (n >= 1 && n <= pages && api.current) api.current.currentPageNumber = n;
            else if (!Number.isNaN(n)) setPage(Math.min(Math.max(n, 1), Math.max(pages, 1)));
          }}
        />
        <span className="font-mono text-slate-400">/ {pages || '…'}</span>
        <button className={btn} aria-label={t.docs.nextPage} title={t.docs.nextPage} disabled={pages > 0 && page >= pages} onClick={() => api.current && (api.current.currentPageNumber = page + 1)}>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <span className="w-px h-4 bg-white/10 mx-1" />
        <button className={btn} aria-label={t.docs.zoomOut} title={t.docs.zoomOut} onClick={() => zoom(1 / 1.2)}>
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button className={btn} aria-label={t.docs.zoomIn} title={t.docs.zoomIn} onClick={() => zoom(1.2)}>
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button className="px-1.5 py-0.5 rounded text-[11px] text-slate-300 hover:bg-white/[0.08]" onClick={() => api.current && (api.current.currentScaleValue = 'page-width')}>
          {t.docs.fitWidth}
        </button>
        <span className="w-px h-4 bg-white/10 mx-1" />
        <div className="flex items-center gap-1 flex-1 min-w-[120px]">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            aria-label={t.docs.search}
            placeholder={t.docs.search}
            className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[#0E1116] border border-white/10"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') find(true, e.shiftKey);
            }}
          />
          <button className={btn} aria-label={t.docs.findNext} title={t.docs.findNext} onClick={() => find(true, false)}>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="relative flex-1 min-h-0 bg-[#1a1f29]">
        <div ref={containerRef} className="absolute inset-0 overflow-auto" data-testid="doc-viewer-container">
          <div ref={viewerRef} className="pdfViewer" />
        </div>
        {failed && <div className="absolute inset-0 flex items-center justify-center text-sm text-red-300 p-4">{t.docs.failed}</div>}
      </div>
    </div>
  );
};

interface Props {
  docs: DocItem[];
  activeId: string | null;
  width: number;
  onWidthChange: (w: number) => void;
  onWidthCommit: (w: number) => void;
  onSelect: (id: string) => void;
  onCloseDoc: (id: string) => void;
  onHide: () => void;
  onOpenFile: () => void;
  onOpenAsDrawing: (id: string) => void;
  notice?: string | null;
  onDismissNotice?: () => void;
}

export const DocPanel: React.FC<Props> = ({
  docs,
  activeId,
  width,
  onWidthChange,
  onWidthCommit,
  onSelect,
  onCloseDoc,
  onHide,
  onOpenFile,
  onOpenAsDrawing,
  notice,
  onDismissNotice,
}) => {
  const { t } = useTranslation();
  const active = docs.find((d) => d.id === activeId) ?? docs[0] ?? null;
  return (
    <aside
      className="relative shrink-0 h-full flex flex-col bg-[#121822] border-l border-white/10"
      style={{ width }}
      data-testid="doc-panel"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        onDoubleClick={() => onWidthCommit(DOC_DEFAULT_WIDTH)}
        onPointerDown={(e) => {
          e.preventDefault();
          const id = e.pointerId;
          const startX = e.clientX;
          const startW = width;
          let last = startW;
          const move = (ev: PointerEvent) => {
            if (ev.pointerId !== id) return;
            last = clampDocWidth(startW - (ev.clientX - startX), 340);
            onWidthChange(last);
          };
          const end = (ev: PointerEvent) => {
            if (ev.pointerId !== id) return;
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', end);
            window.removeEventListener('pointercancel', end);
            document.body.style.cursor = '';
            onWidthCommit(last);
          };
          document.body.style.cursor = 'col-resize';
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', end);
          window.addEventListener('pointercancel', end);
        }}
        className="absolute left-0 top-0 bottom-0 w-1.5 -ml-0.5 cursor-col-resize z-20 hover:bg-sky-500/40"
        title={t.docs.resize}
      />
      <div className="flex items-center gap-1 px-2 pt-2 border-b border-white/10 overflow-x-auto">
        {docs.map((d) => (
          <div
            key={d.id}
            className={`flex items-center gap-1 pl-2 pr-1 py-1 rounded-t text-xs max-w-[180px] ${
              d.id === active?.id ? 'bg-[#1a1f29] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <button className="truncate" onClick={() => onSelect(d.id)} title={d.fileName}>
              <FileText className="w-3 h-3 inline mr-1 -mt-0.5" />
              {d.fileName}
            </button>
            <button className="p-0.5 rounded hover:bg-white/10" aria-label={t.docs.close} title={t.docs.close} onClick={() => onCloseDoc(d.id)}>
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
        <button className="ml-1 p-1 rounded text-slate-300 hover:bg-white/10" aria-label={t.docs.open} title={t.docs.open} onClick={onOpenFile}>
          <Plus className="w-3.5 h-3.5" />
        </button>
        <span className="flex-1" />
        {active && (
          <button className="px-1.5 py-0.5 rounded text-[11px] text-slate-300 hover:bg-white/10 whitespace-nowrap" onClick={() => onOpenAsDrawing(active.id)} title={t.docs.asDrawingHint}>
            {t.docs.asDrawing}
          </button>
        )}
        <button className="p-1 rounded text-slate-300 hover:bg-white/10" aria-label={t.docs.hide} title={t.docs.hide} onClick={onHide}>
          <PanelRightClose className="w-3.5 h-3.5" />
        </button>
      </div>
      {notice && (
        <div className="flex items-start gap-2 px-3 py-1.5 text-[11px] bg-sky-500/10 text-sky-200 border-b border-white/10">
          <span className="flex-1">{notice}</span>
          <button className="p-0.5 rounded hover:bg-white/10" aria-label={t.docs.close} onClick={onDismissNotice}>
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
      {active ? (
        <DocViewer key={active.id} doc={active} />
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-sm text-slate-400 p-6 text-center">
          <span>{t.docs.empty}</span>
          <button className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold" onClick={onOpenFile}>
            {t.docs.open}
          </button>
        </div>
      )}
    </aside>
  );
};
