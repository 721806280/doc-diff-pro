import { createEmptyGraphicsReport } from '@/services/docxGraphics';
import { createEmptyImageComparisonSummary } from '@/utils/textDiffCore';
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '@/i18n';
import type { ParsedDocx } from '@/services/docxParser';
import App from './App';

const mocks = vi.hoisted(() => ({
  parseDocx: vi.fn(),
  compareDocuments: vi.fn(),
  resolveTableStructureHint: vi.fn(),
  loadSampleDocuments: vi.fn(),
  createComparisonPdf: vi.fn()
}));

vi.mock('@/services/docxParser', () => ({ parseDocx: mocks.parseDocx }));
vi.mock('@/services/sampleDocuments', () => ({ loadSampleDocuments: mocks.loadSampleDocuments }));
vi.mock('@/services/comparisonPdf', () => ({ createComparisonPdf: mocks.createComparisonPdf }));
vi.mock('@/services/diffEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/diffEngine')>()),
  compareDocuments: mocks.compareDocuments
}));
vi.mock('@/utils/tableStructureHint', () => ({ resolveTableStructureHint: mocks.resolveTableStructureHint }));
vi.mock('@/config/userSettings', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/config/userSettings')>();
  return {
    ...original,
    readSavedUserSettings: () => ({
      ...original.DEFAULT_USER_SETTINGS,
      enableDiffIgnore: true
    }),
    writeSavedUserSettings: vi.fn()
  };
});

describe('React app workflow', () => {
  let root: Root;
  let host: HTMLDivElement;

  beforeEach(() => {
    setLocale('en');
    vi.useRealTimers();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    mocks.parseDocx.mockReset();
    mocks.compareDocuments.mockReset().mockResolvedValue(emptyComparison());
    mocks.resolveTableStructureHint.mockReset().mockReturnValue(null);
    mocks.loadSampleDocuments.mockReset();
    mocks.createComparisonPdf.mockReset().mockResolvedValue(new Blob(['%PDF-'], { type: 'application/pdf' }));
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    if (vi.isFakeTimers()) {
      // Flush jsdom's RenderingScheduler frame timer before restoring real
      // timers; discarding its fake timer leaves #timer non-null and stalls
      // requestAnimationFrame for later tests in this file.
      vi.runOnlyPendingTimers();
      vi.useRealTimers();
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders both document upload panes', () => {
    renderApp();
    expect(host.textContent).toContain('Original document (A)');
    expect(host.textContent).toContain('Revised document (B)');
    expect(host.querySelectorAll('input[type="file"]')).toHaveLength(2);
    expect(window.DocDiffPro).toBeUndefined();
  });

  it('uses system appearance for the toolbar while keeping manual appearance fixed', () => {
    const media = Object.assign(new EventTarget(), { matches: true });
    const matchMedia = vi.fn(() => media);
    vi.stubGlobal('matchMedia', matchMedia);
    renderApp();

    const button = host.querySelector<HTMLButtonElement>('.appearance-trigger')!;
    const app = host.querySelector<HTMLElement>('.app-container')!;
    const rootStyle = document.documentElement.style;
    expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
    expect(rootStyle.getPropertyValue('--color-scheme')).toBe('dark');
    expect(button.title).toBe('Following system (currently dark) · Switch to light mode');

    media.matches = false;
    act(() => {
      media.dispatchEvent(new Event('change'));
    });
    expect(app.style.getPropertyValue('--color-scheme')).toBe('light');
    expect(rootStyle.getPropertyValue('--color-scheme')).toBe('light');
    expect(button.title).toBe('Following system (currently light) · Switch to night mode');

    act(() => button.click());
    expect(rootStyle.getPropertyValue('--color-scheme')).toBe('dark');
    expect(button.getAttribute('aria-label')).toBe('Switch to light mode');
    act(() => button.click());
    expect(rootStyle.getPropertyValue('--color-scheme')).toBe('light');
    expect(button.getAttribute('aria-label')).toBe('Switch to automatic mode (follow system)');

    media.matches = true;
    act(() => {
      media.dispatchEvent(new Event('change'));
    });
    expect(rootStyle.getPropertyValue('--color-scheme')).toBe('light');
    expect(button.getAttribute('aria-label')).toBe('Switch to night mode');
  });

  it('rebuilds document errors when the interface locale changes', async () => {
    renderApp();
    await selectFile(0, new File(['text'], 'notes.txt'));
    expect(host.querySelector('.side-original')?.textContent).toContain('Only .docx files are supported');
    await act(async () => {
      setLocale('zh-CN');
      await Promise.resolve();
    });
    expect(host.querySelector('.side-original')?.textContent).toContain('仅支持上传 .docx 文件');
  });

  it('rejects invalid, empty, and oversized files before parsing', async () => {
    renderApp();
    await selectFile(0, new File(['text'], 'notes.txt'));
    await selectFile(0, new File([], 'empty.docx'));
    await selectFile(0, fileWithSize('large.docx', 26 * 1024 * 1024));
    expect(mocks.parseDocx).not.toHaveBeenCalled();
    expect(host.querySelector('.side-original')?.textContent).toContain('25 MB');
    expect(host.querySelector('.compare-toast')?.textContent).toContain('25 MB');
  });

  it('keeps the newest file when an older parse finishes later', async () => {
    const first = deferred<ParsedDocx>();
    const second = deferred<ParsedDocx>();
    mocks.parseDocx.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    renderApp();
    dispatchFile(0, new File(['old'], 'old.docx'));
    dispatchFile(0, new File(['new'], 'new.docx'));
    await act(async () => {
      second.resolve(parsed('<p>new content</p>'));
      await Promise.resolve();
    });
    await act(async () => {
      first.resolve(parsed('<p>old content</p>'));
      await Promise.resolve();
    });
    expect(host.querySelector('.side-original')?.textContent).toContain('new.docx');
    expect(host.querySelector('.side-original')?.textContent).not.toContain('old.docx');
  });

  it('compares automatically when both documents are ready', async () => {
    await mountComparedApp();
    expect(mocks.compareDocuments).toHaveBeenCalledTimes(1);
    expect(mocks.compareDocuments).toHaveBeenCalledWith(
      '<p>baseline</p>',
      '<p>revised</p>',
      expect.objectContaining({ granularity: 'char' })
    );
    expect(host.querySelector('.floating-navigator')).toBeTruthy();
  });

  it('assigns two files dropped on an empty pane to A and B in order', async () => {
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>baseline</p>')).mockResolvedValueOnce(parsed('<p>revised</p>'));
    renderApp();
    const baseline = new File(['a'], 'baseline.docx');
    const revised = new File(['b'], 'revised.docx');

    await dropFiles(1, baseline, revised);

    expect(host.querySelector('.side-original .file-name-text')?.textContent).toBe(baseline.name);
    expect(host.querySelector('.side-revision .file-name-text')?.textContent).toBe(revised.name);
    expect(mocks.compareDocuments).toHaveBeenCalledOnce();
  });

  it('keeps the loaded document when multiple files are dropped on the other pane', async () => {
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>baseline</p>')).mockResolvedValueOnce(parsed('<p>revised</p>'));
    renderApp();
    const baseline = new File(['a'], 'baseline.docx');
    const revised = new File(['b'], 'revised.docx');

    await selectFile(0, baseline);
    expect(host.querySelector('.side-revision .pane-upload-zone small')?.textContent).toBe('Click or drag to upload');
    await dropFiles(1, revised, new File(['c'], 'extra.docx'));

    expect(host.querySelector('.side-original .file-name-text')?.textContent).toBe(baseline.name);
    expect(host.querySelector('.side-revision .file-name-text')?.textContent).toBe(revised.name);
    expect(mocks.parseDocx).toHaveBeenCalledTimes(2);
  });

  it('filters differences across the map, navigation, and ignore actions', async () => {
    await mountComparedApp({
      originalHtml: '<p><del data-diff-id="diff-1">old</del> <del data-diff-id="diff-3">removed</del></p>',
      revisedHtml:
        '<p><ins data-diff-id="diff-1">new</ins> <ins data-diff-id="diff-2">added one</ins> <ins data-diff-id="diff-4">added two</ins></p>',
      summary: { ...EMPTY_TEST_SUMMARY, total: 4, modified: 1, inserted: 2, deleted: 1, similarity: 0.5 }
    });
    const inserted = host.querySelector<HTMLButtonElement>('.kind-filter.inserted')!;
    const focusedDiff = () => host.querySelector('.focus-diff')?.getAttribute('data-diff-id');
    const activeCount = () => host.querySelector('.diff-progress')?.getAttribute('aria-valuemax');
    const press = (key: string, altKey = false) =>
      act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key, altKey, cancelable: true })));

    act(() => {
      inserted.focus();
      inserted.click();
    });
    expect(document.activeElement).toBe(inserted);
    expect(inserted.getAttribute('aria-pressed')).toBe('true');
    expect(
      Array.from(host.querySelectorAll('.diff-map__marker'), (marker) => marker.getAttribute('data-diff-index'))
    ).toEqual(['2', '4']);
    expect(activeCount()).toBe('2');
    expect(focusedDiff()).toBe('diff-2');
    expect(host.querySelector<HTMLButtonElement>('.btn-action-nav--previous')?.disabled).toBe(true);

    await press('ArrowDown', true);
    expect(focusedDiff()).toBe('diff-4');
    expect(host.querySelector<HTMLButtonElement>('.btn-action-nav--next')?.disabled).toBe(true);
    await press('i');
    expect(focusedDiff()).toBe('diff-2');
    expect(activeCount()).toBe('1');
    await press('i');
    expect(focusedDiff()).toBeUndefined();
    expect(host.querySelector('.ignored-empty')?.textContent).toContain('All filtered differences are ignored.');

    act(() => host.querySelector<HTMLButtonElement>('.ignored-empty button')?.click());
    expect(inserted.getAttribute('aria-pressed')).toBe('false');
    expect(host.querySelectorAll('.diff-map__marker')).toHaveLength(4);
    expect(activeCount()).toBe('2');
    expect(focusedDiff()).toBe('diff-1');
  });

  it.each([false, true])('shows and exports an empty result with limited coverage %s', async (limited) => {
    const documentResult = parsed('');
    if (limited) documentResult.warnings = ['Unsupported field'];
    mocks.parseDocx.mockResolvedValue(documentResult);
    mocks.compareDocuments.mockResolvedValue({ ...emptyComparison(), originalHtml: '', revisedHtml: '' });
    renderApp();
    await selectFile(0, new File(['docx'], 'empty-a.docx'));
    await selectFile(1, new File(['docx'], 'empty-b.docx'));
    await flush();
    expect(host.querySelector('.floating-navigator')).not.toBeNull();
    expect(host.querySelectorAll('.spinner-large')).toHaveLength(0);
    expect(host.querySelectorAll('.docx-render-content')).toHaveLength(2);
    expect(mocks.compareDocuments).toHaveBeenCalledTimes(1);

    const { click } = mockPdfDownload();
    await exportComparison();
    expect(click).toHaveBeenCalledOnce();
    expect(mocks.createComparisonPdf).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: expect.stringContaining(limited ? 'No differences in parsed content' : 'No differences')
      }),
      expect.any(AbortSignal)
    );
  });

  it('exports snapshots of both panes with their filter and ignored differences', async () => {
    const comparison = tableComparison();
    await mountComparedApp({
      ...comparison,
      revisedHtml: comparison.revisedHtml + '<p><ins data-diff-id="diff-2">Added clause</ins></p>',
      summary: { ...comparison.summary, total: 2, inserted: 1 }
    });
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', cancelable: true })));
    act(() => host.querySelector<HTMLButtonElement>('.kind-filter.inserted')!.click());
    const original = host.querySelector('.side-original .docx-render-content');
    const expectedSummary = Array.from(host.querySelectorAll('.summary-strip .summary-chip'), (chip) =>
      chip.textContent?.trim()
    ).join(' · ');
    // Export reads session data even if the toolbar presentation changes.
    host.querySelector('.summary-strip')!.textContent = 'Presentation changed';
    const { filenames } = mockPdfDownload();
    await exportComparison();
    const [input] = mocks.createComparisonPdf.mock.calls[0]!;
    expect(input.filter).toBe('inserted');
    expect(input.summary).toBe(expectedSummary);
    expect(input.panes[0].content).not.toBe(original);
    expect(input.panes[0].content.querySelector('table del.ignored-diff')?.textContent).toBe('old');
    expect(input.panes[1].content.querySelector('table ins')?.textContent).toBe('new');
    expect(filenames).toEqual([expect.stringMatching(/^baseline_vs_revised_comparison_\d{8}-\d{6}-\d{3}\.pdf$/)]);
  });

  it('uses the interface language in the exported file name', async () => {
    await mountComparedApp();
    act(() => setLocale('zh-CN'));
    const { filenames } = mockPdfDownload();
    await exportComparison();
    expect(filenames).toEqual([expect.stringMatching(/^baseline_vs_revised_比对结果_\d{8}-\d{6}-\d{3}\.pdf$/)]);
  });

  it.each([false, true])('finishes PDF generation with document replacement %s', async (replace) => {
    await mountComparedApp(singleSidedComparison('inserted'));
    const pdf = deferred<Blob>();
    mocks.createComparisonPdf.mockReturnValueOnce(pdf.promise);
    const { click } = mockPdfDownload();
    const button = host.querySelector<HTMLButtonElement>('.navigator-export')!;
    await exportComparison();
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.textContent).toBe('Export');
    expect(click).not.toHaveBeenCalled();
    if (replace) {
      mocks.parseDocx.mockResolvedValueOnce(parsed('<p>Replacement document</p>'));
      await selectFile(0, new File(['new'], 'replacement.docx'));
    }
    const [, signal] = mocks.createComparisonPdf.mock.calls[0]!;
    expect(signal.aborted).toBe(replace);
    await act(async () => pdf.resolve(new Blob(['%PDF-'], { type: 'application/pdf' })));
    expect(click).toHaveBeenCalledTimes(replace ? 0 : 1);
    if (!replace) expect(button.getAttribute('aria-busy')).toBe('false');
  });

  it('shows an export error and makes the button available again', async () => {
    await mountComparedApp();
    mocks.createComparisonPdf.mockRejectedValueOnce(new Error('Cannot render PDF'));
    await exportComparison();
    expect(host.querySelector('.compare-toast')?.textContent).toContain('Could not create the comparison PDF.');
    expect(host.querySelector<HTMLButtonElement>('.navigator-export')?.disabled).toBe(false);
  });

  async function exportComparison(): Promise<void> {
    act(() => host.querySelector<HTMLButtonElement>('.navigator-export')!.click());
    await act(async () => vi.dynamicImportSettled());
  }

  function mockPdfDownload() {
    const filenames: string[] = [];
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:comparison');
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      filenames.push(this.download);
    });
    return { click, filenames };
  }

  it('moves diff actions when the same difference is selected on the other pane', async () => {
    await mountComparedApp();
    const original = host.querySelector<HTMLElement>('.side-original [data-diff-id="diff-1"]')!;
    const revised = host.querySelector<HTMLElement>('.side-revision [data-diff-id="diff-1"]')!;

    await act(async () => original.click());
    await flush();
    expect(original.classList).toContain('focus-diff');

    await act(async () => revised.click());
    await flush();
    expect(revised.classList).toContain('focus-diff');
  });

  it('supports a deletion that exists only in the original pane', async () => {
    await mountComparedApp(singleSidedComparison('deleted'));
    const original = host.querySelector<HTMLElement>('.side-original [data-diff-id="diff-1"]')!;
    expect(host.querySelector('.side-revision [data-diff-id="diff-1"]')).toBeNull();
    await act(async () => original.click());
    expect(original.classList).toContain('focus-diff');
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', cancelable: true })));
    expect(original.classList).toContain('ignored-diff');
  });

  it('supports an insertion that exists only in the revised pane', async () => {
    await mountComparedApp(singleSidedComparison('inserted'));
    const revised = host.querySelector<HTMLElement>('.side-revision [data-diff-id="diff-1"]')!;
    expect(host.querySelector('.side-original [data-diff-id="diff-1"]')).toBeNull();
    await act(async () => revised.click());
    expect(revised.classList).toContain('focus-diff');
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', cancelable: true })));
    expect(revised.classList).toContain('ignored-diff');
  });

  it('ignores differences in sequence and restores all of them', async () => {
    await mountComparedApp();
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', cancelable: true })));
    expect(host.querySelectorAll('.ignored-diff')).toHaveLength(2);
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', cancelable: true })));
    expect(host.querySelectorAll('.ignored-diff')).toHaveLength(4);
    expect(host.querySelectorAll('.focus-diff')).toHaveLength(0);
    expect(host.textContent).toContain('All differences are ignored');
    const restoreAll = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
      button.textContent?.includes('Restore all')
    );
    await act(async () => restoreAll?.click());
    expect(host.querySelectorAll('.ignored-diff')).toHaveLength(0);
    expect(host.querySelector('[data-diff-id="diff-1"]')?.classList).toContain('focus-diff');
  });

  it('shows a retry action after comparison fails and retries successfully', async () => {
    mocks.parseDocx.mockResolvedValue(parsed('<p>content</p>'));
    mocks.compareDocuments
      .mockRejectedValueOnce(new Error('compare exploded'))
      .mockResolvedValueOnce(emptyComparison());
    renderApp();
    await selectFile(0, new File(['a'], 'baseline.docx'));
    await selectFile(1, new File(['b'], 'revised.docx'));
    await flush();
    expect(host.querySelector('.app-error-banner')?.textContent).toContain('compare exploded');
    await act(async () => host.querySelector<HTMLButtonElement>('.app-error-banner button')?.click());
    await flush();
    expect(mocks.compareDocuments).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.app-error-banner')).toBeNull();
  });

  it('navigates with review shortcuts but ignores shortcuts from form controls', async () => {
    await mountComparedApp();
    const scrollTo = vi.mocked(HTMLElement.prototype.scrollTo);
    scrollTo.mockClear();
    await act(async () =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, cancelable: true }))
    );
    expect(host.querySelector('[data-diff-id="diff-2"]')?.classList).toContain('focus-diff');
    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(
      scrollTo.mock.calls.every(
        ([options]) => typeof options === 'object' && (options as ScrollToOptions).behavior === 'smooth'
      )
    ).toBe(true);
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    await act(async () =>
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true, cancelable: true })
      )
    );
    expect(host.querySelector('[data-diff-id="diff-2"]')?.classList).toContain('focus-diff');
  });

  it('focuses keyboard navigation before the first animation frame after comparison', async () => {
    // Linux WebKit can deliver keyboard input before the next animation frame.
    // Navigation must already have indexed, focusable differences at that point.
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1)
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>baseline</p>')).mockResolvedValueOnce(parsed('<p>revised</p>'));
    mocks.compareDocuments.mockResolvedValueOnce(comparisonWithDiffs());
    renderApp();
    await selectFile(0, new File(['a'], 'baseline.docx'));
    await selectFile(1, new File(['b'], 'revised.docx'));
    await act(async () => vi.dynamicImportSettled());
    expect(host.querySelector('.floating-navigator')).not.toBeNull();

    await act(async () =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, cancelable: true }))
    );

    expect(document.activeElement?.getAttribute('data-diff-id')).toBe('diff-2');
    expect(document.activeElement?.classList).toContain('focus-diff');
    expect(document.activeElement?.getAttribute('aria-label')).toContain('2');
  });

  it('adds and removes the table structure marker used by the hint icon', async () => {
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>baseline</p>')).mockResolvedValueOnce(parsed('<p>revised</p>'));
    mocks.compareDocuments.mockResolvedValueOnce(tableComparison());
    mocks.resolveTableStructureHint.mockImplementation((_original, _revised, originalElements, revisedElements) => ({
      hint: { tableNumber: 1, kind: 'cell-count-mismatch' },
      contextRows: [...originalElements, ...revisedElements]
        .map((element: HTMLElement) => element.closest('tr'))
        .filter(Boolean),
      candidateRows: []
    }));
    renderApp();
    await selectFile(0, new File(['a'], 'baseline.docx'));
    await selectFile(1, new File(['b'], 'revised.docx'));
    await waitForResultIndex();

    await act(async () => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    const scrollTo = vi.mocked(HTMLElement.prototype.scrollTo);
    scrollTo.mockClear();

    const syncScrollToggle = Array.from(host.querySelectorAll<HTMLButtonElement>('.settings-toggle')).find((button) =>
      button.textContent?.includes('Sync scroll')
    )!;
    await act(async () => syncScrollToggle.click());
    expect(scrollTo).not.toHaveBeenCalled();

    const tableHints = Array.from(host.querySelectorAll<HTMLButtonElement>('.settings-toggle')).find((button) =>
      button.textContent?.includes('Table hints')
    )!;
    await act(async () => tableHints.click());
    expect(host.querySelectorAll('.table-structure-diff[data-table-hint="true"]')).toHaveLength(2);
    expect(scrollTo).not.toHaveBeenCalled();

    await act(async () => tableHints.click());
    expect(host.querySelector('.table-structure-diff, [data-table-hint]')).toBeNull();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('prevents unloading only after a document session starts', async () => {
    mocks.parseDocx.mockResolvedValue(parsed('<p>baseline</p>'));
    renderApp();
    const emptyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(emptyEvent);
    expect(emptyEvent.defaultPrevented).toBe(false);
    await selectFile(0, new File(['a'], 'baseline.docx'));
    const activeEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(activeEvent);
    expect(activeEvent.defaultPrevented).toBe(true);
  });

  it('swaps document states and compares them in the new order', async () => {
    await mountComparedApp();
    mocks.compareDocuments.mockResolvedValueOnce(comparisonWithDiffs());
    await act(async () => host.querySelector<HTMLButtonElement>('.swap-documents-trigger')?.click());
    await flush();
    expect(host.querySelector('.side-original')?.textContent).toContain('revised.docx');
    expect(host.querySelector('.side-revision')?.textContent).toContain('baseline.docx');
    expect(mocks.compareDocuments).toHaveBeenLastCalledWith('<p>revised</p>', '<p>baseline</p>', expect.any(Object));
  });

  // The pair is what gets compared, so replacing either half has to start a new
  // comparison on its own. It used to wait for the other half to be replaced
  // too, leaving both panes parsed and ready with nothing on screen.
  it('compares again when only one document is replaced', async () => {
    await mountComparedApp();
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>second baseline</p>'));
    mocks.compareDocuments.mockResolvedValueOnce(comparisonWithDiffs());

    await selectFile(0, new File(['a2'], 'baseline-2.docx'));
    await flush();

    expect(mocks.compareDocuments).toHaveBeenCalledTimes(2);
    expect(mocks.compareDocuments).toHaveBeenLastCalledWith(
      '<p>second baseline</p>',
      '<p>revised</p>',
      expect.any(Object)
    );
    expect(host.querySelector('.side-original')?.textContent).toContain('baseline-2.docx');
    expect(host.querySelector('.floating-navigator')).toBeTruthy();
  });

  // The revised half is the same story: replacing it alone has to kick off a
  // fresh comparison rather than waiting for the original to be reselected.
  it('compares again when only the revised document is replaced', async () => {
    await mountComparedApp();
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>second revised</p>'));
    mocks.compareDocuments.mockResolvedValueOnce(comparisonWithDiffs());

    await selectFile(1, new File(['b2'], 'revised-2.docx'));
    await flush();

    expect(mocks.compareDocuments).toHaveBeenCalledTimes(2);
    expect(mocks.compareDocuments).toHaveBeenLastCalledWith(
      '<p>baseline</p>',
      '<p>second revised</p>',
      expect.any(Object)
    );
    expect(host.querySelector('.side-revision')?.textContent).toContain('revised-2.docx');
    expect(host.querySelector('.floating-navigator')).toBeTruthy();
  });

  // Sync scroll follows whichever pane the reader is actually using, which is
  // why the pane has to be activated first. Without that, both panes would
  // answer each other's scroll events and fight over the position.
  it('scrolls the other pane from the one the reader is driving', async () => {
    stubElementRects();
    await mountComparedApp();
    const [paneA, paneB] = Array.from(host.querySelectorAll<HTMLElement>('.render-viewport'));
    const positionA = stubScroll(paneA!);
    const positionB = stubScroll(paneB!);

    // A scroll from a pane nobody touched is the echo of the sync itself.
    positionB.top = 240;
    await act(async () => paneB!.dispatchEvent(new Event('scroll')));
    expect(positionA.top).toBe(0);

    await act(async () => paneA!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })));
    positionA.top = 300;
    await act(async () => paneA!.dispatchEvent(new Event('scroll')));

    expect(positionB.top).toBe(300);
  });

  it('opens a difference from the keyboard and ignores clicks that miss one', async () => {
    await mountComparedApp();
    const [paneA] = Array.from(host.querySelectorAll<HTMLElement>('.render-viewport'));
    const second = host.querySelector<HTMLElement>('.side-original [data-diff-id="diff-2"]')!;

    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    await act(async () => second.dispatchEvent(event));
    await flush();

    expect(event.defaultPrevented).toBe(true);
    expect(second.classList).toContain('focus-diff');

    // The pane's own background carries no difference id, so a click there
    // leaves the reader where they were rather than jumping to difference 1.
    await act(async () => paneA!.click());
    await flush();

    expect(second.classList).toContain('focus-diff');
  });

  it('keeps documents when reset is canceled and clears them when confirmed', async () => {
    await mountComparedApp();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }))
    );
    const brand = host.querySelector<HTMLButtonElement>('.brand-zone');
    await act(async () => brand?.click());
    expect(document.body.querySelector('[role="alertdialog"]')).not.toBeNull();
    await act(async () => document.body.querySelector<HTMLButtonElement>('.confirm-dialog-cancel')?.click());
    expect(document.body.querySelector('[role="alertdialog"]')).toBeNull();
    expect(host.textContent).toContain('baseline.docx');

    await act(async () => host.querySelector<HTMLButtonElement>('.clear-documents-trigger')?.click());
    expect(document.body.querySelector('[role="alertdialog"]')).not.toBeNull();
    await act(async () => document.body.querySelector<HTMLButtonElement>('.confirm-dialog-confirm')?.click());
    expect(host.textContent).not.toContain('baseline.docx');
    expect(host.querySelector('.floating-navigator')).toBeNull();
  });

  it('clears review state immediately when a result document is replaced', async () => {
    await mountComparedApp();
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', cancelable: true })));
    expect(host.querySelector('.ignored-diff')).toBeTruthy();

    const replacement = deferred<ParsedDocx>();
    mocks.parseDocx.mockReturnValueOnce(replacement.promise);
    dispatchFile(0, new File(['replacement'], 'replacement.docx'));

    expect(host.querySelector('.floating-navigator')).toBeNull();
    expect(host.querySelector('.diff-map, .focus-diff, .ignored-diff')).toBeNull();

    await act(async () => {
      replacement.resolve(parsed('<p>replacement</p>'));
      await Promise.resolve();
    });
  });

  it('cancels an in-flight comparison when starting a new session', async () => {
    const pending = deferred<ReturnType<typeof comparisonWithDiffs>>();
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>baseline</p>')).mockResolvedValueOnce(parsed('<p>revised</p>'));
    mocks.compareDocuments.mockReturnValueOnce(pending.promise);
    renderApp();
    await selectFile(0, new File(['a'], 'baseline.docx'));
    await selectFile(1, new File(['b'], 'revised.docx'));
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }))
    );

    await act(async () => host.querySelector<HTMLButtonElement>('.brand-zone')?.click());
    await act(async () => document.body.querySelector<HTMLButtonElement>('.confirm-dialog-confirm')?.click());
    expect(host.querySelector('.compare-toast-dot')?.classList).toContain('done');
    expect(host.textContent).not.toContain('baseline.docx');

    await act(async () => {
      pending.resolve(comparisonWithDiffs());
      await Promise.resolve();
    });
    expect(host.querySelector('.floating-navigator')).toBeNull();
    expect(host.textContent).not.toContain('baseline.docx');
  });

  it('cancels a comparison, ignores its late result and retries with the loaded files', async () => {
    const pending = deferred<ReturnType<typeof comparisonWithDiffs>>();
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>baseline</p>')).mockResolvedValueOnce(parsed('<p>revised</p>'));
    mocks.compareDocuments.mockReturnValueOnce(pending.promise);
    renderApp();
    await selectFile(0, new File(['a'], 'baseline.docx'));
    await selectFile(1, new File(['b'], 'revised.docx'));
    const options = mocks.compareDocuments.mock.calls[0]![2];
    await act(async () => {
      options.onProgress('text');
    });
    expect(host.querySelector('.compare-toast')?.textContent).toContain('Comparing text');
    expect(host.querySelector('.docx-render-content')).toBeNull();
    await act(async () => {
      host.querySelector<HTMLButtonElement>('.compare-toast button')?.click();
    });
    expect(options.signal.aborted).toBe(true);
    expect(host.querySelector('.app-task-banner')?.textContent).toContain('Comparison canceled');
    expect(host.querySelectorAll('.docx-render-content')).toHaveLength(2);
    expect(host.querySelector('.pane-preview-notice')).toBeNull();
    await act(async () => {
      pending.resolve(comparisonWithDiffs());
      await Promise.resolve();
    });
    expect(host.querySelector('.floating-navigator')).toBeNull();
    mocks.compareDocuments.mockResolvedValueOnce(comparisonWithDiffs());
    await act(async () => {
      host.querySelector<HTMLButtonElement>('.app-task-banner button')?.click();
    });
    await flush();
    expect(mocks.compareDocuments).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.floating-navigator')).not.toBeNull();
    expect(host.querySelector('.app-task-banner')).toBeNull();
  });

  it('cancels a pending import from the task control and keeps the ready document', async () => {
    const pending = deferred<ParsedDocx>();
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>keep</p>')).mockReturnValueOnce(pending.promise);
    renderApp();
    await selectFile(0, new File(['a'], 'keep.docx'));
    dispatchFile(1, new File(['b'], 'cancel.docx'));
    const options = mocks.parseDocx.mock.calls[1]![1];
    await act(async () => {
      options.onProgress('images');
    });
    expect(host.textContent).toContain('Processing images');
    await act(async () => {
      host.querySelector<HTMLButtonElement>('.compare-toast button')?.click();
    });
    expect(options.signal.aborted).toBe(true);
    expect(host.textContent).toContain('keep.docx');
    expect(host.textContent).not.toContain('cancel.docx');
    await act(async () => {
      pending.resolve(parsed('<p>late</p>'));
      await Promise.resolve();
    });
    expect(mocks.compareDocuments).not.toHaveBeenCalled();
    expect(host.textContent).not.toContain('late');
  });

  it('debounces rapid comparison-setting changes', async () => {
    await mountComparedApp();
    vi.useFakeTimers();
    await act(async () => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    const options = host.querySelectorAll<HTMLButtonElement>('.granularity-segmented__option');
    await act(async () => {
      options[0]?.click();
      options[1]?.click();
    });
    await act(async () => vi.advanceTimersByTimeAsync(179));
    expect(mocks.compareDocuments).toHaveBeenCalledTimes(1);
    mocks.compareDocuments.mockResolvedValueOnce(comparisonWithDiffs());
    await act(async () => vi.advanceTimersByTimeAsync(1));
    await act(async () => Promise.resolve());
    expect(mocks.compareDocuments).toHaveBeenCalledTimes(2);
    expect(mocks.compareDocuments).toHaveBeenLastCalledWith(
      '<p>baseline</p>',
      '<p>revised</p>',
      expect.objectContaining({ granularity: 'word' })
    );
  });

  it.each(['cancelled', 'failed', 'identical'] as const)(
    'keeps the review coherent after a %s refresh',
    async (outcome) => {
      await mountComparedApp();
      await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', cancelable: true })));
      expect(host.querySelectorAll('.ignored-diff')).toHaveLength(2);
      vi.useFakeTimers();
      const pending = deferred<ReturnType<typeof comparisonWithDiffs>>();
      if (outcome === 'cancelled') mocks.compareDocuments.mockReturnValueOnce(pending.promise);
      else if (outcome === 'failed') mocks.compareDocuments.mockRejectedValueOnce(new Error('Refresh failed'));
      else mocks.compareDocuments.mockResolvedValueOnce(comparisonWithDiffs());
      act(() => host.querySelector<HTMLButtonElement>('.settings-trigger')!.click());
      act(() => host.querySelectorAll<HTMLButtonElement>('.granularity-segmented__option')[0]!.click());
      await act(async () => vi.advanceTimersByTimeAsync(180));
      await act(async () => Promise.resolve());
      if (outcome === 'cancelled') {
        act(() => host.querySelector<HTMLButtonElement>('.compare-toast button')!.click());
        await act(async () => pending.resolve(comparisonWithDiffs()));
      }

      if (outcome === 'identical') {
        expect(host.querySelector('.ignored-diff')).toBeNull();
        expect(host.querySelector('.summary-chip.ignored')).toBeNull();
        expect(host.querySelector('[data-diff-id="diff-1"]')?.classList).toContain('focus-diff');
      } else {
        expect(host.querySelectorAll('.ignored-diff')).toHaveLength(2);
        expect(host.querySelector('.summary-chip.ignored')?.textContent).toContain('1');
        expect(host.querySelector('[data-diff-id="diff-2"]')?.classList).toContain('focus-diff');
      }
    }
  );

  it('navigates differences from the floating navigator buttons', async () => {
    await mountComparedApp();
    await act(async () => host.querySelector<HTMLButtonElement>('.btn-action-nav--next')?.click());
    expect(host.querySelector('[data-diff-id="diff-2"]')?.classList).toContain('focus-diff');
    await act(async () => host.querySelector<HTMLButtonElement>('.btn-action-nav--previous')?.click());
    expect(host.querySelector('[data-diff-id="diff-1"]')?.classList).toContain('focus-diff');
  });

  it('switches the mobile pane and refocuses the current difference', async () => {
    await mountComparedApp();
    const options = host.querySelectorAll<HTMLButtonElement>('.mobile-pane-switch__option');
    expect(options).toHaveLength(2);
    await act(async () => options[1]?.click());
    await rafFlush();
    expect(host.querySelector('.side-revision')?.classList).toContain('mobile-pane-active');
    expect(host.querySelector('.side-original')?.classList).toContain('mobile-pane-inactive');
    await act(async () => options[0]?.click());
    await rafFlush();
    expect(host.querySelector('.side-original')?.classList).toContain('mobile-pane-active');
    expect(host.querySelector('[data-diff-id="diff-1"]')?.classList).toContain('focus-diff');
  });

  it('drives ignore, restore, and similar review from the floating popover', async () => {
    stubElementRects();
    await mountComparedApp(similarComparison());
    await rafFlush();
    expect(document.body.querySelector('.diff-action-popover')).toBeTruthy();

    await act(async () =>
      document.body.querySelector<HTMLButtonElement>('.diff-action-popover__button--similar')?.click()
    );
    expect(document.body.querySelector('.similar-diff-footer')).toBeTruthy();
    await act(async () => document.body.querySelector<HTMLButtonElement>('.similar-diff-locate')?.click());
    await rafFlush();
    expect(document.body.querySelector('.similar-diff-footer')).toBeNull();
    expect(host.querySelector('[data-diff-id="diff-2"]')?.classList).toContain('focus-diff');
    expect(document.body.querySelector('.diff-action-popover__label')?.textContent).toContain('#2');

    await act(async () =>
      document.body.querySelector<HTMLButtonElement>('.diff-action-popover__button--main')?.click()
    );
    expect(host.querySelectorAll('.side-original .ignored-diff')).toHaveLength(1);

    await act(async () => host.querySelector<HTMLButtonElement>('.summary-chip.ignored')?.click());
    await act(async () => document.body.querySelector<HTMLButtonElement>('.ignored-diff-row-actions button')?.click());
    await rafFlush();
    const restore = document.body.querySelector<HTMLButtonElement>('.diff-action-popover__button--main');
    expect(restore?.textContent).toContain('Restore');
    await act(async () => restore?.click());
    expect(host.querySelector('.ignored-diff')).toBeNull();
  });

  it('refocuses the first difference when disabling diff ignore clears an all-ignored review', async () => {
    await mountComparedApp();
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', cancelable: true })));
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', cancelable: true })));
    expect(host.querySelectorAll('.ignored-diff')).toHaveLength(4);

    await act(async () => host.querySelector<HTMLButtonElement>('.settings-trigger')?.click());
    const ignoreToggle = Array.from(host.querySelectorAll<HTMLButtonElement>('.settings-toggle')).find((button) =>
      button.textContent?.includes('Difference ignore')
    )!;
    await act(async () => ignoreToggle.click());
    await flush();

    expect(host.querySelectorAll('.ignored-diff')).toHaveLength(0);
    expect(host.querySelector('[data-diff-id="diff-1"]')?.classList).toContain('focus-diff');
  });

  it('loads the bundled sample documents from the local-processing strip', async () => {
    mocks.loadSampleDocuments.mockResolvedValue({
      A: new File(['a'], 'sample-baseline.docx'),
      B: new File(['b'], 'sample-revised.docx')
    });
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>baseline</p>')).mockResolvedValueOnce(parsed('<p>revised</p>'));
    mocks.compareDocuments.mockResolvedValueOnce(comparisonWithDiffs());
    renderApp();

    await act(async () => host.querySelector<HTMLButtonElement>('.local-processing-strip button')?.click());
    await flush();

    expect(mocks.loadSampleDocuments).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('sample-baseline.docx');
    expect(host.textContent).toContain('sample-revised.docx');
    expect(host.querySelector('.local-processing-strip')).toBeNull();
  });

  function renderApp(): void {
    act(() =>
      root.render(
        <StrictMode>
          <App />
        </StrictMode>
      )
    );
  }

  async function mountComparedApp(comparison = comparisonWithDiffs()): Promise<void> {
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>baseline</p>')).mockResolvedValueOnce(parsed('<p>revised</p>'));
    mocks.compareDocuments.mockResolvedValueOnce(comparison);
    renderApp();
    await selectFile(0, new File(['a'], 'baseline.docx'));
    await selectFile(1, new File(['b'], 'revised.docx'));
    await flush();
    await waitForResultIndex();
  }

  async function selectFile(index: number, file: File): Promise<void> {
    const pane = host.querySelectorAll<HTMLElement>('.view-dock-panel')[index];
    const input = pane?.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error(`Missing file input for pane ${index}`);
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });
    await flush();
  }

  async function dropFiles(index: number, ...files: File[]): Promise<void> {
    const viewport = host.querySelectorAll('.render-viewport')[index]!;
    const event = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { files } });
    act(() => {
      viewport.dispatchEvent(event);
    });
    await flush();
  }

  function dispatchFile(index: number, file: File): void {
    const pane = host.querySelectorAll<HTMLElement>('.view-dock-panel')[index];
    const input = pane?.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error(`Missing file input for pane ${index}`);
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    act(() => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
});

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/**
 * Waits out requestAnimationFrame-driven updates (~16ms timers in jsdom). Two
 * rounds, because a focus change can rebuild the difference index, whose
 * effects schedule one more frame before the popover position settles.
 */
async function rafFlush(): Promise<void> {
  await act(async () => new Promise((resolve) => setTimeout(resolve, 40)));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 40)));
}

/**
 * The diff-action popover only anchors to a difference the viewport shows, and
 * jsdom reports every rectangle as zero. Give panes a tall rectangle and other
 * elements a small one inside it, so differences count as visible.
 */
function stubElementRects(): void {
  const paneRect = { top: 0, bottom: 600, left: 0, right: 800, width: 800, height: 600, x: 0, y: 0 };
  const elementRect = { top: 200, bottom: 220, left: 100, right: 300, width: 200, height: 20, x: 100, y: 200 };
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const rect = this.classList.contains('render-viewport') ? paneRect : elementRect;
    return { ...rect, toJSON: () => ({}) };
  });
}

/**
 * A scrollable pane, since jsdom has no layout: `scrollTop` is a no-op there and
 * both extents read as zero, so nothing about a sync could be observed.
 */
function stubScroll(element: HTMLElement, scrollHeight = 2000, clientHeight = 600): { top: number } {
  const position = { top: 0 };
  Object.defineProperty(element, 'scrollTop', {
    configurable: true,
    get: () => position.top,
    set: (value: number) => {
      position.top = value;
    }
  });
  Object.defineProperty(element, 'scrollHeight', { configurable: true, value: scrollHeight });
  Object.defineProperty(element, 'clientHeight', { configurable: true, value: clientHeight });
  return position;
}

async function waitForResultIndex(): Promise<void> {
  for (let attempt = 0; attempt < 10; attempt++) {
    if (document.querySelector('.diff-map__marker')) return;
    await act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
  }
  throw new Error('Difference index did not become ready');
}

function parsed(html: string): ParsedDocx {
  return {
    html,
    textLength: html.length,
    imageCount: 0,
    droppedImageCount: 0,
    graphics: createEmptyGraphicsReport(),
    revisions: { insertions: 0, deletions: 0 },
    imageUrls: [],
    imageDescriptors: new Map(),
    warnings: [],
    layoutNoise: { hints: { exact: [], fragments: [] }, nativeItems: [] }
  };
}

function emptyComparison() {
  return { originalHtml: '<p>baseline</p>', revisedHtml: '<p>revised</p>', summary: { ...EMPTY_TEST_SUMMARY } };
}

function comparisonWithDiffs() {
  return {
    originalHtml: '<p><del data-diff-id="diff-1">old one</del> <del data-diff-id="diff-2">old two</del></p>',
    revisedHtml: '<p><ins data-diff-id="diff-1">new one</ins> <ins data-diff-id="diff-2">new two</ins></p>',
    summary: { ...EMPTY_TEST_SUMMARY, total: 2, modified: 2, similarity: 0.5 }
  };
}

function similarComparison() {
  return {
    originalHtml:
      '<p><del data-diff-id="diff-1">old standard clause alpha</del> ' +
      '<del data-diff-id="diff-2">old standard clause beta</del></p>',
    revisedHtml:
      '<p><ins data-diff-id="diff-1">new standard clause alpha</ins> ' +
      '<ins data-diff-id="diff-2">new standard clause beta</ins></p>',
    summary: { ...EMPTY_TEST_SUMMARY, total: 2, modified: 2, similarity: 0.5 }
  };
}

function singleSidedComparison(kind: 'inserted' | 'deleted') {
  const inserted = kind === 'inserted';
  return {
    originalHtml: inserted ? '<p>baseline</p>' : '<p><del data-diff-id="diff-1">removed text</del></p>',
    revisedHtml: inserted ? '<p><ins data-diff-id="diff-1">added text</ins></p>' : '<p>revised</p>',
    summary: { ...EMPTY_TEST_SUMMARY, total: 1, inserted: inserted ? 1 : 0, deleted: inserted ? 0 : 1, similarity: 0.5 }
  };
}

function tableComparison() {
  return {
    originalHtml: '<table><tbody><tr><td><del data-diff-id="diff-1">old</del></td></tr></tbody></table>',
    revisedHtml: '<table><tbody><tr><td><ins data-diff-id="diff-1">new</ins></td></tr></tbody></table>',
    summary: { ...EMPTY_TEST_SUMMARY, total: 1, modified: 1, similarity: 0.5 }
  };
}

const EMPTY_TEST_SUMMARY = {
  total: 0,
  inserted: 0,
  deleted: 0,
  modified: 0,
  similarity: 1,
  images: createEmptyImageComparisonSummary(),
  layoutNoiseFiltered: 0,
  layoutNoiseItems: []
};

function fileWithSize(name: string, size: number): File {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}
