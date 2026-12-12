import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComparisonPdfInput } from '@/services/comparisonPdf';
import { awaitWithAbort } from '@/utils/awaitWithAbort';

function downloadPdf(pdf: Blob, original: string): void {
  const stem = Array.from(
    original
      .replace(/\.docx$/i, '')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .trim()
  )
    .slice(0, 60)
    .join('');
  const url = URL.createObjectURL(pdf);
  const link = document.createElement('a');
  link.href = url;
  link.download = stem ? `${stem}-comparison.pdf` : 'comparison.pdf';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Downloads may read the object URL after the click handler returns.
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export function useComparisonExport() {
  const requestRef = useRef<AbortController | null>(null);
  const [preparing, setPreparing] = useState(false);
  const cancelExport = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    setPreparing(false);
  }, []);
  useEffect(() => () => requestRef.current?.abort(), []);

  const exportPdf = useCallback((input: ComparisonPdfInput, onError: () => void) => {
    if (requestRef.current) return;
    const snapshotPane = (pane: ComparisonPdfInput['panes'][number]) => ({
      ...pane,
      content: (pane.content?.cloneNode(true) as HTMLElement | undefined) ?? null
    });
    const snapshot: ComparisonPdfInput = {
      ...input,
      panes: [snapshotPane(input.panes[0]), snapshotPane(input.panes[1])]
    };
    const request = new AbortController();
    requestRef.current = request;
    setPreparing(true);

    void (async () => {
      try {
        const { createComparisonPdf } = await awaitWithAbort(import('@/services/comparisonPdf'), request.signal);
        request.signal.throwIfAborted();
        const pdf = await awaitWithAbort(createComparisonPdf(snapshot, request.signal), request.signal);
        request.signal.throwIfAborted();
        downloadPdf(pdf, snapshot.panes[0].name);
      } catch {
        if (!request.signal.aborted) onError();
      } finally {
        if (requestRef.current === request) {
          requestRef.current = null;
          setPreparing(false);
        }
      }
    })();
  }, []);

  return { exportPdf, cancelExport, preparing };
}
