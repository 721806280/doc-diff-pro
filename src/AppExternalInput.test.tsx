import { createEmptyGraphicsReport } from '@/services/docxGraphics';
import { createEmptyImageComparisonSummary } from '@/utils/textDiffCore';
import { act, StrictMode } from 'react';
import { waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import type { ParsedDocx } from '@/services/docxParser';

const mocks = vi.hoisted(() => ({
  parseDocx: vi.fn(),
  compareDocuments: vi.fn()
}));

vi.mock('@/services/docxParser', () => ({ parseDocx: mocks.parseDocx }));
vi.mock('@/services/diffEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/diffEngine')>()),
  compareDocuments: mocks.compareDocuments
}));

describe('React app external document input', () => {
  let root: Root | null = null;
  let host: HTMLDivElement | null = null;

  beforeEach(() => {
    window.__DOC_DIFF_CONFIG__ = { documentInput: 'external', showHeader: false, showSampleDocuments: false };
    mocks.parseDocx.mockReset();
    mocks.compareDocuments.mockReset().mockResolvedValue({
      originalHtml: '<p>baseline</p>',
      revisedHtml: '<p>revised</p>',
      summary: {
        total: 0,
        inserted: 0,
        deleted: 0,
        modified: 0,
        similarity: 1,
        images: createEmptyImageComparisonSummary(),
        layoutNoiseFiltered: 0,
        layoutNoiseItems: []
      }
    });
    host = document.createElement('div');
    document.body.append(host);
  });

  afterEach(() => {
    if (root) act(() => root?.unmount());
    root = null;
    host?.remove();
    host = null;
    delete window.DocDiffPro;
    delete window.__DOC_DIFF_CONFIG__;
  });

  it('exposes only the external API and rejects malformed input', async () => {
    await renderApp();
    expect(host?.querySelector('input[type="file"]')).toBeNull();
    expect(host?.textContent).toContain('Waiting for the connected system');
    expect(window.DocDiffPro).toBeDefined();
    await expect(window.DocDiffPro?.loadDocuments({})).rejects.toThrow('Provide a baseline or revised');
    await expect(window.DocDiffPro?.loadDocuments({ baseline: {} as File })).rejects.toThrow('Baseline must');
  });

  it('loads both documents, compares them, and removes the API on unmount', async () => {
    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>baseline</p>')).mockResolvedValueOnce(parsed('<p>revised</p>'));
    await renderApp();
    const resultStates: ReturnType<NonNullable<typeof window.DocDiffPro>['getState']>[] = [];
    window.DocDiffPro!.on('result', () => resultStates.push(window.DocDiffPro!.getState()));
    await act(async () => {
      await window.DocDiffPro?.loadDocuments({
        baseline: externalFile('baseline.docx'),
        revised: externalFile('revised.docx')
      });
      await Promise.resolve();
    });
    expect(mocks.parseDocx).toHaveBeenCalledTimes(2);
    // The comparison engine is imported on demand, so the call lands a
    // module-load tick after the documents are ready.
    await waitFor(() =>
      expect(mocks.compareDocuments).toHaveBeenCalledWith('<p>baseline</p>', '<p>revised</p>', expect.any(Object))
    );
    await waitFor(() => expect(resultStates).toHaveLength(1));
    expect(resultStates[0]).toEqual({
      ready: true,
      comparing: false,
      hasDocuments: true,
      hasResult: true,
      error: ''
    });
    expect(host?.textContent).toContain('baseline.docx');
    act(() => root?.unmount());
    root = null;
    expect(window.DocDiffPro).toBeUndefined();
  });

  it.each(['invalid extension', 'corrupt DOCX'])('rejects %s and exposes the committed import error', async (kind) => {
    if (kind === 'corrupt DOCX') mocks.parseDocx.mockRejectedValueOnce(new Error('corrupt archive'));
    await renderApp();
    const api = window.DocDiffPro!;
    const errorEvents: unknown[] = [];
    const states: ReturnType<typeof api.getState>[] = [];
    api.on('error', (event) => {
      errorEvents.push(event);
      states.push(api.getState());
    });
    const file = externalFile(kind === 'corrupt DOCX' ? 'broken.docx' : 'invalid.pdf');
    await act(async () => {
      await expect(api.loadDocuments({ revised: file, meta: { bizId: 'contract-42' } })).rejects.toMatchObject({
        name: 'DocumentImportError',
        side: 'B'
      });
    });
    expect(errorEvents).toEqual([
      {
        message: expect.any(String),
        side: 'B',
        phase: 'import',
        meta: { bizId: 'contract-42' }
      }
    ]);
    expect(states[0]).toMatchObject({ ready: false, comparing: false, hasDocuments: true, hasResult: false });
    expect(states[0]?.error).toBe(api.getState().error);
    expect(api.getState().error).toBeTruthy();
    expect(mocks.compareDocuments).not.toHaveBeenCalled();

    mocks.parseDocx.mockResolvedValueOnce(parsed('<p>recovered</p>'));
    await act(async () => {
      await expect(api.loadDocuments({ revised: externalFile('valid.docx') })).resolves.toEqual({ sequence: 2 });
      expect(api.getState().error).toBe('');
    });
    expect(errorEvents).toHaveLength(1);
  });

  it('emits cleared once with the previous session meta only when replacing existing documents', async () => {
    mocks.parseDocx.mockResolvedValue(parsed('<p>content</p>'));
    await renderApp();
    const api = window.DocDiffPro!;
    const clearedEvents: Array<{ meta?: { bizId?: string } }> = [];
    api.on('cleared', (event) => clearedEvents.push(event));

    // Initial load into an empty session should not emit a spurious cleared event.
    await act(async () => {
      await api.loadDocuments({
        baseline: externalFile('first-a.docx'),
        revised: externalFile('first-b.docx'),
        meta: { bizId: 'session-1' }
      });
    });
    expect(clearedEvents).toEqual([]);

    // Replacing both sides emits cleared once carrying the outgoing session's meta.
    await act(async () => {
      await api.loadDocuments({
        baseline: externalFile('second-a.docx'),
        revised: externalFile('second-b.docx'),
        meta: { bizId: 'session-2' }
      });
    });
    expect(clearedEvents).toEqual([{ meta: { bizId: 'session-1' } }]);
  });

  async function renderApp(): Promise<void> {
    const { default: App } = await import('./App');
    root = createRoot(host!);
    act(() =>
      root?.render(
        <StrictMode>
          <App />
        </StrictMode>
      )
    );
  }
});

function externalFile(name: string): File {
  const file = new File(['docx'], name);
  if (typeof file.arrayBuffer !== 'function') {
    Object.defineProperty(file, 'arrayBuffer', { value: vi.fn().mockResolvedValue(new ArrayBuffer(4)) });
  }
  return file;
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
