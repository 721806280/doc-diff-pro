import { PDFDocument, PageSizes } from 'pdf-lib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createComparisonPdf, type ComparisonPdfInput } from './comparisonPdf';

const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/AZYAAAAASUVORK5CYII=';
const blank: ComparisonPdfInput = {
  panes: [
    { title: 'Original', name: 'original.docx', content: null },
    { title: 'Revised', name: 'revised.docx', content: null }
  ],
  summary: 'No differences',
  filter: null
};

describe('comparison PDF', () => {
  const context = {
    drawImage: vi.fn(),
    save: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    restore: vi.fn()
  };
  const rasterize = vi.fn<() => Promise<void>>();
  let pages: string[];

  beforeEach(() => {
    vi.clearAllMocks();
    pages = [];
    rasterize.mockReset().mockResolvedValue(undefined);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(pixel);
    vi.spyOn(PDFDocument.prototype, 'embedJpg').mockImplementation(function (this: PDFDocument, data) {
      return this.embedPng(data);
    });
    vi.stubGlobal(
      'Image',
      class {
        src = '';
        decode() {
          pages.push(decodeURIComponent(this.src.slice(this.src.indexOf(',') + 1)));
          return rasterize();
        }
      }
    );
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.matches('.comparison-pdf')) return new DOMRect(0, 0, 1123, 794);
      if (this.matches('math')) return new DOMRect(42, 100, 35, 20);
      if (this.matches('img')) return new DOMRect(52, 850, 120, 90);
      return new DOMRect(42, 96, 505, 642);
    });
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
      return this.querySelector('p') ? 1120 : 0;
    });
    vi.spyOn(document, 'createRange').mockReturnValue(
      Object.assign(document.createRange(), {
        getClientRects: () => [new DOMRect(42, 714, 100, 30)]
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('paginates around text and draws a decoded image on its own page', async () => {
    const original = document.createElement('div');
    original.className = 'docx-render-content';
    original.innerHTML = '<p><del class="ignored-diff">旧条款</del> <math><mi>x</mi></math></p>';
    const image = Object.assign(document.createElement('img'), {
      src: 'blob:figure',
      decode: vi.fn().mockResolvedValue(undefined)
    });
    image.style.cssText = 'border:0 solid;padding:0';
    Object.defineProperties(image, {
      naturalWidth: { value: 100 },
      naturalHeight: { value: 50 }
    });
    original.append(image);
    const revised = document.createElement('div');
    revised.className = 'docx-render-content';
    revised.append(
      Object.assign(document.createElement('img'), {
        src: 'blob:broken',
        alt: 'Unreadable image',
        decode: vi.fn().mockRejectedValue(new Error('Cannot decode image'))
      })
    );

    const file = await createComparisonPdf(
      {
        panes: [
          { ...blank.panes[0], content: original },
          { ...blank.panes[1], content: revised }
        ],
        summary: '1 ignored difference',
        filter: 'inserted'
      },
      new AbortController().signal
    );
    expect(file.type).toBe('application/pdf');
    const pdf = await PDFDocument.load(await file.arrayBuffer());
    expect(pdf.getPageCount()).toBe(2);
    const [height, width] = PageSizes.A4;
    expect(pdf.getPage(0).getSize()).toEqual({ width, height });
    expect(pages[0]).toContain('data-diff-filter="inserted"');
    expect(pages[0]).toContain('class="ignored-diff">旧条款');
    expect(pages[0]).toContain('1 ignored difference');
    expect(pages[0]).toContain('data-ddv-unrenderable=""');
    expect(pages[1]).toContain('translateY(-618px)');
    expect(pages.join('')).not.toContain('blob:');
    expect(context.drawImage).toHaveBeenCalledTimes(3);
    expect(context.drawImage).toHaveBeenLastCalledWith(image, 52, 247, 120, 60);
    expect(document.querySelector('.comparison-pdf')).toBeNull();
  });

  it('strips transient focus and table-hint state while keeping ignored markers and ignoring zero-sized images', async () => {
    const original = document.createElement('div');
    original.className = 'docx-render-content';
    original.innerHTML =
      '<p><del class="focus-diff table-structure-diff ignored-diff" data-table-hint="true">旧条款</del></p>';
    const emptyImage = Object.assign(document.createElement('img'), {
      src: 'blob:empty',
      decode: vi.fn().mockResolvedValue(undefined)
    });
    emptyImage.style.cssText = 'border:0 solid;padding:0';
    Object.defineProperties(emptyImage, {
      naturalWidth: { value: 0 },
      naturalHeight: { value: 0 }
    });
    original.append(emptyImage);

    await createComparisonPdf(
      {
        panes: [{ ...blank.panes[0], content: original }, blank.panes[1]],
        summary: '1 difference',
        filter: null
      },
      new AbortController().signal
    );

    expect(pages[0]).toContain('class="ignored-diff"');
    expect(pages[0]).not.toContain('focus-diff');
    expect(pages[0]).not.toContain('table-structure-diff');
    expect(pages[0]).not.toContain('data-table-hint');
    // Only the two rasterized pages are drawn; the 0x0 image is skipped cleanly.
    expect(context.drawImage).toHaveBeenCalledTimes(2);
  });

  it('keeps an empty comparison exportable and removes the temporary layout on cancellation', async () => {
    const controller = new AbortController();
    const file = await createComparisonPdf(blank, controller.signal);
    const pdf = await PDFDocument.load(await file.arrayBuffer());
    expect(pdf.getPageCount()).toBe(1);
    expect(pages[0]).toContain('No differences');

    rasterize.mockImplementationOnce(async () => controller.abort());
    await expect(createComparisonPdf(blank, controller.signal)).rejects.toHaveProperty('name', 'AbortError');
    expect(document.querySelector('.comparison-pdf')).toBeNull();
  });

  it.each(['image', 'page'] as const)('cancels promptly while %s decoding is pending', async (pending) => {
    const controller = new AbortController();
    const flow = document.createElement('div');
    const decode = vi.fn<() => Promise<void>>().mockImplementation(() => new Promise(() => undefined));
    if (pending === 'image') {
      flow.append(Object.assign(document.createElement('img'), { src: 'blob:pending', decode }));
    } else {
      rasterize.mockImplementation(decode);
    }
    const exported = createComparisonPdf(
      { ...blank, panes: [{ ...blank.panes[0], content: flow }, blank.panes[1]] },
      controller.signal
    );
    const rejected = expect(exported).rejects.toHaveProperty('name', 'AbortError');
    await vi.waitFor(() => expect(decode).toHaveBeenCalled());
    controller.abort();

    await rejected;
    expect(document.querySelector('.comparison-pdf')).toBeNull();
  });
});
