import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComparisonPdfInput } from '@/services/comparisonPdf';
import { useI18n } from '@/i18n';
import { awaitWithAbort } from '@/utils/awaitWithAbort';
import { createComparisonPdfFileName } from '@/utils/comparisonPdfFileName';

function downloadPdf(pdf: Blob, fileName: string): void {
  const url = URL.createObjectURL(pdf);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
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
  const { messages } = useI18n();
  const fileNameLabel = messages.diffNavigator.exportPdfFileName;
  const requestRef = useRef<AbortController | null>(null);
  const [preparing, setPreparing] = useState(false);
  const cancelExport = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    setPreparing(false);
  }, []);
  useEffect(() => () => requestRef.current?.abort(), []);

  const exportPdf = useCallback(
    (input: ComparisonPdfInput, onError: () => void) => {
      if (requestRef.current) return;
      const fileName = createComparisonPdfFileName(input.panes[0].name, input.panes[1].name, fileNameLabel);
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
          downloadPdf(pdf, fileName);
        } catch {
          if (!request.signal.aborted) onError();
        } finally {
          if (requestRef.current === request) {
            requestRef.current = null;
            setPreparing(false);
          }
        }
      })();
    },
    [fileNameLabel]
  );

  return { exportPdf, cancelExport, preparing };
}
