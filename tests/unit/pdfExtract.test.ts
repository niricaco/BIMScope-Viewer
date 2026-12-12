import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { extractPdfPage } from '../../src/engine/pdfExtract';

describe('extractPdfPage', () => {
  it('reads paths, layers (OCG) and text from a vector PDF', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const data = new Uint8Array(fs.readFileSync('tests/fixtures/plan.pdf'));
    const doc = await pdfjs.getDocument({ data, useSystemFonts: false, verbosity: 0 }).promise;
    const page = await doc.getPage(1);
    const ocg = await doc.getOptionalContentConfig();
    const { done } = await extractPdfPage(page as never, pdfjs.OPS as never, ocg as never, (id) => ocg.isVisible?.({ type: 'OCG', id }) ?? true);
    const names = done.layers.map((l) => l.name).sort();
    expect(names).toEqual(['PDF', 'Text', 'Walls']);
    const walls = done.layers.find((l) => l.name === 'Walls')!;
    expect(walls.positions.length / 6).toBe(2); // two segments of the polyline
    expect(done.layers.find((l) => l.name === 'Text')!.texts[0].s).toBe('ROOM 101');
    expect(done.entities.filter((e) => e.t === 'PATH').length).toBe(2);
  });
});
