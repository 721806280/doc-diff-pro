import { PDFDocument, PageSizes } from 'pdf-lib';
import type { DiffChangeKind } from '@/types/diff';
import { UNRENDERABLE_IMAGE_ATTRIBUTE } from '@/utils/sanitizeDocumentHtml';
import { awaitWithAbort } from '@/utils/awaitWithAbort';
import documentStyles from '@/styles/document-pane.css?inline';
import pdfStyles from '@/styles/comparison-pdf.css?inline';

/**
 * Snapshot input for PDF rendering. `createComparisonPdf` takes ownership of
 * each pane's `content` subtree (reparenting it into an offscreen stage and
 * replacing images with placeholders), so callers must pass cloned nodes.
 */
type PdfPane = { title: string; name: string; content: HTMLElement | null };

export type ComparisonPdfInput = {
  panes: readonly [PdfPane, PdfPane];
  summary: string;
  filter: DiffChangeKind | null;
};

const [paperHeight, paperWidth] = PageSizes.A4;
const width = Math.round(paperWidth * (96 / 72));
const height = Math.round(paperHeight * (96 / 72));
const rasterScale = 2;
const transparentPixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function buildSheet({ panes, summary, filter }: ComparisonPdfInput) {
  const sheet = element('section', 'comparison-pdf');
  sheet.style.width = `${width}px`;
  sheet.style.height = `${height}px`;
  const stylesheet = document.createElement('style');
  stylesheet.textContent = pdfStyles;

  const header = element('header', 'comparison-pdf__pair');
  const body = element('div', 'comparison-pdf__pair');
  if (filter) body.dataset.diffFilter = filter;
  const columns = panes.map(({ title, name, content }) => {
    const heading = element('div', 'comparison-pdf__heading');
    heading.append(element('strong', '', title), element('span', 'comparison-pdf__name', name));
    header.append(heading);

    const column = element('div', 'comparison-pdf__column');
    const flow = content ?? element('div', 'docx-render-content');
    stripInteractiveReviewState(flow);
    flow.classList.add('comparison-pdf__flow');
    column.append(flow);
    body.append(column);
    return { viewport: column, flow };
  });

  const footer = element('footer', 'comparison-pdf__footer');
  const pageNumber = element('span', '');
  footer.append(element('span', '', summary), pageNumber);
  sheet.append(stylesheet, header, body, footer);
  return { sheet, columns, pageNumber };
}

function stripInteractiveReviewState(flow: HTMLElement): void {
  for (const node of flow.querySelectorAll<HTMLElement>('.focus-diff, .table-structure-diff, [data-table-hint]')) {
    node.classList.remove('focus-diff', 'table-structure-diff');
    delete node.dataset.tableHint;
  }
}

type VerticalSpan = { top: number; bottom: number };
type PageImage = { source: HTMLImageElement; x: number; y: number; width: number; height: number };

function mergeOverlappingSpans(spans: VerticalSpan[]): VerticalSpan[] {
  const merged: VerticalSpan[] = [];
  for (const span of spans.sort((a, b) => a.top - b.top)) {
    const last = merged.at(-1);
    if (last && span.top < last.bottom) last.bottom = Math.max(last.bottom, span.bottom);
    else merged.push(span);
  }
  return merged;
}

function paginate(flow: HTMLElement, bodyHeight: number): VerticalSpan[] {
  if (bodyHeight <= 0) throw new Error('PDF page has no space for document content.');
  const origin = flow.getBoundingClientRect().top;
  const height = flow.scrollHeight;
  const spanFor = (rect: DOMRect): VerticalSpan => ({
    top: Math.floor(rect.top - origin),
    bottom: Math.ceil(rect.bottom - origin)
  });

  // Find boundaries in the continuous flow so tall table cells can continue
  // across pages in browsers that cannot fragment rows into CSS columns.
  const content: VerticalSpan[] = [];
  const range = document.createRange();
  const text = document.createTreeWalker(flow, NodeFilter.SHOW_TEXT);
  for (let node = text.nextNode(); node; node = text.nextNode()) {
    if (!node.textContent?.trim()) continue;
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (rect.height > 0) content.push(spanFor(rect));
    }
  }
  for (const item of flow.querySelectorAll('img, math')) {
    content.push(spanFor(item.getBoundingClientRect()));
  }

  const blocks = Array.from(flow.querySelectorAll('tr, h1, h2, h3, h4, h5, h6, p:has(img)'), (block) =>
    spanFor(block.getBoundingClientRect())
  ).filter(({ top, bottom }) => bottom - top <= bodyHeight);
  const lines = mergeOverlappingSpans(content);
  const keepTogether = mergeOverlappingSpans(blocks);
  const breakBefore = (spans: VerticalSpan[], at: number) =>
    spans.findLast((span) => span.top < at && span.bottom > at)?.top ?? at;

  const pages: VerticalSpan[] = [];
  for (let top = 0; top < height;) {
    const limit = Math.min(top + bodyHeight, height);
    const blockBreak = breakBefore(keepTogether, limit);
    const candidate = blockBreak - top >= bodyHeight / 2 ? blockBreak : limit;
    const lineBreak = breakBefore(lines, candidate);
    const bottom = lineBreak > top ? lineBreak : limit;
    pages.push({ top, bottom });
    top = bottom;
  }
  return pages;
}

function collectImages(flow: HTMLElement, bounds: DOMRect): PageImage[] {
  const images = Array.from(flow.querySelectorAll<HTMLImageElement>('img[src]'), (source) => {
    const box = source.getBoundingClientRect();
    const style = getComputedStyle(source);
    const left = parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
    const right = parseFloat(style.borderRightWidth) + parseFloat(style.paddingRight);
    const top = parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop);
    const bottom = parseFloat(style.borderBottomWidth) + parseFloat(style.paddingBottom);
    const width = box.width - left - right;
    const height = box.height - top - bottom;
    const fit =
      source.naturalWidth > 0 && source.naturalHeight > 0
        ? Math.min(width / source.naturalWidth, height / source.naturalHeight)
        : 0;
    const image = {
      source,
      x: box.left - bounds.left + left + (width - source.naturalWidth * fit) / 2,
      y: box.top - bounds.top + top + (height - source.naturalHeight * fit) / 2,
      width: source.naturalWidth * fit,
      height: source.naturalHeight * fit
    };
    return { image, box };
  });

  // WebKit may omit nested images when drawing SVG foreignObjects. Draw the
  // pixels on the PDF canvas and keep the original boxes in the paginated DOM.
  for (const { image, box } of images) {
    const placeholder = image.source.cloneNode(false) as HTMLImageElement;
    placeholder.src = transparentPixel;
    placeholder.alt = '';
    placeholder.style.width = `${box.width}px`;
    placeholder.style.height = `${box.height}px`;
    image.source.replaceWith(placeholder);
  }
  return images.map(({ image }) => image).filter(({ width, height }) => width > 0 && height > 0);
}

function drawColumnImages(
  context: CanvasRenderingContext2D,
  images: PageImage[],
  viewport: DOMRect,
  page: VerticalSpan
): void {
  context.save();
  context.scale(rasterScale, rasterScale);
  context.beginPath();
  context.rect(viewport.x, viewport.y, viewport.width, page.bottom - page.top);
  context.clip();
  for (const { source, x, y, width, height } of images) {
    if (y < page.bottom && y + height > page.top) {
      context.drawImage(source, viewport.x + x, viewport.y + y - page.top, width, height);
    }
  }
  context.restore();
}

export async function createComparisonPdf(input: ComparisonPdfInput, signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted();
  const pdf = await awaitWithAbort(PDFDocument.create(), signal);
  signal.throwIfAborted();
  const { sheet, columns, pageNumber } = buildSheet(input);
  const stage = document.createElement('div');
  stage.setAttribute('aria-hidden', 'true');
  stage.inert = true;
  stage.style.cssText = `position:fixed;left:-${width * 2}px;top:0;pointer-events:none;`;
  stage.append(sheet);
  document.body.append(stage);

  const canvas = document.createElement('canvas');
  try {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('PDF canvas is unavailable.');
    await Promise.all(
      Array.from(sheet.querySelectorAll<HTMLImageElement>('img[src]'), async (image) => {
        image.loading = 'eager';
        try {
          await awaitWithAbort(image.decode(), signal);
        } catch {
          signal.throwIfAborted();
          image.removeAttribute('src');
          image.setAttribute(UNRENDERABLE_IMAGE_ATTRIBUTE, '');
        }
      })
    );
    signal.throwIfAborted();

    const sheetBounds = sheet.getBoundingClientRect();
    const layout = columns.map(({ viewport, flow }) => {
      const bounds = viewport.getBoundingClientRect();
      const position = new DOMRect(
        bounds.left - sheetBounds.left,
        bounds.top - sheetBounds.top,
        bounds.width,
        bounds.height
      );
      const pages = paginate(flow, Math.floor(bounds.height));
      const images = collectImages(flow, flow.getBoundingClientRect());
      return { viewport, flow, position, pages, images };
    });
    const pageCount = Math.max(1, ...layout.map(({ pages }) => pages.length));

    const serializer = new XMLSerializer();
    // Document content never changes between pages; only viewport heights,
    // translateY offsets and the page counter do. Serialize and URL-encode each
    // column's children once so multi-page exports do not re-walk the whole DOM.
    const svgPrefix = encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><style><![CDATA[${documentStyles}]]></style><foreignObject width="100%" height="100%">`
    );
    const svgSuffix = encodeURIComponent('</foreignObject></svg>');
    const encodedFlows = layout.map(({ flow }, columnIndex) => {
      const children = Array.from(flow.childNodes, (child) => serializer.serializeToString(child)).join('');
      const marker = `pdf-flow-${columnIndex}`;
      flow.replaceChildren(document.createComment(marker));
      return {
        encodedMarker: encodeURIComponent(`<!--${marker}-->`),
        encodedChildren: encodeURIComponent(children)
      };
    });

    for (let index = 0; index < pageCount; index++) {
      signal.throwIfAborted();
      for (const { viewport, flow, pages } of layout) {
        const page = pages[index];
        viewport.style.height = page ? `${page.bottom - page.top}px` : '0px';
        flow.style.transform = page ? `translateY(-${page.top}px)` : '';
      }
      pageNumber.textContent = `${index + 1} / ${pageCount}`;

      let encodedSheet = encodeURIComponent(serializer.serializeToString(sheet));
      for (const { encodedMarker, encodedChildren } of encodedFlows) {
        // Use a replacer function so `$` sequences in encoded markup stay literal.
        encodedSheet = encodedSheet.replace(encodedMarker, () => encodedChildren);
      }
      const rendered = new Image();
      try {
        rendered.src = `data:image/svg+xml;charset=utf-8,${svgPrefix}${encodedSheet}${svgSuffix}`;
        await awaitWithAbort(rendered.decode(), signal);
        signal.throwIfAborted();

        canvas.width = width * rasterScale;
        canvas.height = height * rasterScale;
        context.drawImage(rendered, 0, 0, canvas.width, canvas.height);
        for (const { position, pages, images } of layout) {
          const page = pages[index];
          if (page && images.length) drawColumnImages(context, images, position, page);
        }
      } finally {
        rendered.src = '';
      }
      const picture = await awaitWithAbort(pdf.embedJpg(canvas.toDataURL('image/jpeg', 0.94)), signal);
      signal.throwIfAborted();
      const page = pdf.addPage([paperWidth, paperHeight]);
      page.drawImage(picture, { x: 0, y: 0, width: paperWidth, height: paperHeight });
    }

    const bytes = await awaitWithAbort(pdf.save(), signal);
    signal.throwIfAborted();
    return new Blob([new Uint8Array(bytes).buffer], { type: 'application/pdf' });
  } finally {
    for (const image of sheet.querySelectorAll('img[src]')) image.removeAttribute('src');
    stage.remove();
    canvas.width = 0;
    canvas.height = 0;
  }
}
