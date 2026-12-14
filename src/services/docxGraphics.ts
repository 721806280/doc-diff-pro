/**
 * Finds the parts of a .docx that the converter drops without a trace.
 *
 * This exists because of one line in mammoth. `readDrawingElement` collects the
 * `pic:pic` descendants of a drawing and returns `combineResults` over them — so
 * a `<w:drawing>` holding a chart, a SmartArt graphic, a shape or a text box has
 * no blips, yields an empty result, and produces **no warning at all**. Word's
 * own figures therefore leave nothing behind: no element, no message, no count.
 * A comparison that silently ignores part of a document is worse than one that
 * says it could not read it, and the reader has no other way to find out.
 *
 * Formulas are counted here too. The parser subtracts the equations retained
 * in the converted HTML so only missing formulas reach the warning shown to
 * the reader. The scan was already open.
 *
 * Tracked changes are counted for a different reason. The converter renders the
 * document as if every revision had been accepted — insertions applied, deletions
 * dropped — which is the right state to compare, but a reader who is never told
 * has no way to know that is what they are looking at.
 *
 * The package is read directly rather than through mammoth, which does not expose
 * the parts it unzipped. Only the body parts are read, and only their element
 * names are counted, so this stays a scan over a few hundred kilobytes of XML.
 */

import type { DocxGraphicsReport, DocxRevisionReport, DocxScanReport } from '@/types/document';

/** Body parts worth scanning; headers and footers are converted too. */
const BODY_PART_PATTERN = /^word\/(document|header\d*|footer\d*)\.xml$/;

// Match the same transitional and strict namespaces as the converter. XML
// prefixes are aliases: `w:drawing` and `word:drawing` can be the same element.
const WORD_NAMESPACES = [
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main'
];
const MATH_NAMESPACES = [
  'http://schemas.openxmlformats.org/officeDocument/2006/math',
  'http://purl.oclc.org/ooxml/officeDocument/math'
];
const PICTURE_NAMESPACES = [
  'http://schemas.openxmlformats.org/drawingml/2006/picture',
  'http://purl.oclc.org/ooxml/drawingml/picture'
];
const RELATIONSHIP_NAMESPACES = [
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  'http://purl.oclc.org/ooxml/officeDocument/relationships'
];
const MARKUP_COMPATIBILITY_NAMESPACE = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const VML_NAMESPACE = 'urn:schemas-microsoft-com:vml';
const OFFICE_NAMESPACE = 'urn:schemas-microsoft-com:office:office';

const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;
/** Sentinel ProgID for a VML image standing outside any OLE object. */
const VML_IMAGE = 'vml-image';
/** The end record is last, behind at most a 64 KiB comment. */
const MAX_END_RECORD_SEARCH = 0xffff + 22;
const STORED = 0;
const DEFLATED = 8;
/** A size field of all ones defers to a Zip64 record this reader does not parse. */
const ZIP64_SENTINEL = 0xffffffff;
/** Bound both individual XML trees and the aggregate work over body parts. */
const MAX_BODY_PART_BYTES = 16 * 1024 * 1024;
const MAX_SCANNED_XML_BYTES = 64 * 1024 * 1024;
/**
 * Feed deflate input in small slices so a browser's `DecompressionStream`
 * cannot inflate a multi-hundred-megabyte zip bomb inside a single write
 * before the reader checks the ceiling and cancels the stream.
 */
const INFLATE_WRITE_CHUNK_BYTES = 4096;
type ScanBudget = { remainingBytes: number };

export function createEmptyGraphicsReport(): DocxGraphicsReport {
  return { nativeGraphics: 0, embeddedObjects: 0, formulas: 0, embeddedObjectKinds: [] };
}

export function createEmptyScanReport(): DocxScanReport {
  return { graphics: createEmptyGraphicsReport(), revisions: { insertions: 0, deletions: 0 } };
}

export function graphicsReportTotal(report: DocxGraphicsReport): number {
  return report.nativeGraphics + report.embeddedObjects + report.formulas;
}

/**
 * Counts the unconvertible figures in a package, or reports none if it cannot be
 * read.
 *
 * Failing soft is deliberate: this runs beside a conversion that has already
 * succeeded, and a package this reader cannot walk — Zip64, or something novel —
 * is not a reason to fail the comparison the reader is waiting for.
 */
export async function scanDocxParts(archive: ArrayBuffer): Promise<DocxScanReport> {
  const report = createEmptyScanReport();
  const budget: ScanBudget = { remainingBytes: MAX_SCANNED_XML_BYTES };

  let entries: ZipEntry[];
  try {
    entries = listEntries(archive);
  } catch {
    return createEmptyScanReport();
  }

  for (const entry of entries) {
    if (!BODY_PART_PATTERN.test(entry.name)) continue;

    // One malformed part must not discard the counts gathered from every other
    // one: a reader is better served by a partial report than by silence, which
    // is the whole reason this scan exists.
    try {
      const xml = await readEntry(archive, entry, budget);
      if (!xml) continue;

      const content = readContent(xml);
      countRevisions(content, report.revisions);
      // Counted against the document as the converter renders it, which is the
      // accepted state. A figure sitting inside a tracked deletion is not in the
      // text that was compared, and reporting it as something the comparison
      // could not look at would be reporting a figure that is not there.
      removeRejectedContent(content);
      countGraphics(content, report.graphics);
    } catch {
      continue;
    }
  }

  return report;
}

/**
 * Mammoth reads the fallback of an AlternateContent block. Word/WPS can store
 * the same figure in several choices plus a fallback, so scanning every branch
 * reports duplicates and even counts text boxes the fallback renders as text.
 */
function readContent(xml: string): Document {
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  if (document.querySelector('parsererror')) throw new Error('Invalid document XML');

  // Resolve inner alternatives first so a nested choice cannot leak into a
  // retained fallback. With no usable fallback, keep one choice for the scan
  // so a native graphic or formula dropped entirely is still reported.
  for (const alternate of Array.from(
    document.getElementsByTagNameNS(MARKUP_COMPATIBILITY_NAMESPACE, 'AlternateContent')
  ).reverse()) {
    const branches = Array.from(alternate.children).filter(
      (child) => child.namespaceURI === MARKUP_COMPATIBILITY_NAMESPACE
    );
    const fallback = branches.find((child) => child.localName === 'Fallback');
    const selected = fallback?.children.length ? fallback : branches.find((child) => child.localName === 'Choice');
    alternate.replaceWith(...(selected?.childNodes ?? []));
  }
  return document;
}

/**
 * Tracked insertions and deletions, counted as the marks Word wrote rather than
 * as edits: one reworded sentence can carry several of either, so the numbers say
 * "this document still holds revisions", not "this many things changed".
 */
function countRevisions(document: Document, revisions: DocxRevisionReport): void {
  revisions.insertions += elements(document, WORD_NAMESPACES, 'ins').length;
  revisions.deletions += elements(document, WORD_NAMESPACES, 'del').length;
}

/**
 * Remove rejected subtrees without consuming adjacent content. A deletion mark
 * in run properties has no children, so removing that element leaves the rest
 * of its run intact. Nested deletions are removed with their outer container.
 */
function removeRejectedContent(document: Document): void {
  for (const name of ['del', 'moveFrom']) {
    for (const element of elements(document, WORD_NAMESPACES, name)) element.remove();
  }
}

function countGraphics(document: Document, report: DocxGraphicsReport): void {
  for (const drawing of elements(document, WORD_NAMESPACES, 'drawing')) {
    // A drawing carrying a picture became an `<img>` and is compared already;
    // one without is a figure Word rendered itself.
    if (drawing.children.length > 0 && elements(drawing, PICTURE_NAMESPACES, 'pic').length === 0) {
      report.nativeGraphics++;
    }
  }

  countEmbeddedObjects(document, report);
  // Mammoth emits one MathML root per display paragraph, even when it holds
  // several equations. Count those groups and the remaining inline equations
  // in the same units as the rendered output the parser subtracts.
  report.formulas += elements(document, MATH_NAMESPACES, 'oMathPara').length;
  for (const equation of elements(document, MATH_NAMESPACES, 'oMath')) {
    if (!hasAncestor(equation, MATH_NAMESPACES, 'oMathPara')) report.formulas++;
  }
}

/**
 * One count per figure, not per element.
 *
 * An OLE object stores its own preview, so the usual shape is a `w:object`
 * wrapping a `v:imagedata` that points at an EMF — one figure, two elements.
 * Counting both reported a document's three embedded equations as six. Only a
 * `v:imagedata` standing outside any object is a figure in its own right.
 */
function countEmbeddedObjects(document: Document, report: DocxGraphicsReport): void {
  const objects = elements(document, WORD_NAMESPACES, 'object');
  report.embeddedObjects += objects.length;
  for (const object of objects) {
    const ole = object.getElementsByTagNameNS(OFFICE_NAMESPACE, 'OLEObject')[0];
    const preview = Array.from(object.getElementsByTagName('*')).find((element) =>
      element.hasAttributeNS(OFFICE_NAMESPACE, 'title')
    );
    report.embeddedObjectKinds.push({
      progId: ole?.getAttribute('ProgID') ?? '',
      title: preview?.getAttributeNS(OFFICE_NAMESPACE, 'title') ?? ''
    });
  }

  // WPS text boxes can carry empty markers with no image relationship. A real
  // VML image is a separate figure only when it is outside an object's preview.
  for (const image of Array.from(document.getElementsByTagNameNS(VML_NAMESPACE, 'imagedata'))) {
    if (!RELATIONSHIP_NAMESPACES.some((namespace) => image.getAttributeNS(namespace, 'id'))) continue;
    if (hasAncestor(image, WORD_NAMESPACES, 'object')) continue;
    report.embeddedObjects++;
    report.embeddedObjectKinds.push({ progId: VML_IMAGE, title: '' });
  }
}

function elements(root: Document | Element, namespaces: readonly string[], localName: string): Element[] {
  return Array.from(root.getElementsByTagNameNS('*', localName)).filter((element) =>
    namespaces.includes(element.namespaceURI ?? '')
  );
}

function hasAncestor(element: Element, namespaces: readonly string[], localName: string): boolean {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent.localName === localName && namespaces.includes(parent.namespaceURI ?? '')) return true;
  }
  return false;
}

type ZipEntry = {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
};

/**
 * The central directory, which is the only place a zip's contents are listed
 * authoritatively — local headers may understate sizes when written by a streaming
 * writer.
 */
function listEntries(archive: ArrayBuffer): ZipEntry[] {
  const view = new DataView(archive);
  const endOffset = findEndRecord(view);
  if (endOffset < 0) return [];

  const entryCount = view.getUint16(endOffset + 10, true);
  let offset = view.getUint32(endOffset + 16, true);
  const directoryEnd = Math.min(endOffset, offset + view.getUint32(endOffset + 12, true));
  const entries: ZipEntry[] = [];

  for (let index = 0; index < entryCount; index++) {
    if (offset + 46 > directoryEnd) break;
    if (view.getUint32(offset, true) !== CENTRAL_DIRECTORY_ENTRY) break;

    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);
    const nextOffset = offset + 46 + nameLength + extraLength + commentLength;
    if (nextOffset > directoryEnd) break;

    if (
      compressedSize !== ZIP64_SENTINEL &&
      uncompressedSize !== ZIP64_SENTINEL &&
      localHeaderOffset !== ZIP64_SENTINEL
    ) {
      entries.push({
        name: decodeAscii(archive, offset + 46, nameLength),
        compressionMethod: view.getUint16(offset + 10, true),
        compressedSize,
        uncompressedSize,
        localHeaderOffset
      });
    }

    offset = nextOffset;
  }

  return entries;
}

function findEndRecord(view: DataView): number {
  const earliest = Math.max(0, view.byteLength - MAX_END_RECORD_SEARCH);
  for (let offset = view.byteLength - 22; offset >= earliest; offset--) {
    if (
      view.getUint32(offset, true) === END_OF_CENTRAL_DIRECTORY &&
      offset + 22 + view.getUint16(offset + 20, true) === view.byteLength
    )
      return offset;
  }

  return -1;
}

async function readEntry(archive: ArrayBuffer, entry: ZipEntry, budget: ScanBudget): Promise<string | null> {
  const maxBytes = Math.min(MAX_BODY_PART_BYTES, budget.remainingBytes);
  if (maxBytes === 0 || entry.uncompressedSize > maxBytes) return null;
  const view = new DataView(archive);
  const header = entry.localHeaderOffset;
  if (header + 30 > view.byteLength || view.getUint32(header, true) !== LOCAL_FILE_HEADER) return null;

  const start = header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true);
  if (start + entry.compressedSize > view.byteLength) return null;
  const bytes = new Uint8Array(archive, start, entry.compressedSize);

  if (entry.compressionMethod === STORED) {
    if (bytes.byteLength > maxBytes) return null;
    budget.remainingBytes -= bytes.byteLength;
    return new TextDecoder().decode(bytes);
  }
  if (entry.compressionMethod !== DEFLATED) return null;

  return inflateRaw(bytes, maxBytes, budget);
}

/**
 * Inflates a raw deflate stream with the platform's own decompressor.
 *
 * Fed and drained by hand rather than through `Blob.stream()` and `Response`:
 * jsdom implements neither over a stream, so routing through them would leave
 * this path testable only in a browser. Writing is kicked off without being
 * awaited first, because a writer does not settle until a reader drains it.
 */
async function inflateRaw(
  bytes: Uint8Array<ArrayBuffer>,
  maxBytes: number,
  budget: ScanBudget
): Promise<string | null> {
  if (typeof DecompressionStream !== 'function') return null;

  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const pump = (async () => {
    for (let offset = 0; offset < bytes.byteLength; offset += INFLATE_WRITE_CHUNK_BYTES) {
      await writer.write(bytes.subarray(offset, offset + INFLATE_WRITE_CHUNK_BYTES));
    }
    await writer.close();
  })();
  // Attach a handler immediately, including while the read side is pending.
  const settledPump = pump.catch(() => {});

  const reader = stream.readable.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let byteLength = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        byteLength += value.byteLength;
        budget.remainingBytes = Math.max(0, budget.remainingBytes - value.byteLength);
        if (byteLength > maxBytes) throw new Error('DOCX XML scan limit exceeded');
        text += decoder.decode(value, { stream: true });
      }
    }
    await pump;
    return text + decoder.decode();
  } catch (error) {
    // Cancellation releases decompressor backpressure so the writer settles
    // when a corrupt or oversized part makes us stop draining its output.
    await reader.cancel(error).catch(() => {});
    throw error;
  } finally {
    // A corrupt stream can reject the read loop before `pump` is awaited; settle
    // its write side here so its rejection cannot escape as a global
    // unhandledrejection after this function has already thrown.
    await settledPump;
    reader.releaseLock();
    writer.releaseLock();
  }
}

function decodeAscii(archive: ArrayBuffer, offset: number, length: number): string {
  return new TextDecoder().decode(new Uint8Array(archive, offset, length));
}
