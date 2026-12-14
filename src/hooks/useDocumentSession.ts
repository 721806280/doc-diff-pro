import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { I18nMessages } from '@/i18n/messages';
import { useLatestRef } from './useLatestRef';
import {
  createExternalDocumentApi,
  type DocDiffProState,
  type ExternalDocumentMeta,
  type ExternalDocumentSet
} from '@/services/externalDocumentApi';
import { loadSampleDocuments } from '@/services/sampleDocuments';
import { parseDocx } from '@/services/docxParser';
import type { DocumentPair, DocumentPaneState, PaneSide } from '@/types/document';
import {
  createEmptyDocument,
  DocumentImportError,
  resolveDocumentError,
  revokeDocumentImageUrls,
  validateDocumentFile,
  type DocumentErrorState
} from '@/services/documentFile';

type Documents = DocumentPair;
type ImportOutcome = { sequence: number } & (
  { status: 'ready' | 'cancelled' } | { status: 'error'; error: DocumentImportError }
);

type DocumentSessionOptions = {
  allowsExternalApi: boolean;
  i18n: I18nMessages;
  maxSizeMb: number;
  /** Live app-state reader for the external API; updated by App via a ref. */
  getStateRef: RefObject<() => DocDiffProState>;
  /** Receives the meta attached to each loadDocuments call, for event correlation. */
  onMeta: (meta: ExternalDocumentMeta | undefined) => void;
  onBeforeDocumentChange: () => void;
  onNotice: (message: string) => void;
};

export function useDocumentSession({
  allowsExternalApi,
  i18n,
  maxSizeMb,
  getStateRef,
  onMeta,
  onBeforeDocumentChange,
  onNotice
}: DocumentSessionOptions) {
  const [documents, setDocuments] = useState<Documents>({ A: createEmptyDocument(), B: createEmptyDocument() });
  const [loadingSample, setLoadingSample] = useState(false);
  const fileSequences = useRef<Record<PaneSide, number>>({ A: 0, B: 0 });
  const sampleSequence = useRef(0);
  const activeParses = useRef<Record<PaneSide, AbortController | null>>({ A: null, B: null });
  const sampleFetch = useRef<AbortController | null>(null);
  const documentErrors = useRef<Partial<Record<PaneSide, DocumentErrorState>>>({});
  // Mirrors the object URLs each pane's markup points at. Kept beside the
  // state rather than inside it because releasing a URL is a side effect, and
  // state updaters have to stay callable more than once.
  const liveImageUrls = useRef<Record<PaneSide, string[]>>({ A: [], B: [] });

  const adoptImageUrls = useCallback((side: PaneSide, urls: string[]) => {
    revokeDocumentImageUrls(liveImageUrls.current[side]);
    liveImageUrls.current[side] = urls;
  }, []);

  /**
   * Puts a document in one pane, and takes the comparison markup out of the
   * other.
   *
   * A result belongs to a pair, so a new file on either side invalidates the one
   * both panes were showing — and its absence is also how the comparison session
   * recognises a pair it has not compared yet. Without this, replacing one side
   * alone left that pane waiting on a comparison that never started, and the
   * reader had to replace the other side too before anything happened again.
   */
  const replaceDocument = useCallback((side: PaneSide, document: DocumentPaneState) => {
    setDocuments((current) => ({
      A: side === 'A' ? document : withoutComparisonMarkup(current.A),
      B: side === 'B' ? document : withoutComparisonMarkup(current.B)
    }));
  }, []);

  const hasDocuments = Boolean(documents.A.name || documents.B.name);
  const ready = documents.A.status === 'ready' && documents.B.status === 'ready';

  const cancelLoading = useCallback(() => {
    fileSequences.current.A++;
    fileSequences.current.B++;
    sampleSequence.current++;
    activeParses.current.A?.abort();
    activeParses.current.B?.abort();
    activeParses.current = { A: null, B: null };
    sampleFetch.current?.abort();
    sampleFetch.current = null;
    setLoadingSample(false);
    setDocuments((current) => ({
      A: current.A.status === 'parsing' ? createEmptyDocument() : current.A,
      B: current.B.status === 'parsing' ? createEmptyDocument() : current.B
    }));
  }, []);

  useEffect(() => {
    setDocuments((current) => {
      let changed = false;
      const next = { ...current };
      (['A', 'B'] as PaneSide[]).forEach((side) => {
        const errorState = documentErrors.current[side];
        if (!errorState || current[side].status !== 'error') return;
        const error = resolveDocumentError(i18n, maxSizeMb, errorState.kind, errorState.detail);
        if (current[side].error !== error) {
          next[side] = { ...current[side], error };
          changed = true;
        }
      });
      return changed ? next : current;
    });
  }, [i18n, maxSizeMb]);

  const hasActiveSession =
    documents.A.status === 'parsing' ||
    documents.A.status === 'ready' ||
    documents.B.status === 'parsing' ||
    documents.B.status === 'ready';

  useEffect(() => {
    if (!hasActiveSession) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Chromium and older Safari only raise the confirmation prompt when
      // `returnValue` is also set; `preventDefault()` alone is enough only in
      // recent browsers.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasActiveSession]);

  useEffect(
    () => () => {
      fileSequences.current.A++;
      fileSequences.current.B++;
      sampleSequence.current++;
      activeParses.current.A?.abort();
      activeParses.current.B?.abort();
      sampleFetch.current?.abort();
      revokeDocumentImageUrls(liveImageUrls.current.A);
      revokeDocumentImageUrls(liveImageUrls.current.B);
      liveImageUrls.current = { A: [], B: [] };
    },
    []
  );

  const importDocument = useCallback(
    async (side: PaneSide, file: File, options: { skipBeforeChange?: boolean } = {}): Promise<ImportOutcome> => {
      const fileSequence = ++fileSequences.current[side];
      activeParses.current[side]?.abort();
      activeParses.current[side] = null;
      // A manual import wins over a sample download that has not arrived yet.
      if (sampleFetch.current) {
        sampleFetch.current.abort();
        sampleFetch.current = null;
        sampleSequence.current++;
        setLoadingSample(false);
      }
      if (!options.skipBeforeChange) onBeforeDocumentChange();
      // Whatever this pane was showing is on its way out either way.
      adoptImageUrls(side, []);
      const validationError = validateDocumentFile(file, maxSizeMb);
      if (validationError) {
        documentErrors.current[side] = { kind: validationError };
        const message = resolveDocumentError(i18n, maxSizeMb, validationError);
        replaceDocument(side, {
          ...createEmptyDocument(),
          name: file.name,
          size: file.size,
          status: 'error',
          error: message
        });
        onNotice(message);
        return { status: 'error', error: new DocumentImportError(message, side), sequence: fileSequence };
      }

      delete documentErrors.current[side];
      const parse = new AbortController();
      activeParses.current[side] = parse;
      replaceDocument(side, {
        ...createEmptyDocument(),
        name: file.name,
        size: file.size,
        status: 'parsing',
        parsePhase: 'reading'
      });
      try {
        const parsed = await parseDocx(file, {
          embeddedImageAlt: i18n.documentPane.embeddedImageAlt,
          imagePreviewUnavailableLabel: i18n.documentPane.imagePreviewUnavailableLabel,
          signal: parse.signal,
          onProgress: (parsePhase) => {
            if (fileSequence !== fileSequences.current[side]) return;
            setDocuments((current) =>
              current[side].status !== 'parsing' || current[side].parsePhase === parsePhase
                ? current
                : {
                    ...current,
                    [side]: { ...current[side], parsePhase }
                  }
            );
          }
        });
        if (fileSequence !== fileSequences.current[side]) {
          // A newer file won the pane; nothing will ever render these.
          revokeDocumentImageUrls(parsed.imageUrls);
          return { status: 'cancelled', sequence: fileSequence };
        }
        adoptImageUrls(side, parsed.imageUrls);
        replaceDocument(side, {
          name: file.name,
          size: file.size,
          originalHtml: parsed.html,
          highlightedHtml: '',
          comparisonComplete: false,
          textLength: parsed.textLength,
          imageCount: parsed.imageCount,
          droppedImageCount: parsed.droppedImageCount,
          limitedImageCount: parsed.limitedImageCount,
          graphics: parsed.graphics,
          revisions: parsed.revisions,
          warnings: parsed.warnings,
          layoutNoise: parsed.layoutNoise,
          imageUrls: parsed.imageUrls,
          imageDescriptors: parsed.imageDescriptors,
          status: 'ready',
          error: ''
        });
        if (parsed.warnings.length)
          onNotice(i18n.app.notices.parseCompleteWithWarnings(file.name, parsed.warnings.length));
        return { status: 'ready', sequence: fileSequence };
      } catch (reason) {
        if (fileSequence !== fileSequences.current[side]) return { status: 'cancelled', sequence: fileSequence };
        const detail = reason instanceof Error ? reason.message : String(reason);
        const message = resolveDocumentError(i18n, maxSizeMb, 'parseFailed', detail);
        documentErrors.current[side] = { kind: 'parseFailed', detail };
        replaceDocument(side, {
          ...createEmptyDocument(),
          name: file.name,
          size: file.size,
          status: 'error',
          error: message
        });
        onNotice(i18n.app.notices.parseFailed);
        return { status: 'error', error: new DocumentImportError(message, side), sequence: fileSequence };
      } finally {
        if (fileSequence === fileSequences.current[side]) activeParses.current[side] = null;
      }
    },
    [adoptImageUrls, i18n, maxSizeMb, onBeforeDocumentChange, onNotice, replaceDocument]
  );

  // The installed API and its subscriptions belong to the mounted session.
  // Locale and callback updates must reach it without replacing the host.
  const latestImportDocument = useLatestRef(importDocument);
  const latestOnBeforeDocumentChange = useLatestRef(onBeforeDocumentChange);
  const latestOnMeta = useLatestRef(onMeta);
  const externalApiHost = useMemo(
    () =>
      createExternalDocumentApi(
        async (input: ExternalDocumentSet) => {
          if (!input?.baseline && !input?.revised) throw new TypeError('Provide a baseline or revised DOCX file.');
          if (input.baseline && !isFileLike(input.baseline))
            throw new TypeError('Baseline must be a browser File object.');
          if (input.revised && !isFileLike(input.revised))
            throw new TypeError('Revised must be a browser File object.');
          // Emit any previous session's `cleared` event once with its own meta
          // before binding the incoming request's meta and loading both sides.
          latestOnBeforeDocumentChange.current();
          latestOnMeta.current(input.meta);
          const load = async (side: PaneSide, file: File) => ({
            side,
            outcome: await latestImportDocument.current(side, file, { skipBeforeChange: true })
          });
          const loads: Promise<{ side: PaneSide; outcome: ImportOutcome }>[] = [];
          if (input.baseline) loads.push(load('A', input.baseline));
          if (input.revised) loads.push(load('B', input.revised));
          const outcomes = await Promise.all(loads);
          // This is the third-party API boundary: make the completed imports
          // observable before resolving or delivering an error to the host.
          flushSync(() => setDocuments((current) => current));
          // A side may finish before its partner, then be replaced while this
          // request is still waiting. Its earlier outcome is no longer current.
          if (
            outcomes.some(
              ({ side, outcome }) => outcome.status === 'cancelled' || outcome.sequence !== fileSequences.current[side]
            )
          ) {
            throw new DOMException('Document import canceled or superseded.', 'AbortError');
          }
          const failed = outcomes.find(({ outcome }) => outcome.status === 'error')?.outcome;
          if (failed?.status === 'error') throw failed.error;
        },
        () => getStateRef.current()
      ),
    [getStateRef, latestImportDocument, latestOnBeforeDocumentChange, latestOnMeta]
  );

  const externalEmit = externalApiHost.emit;

  const importLocalFile = useCallback(
    async (side: PaneSide, file: File, skipBeforeChange: boolean): Promise<void> => {
      const outcome = await importDocument(side, file, { skipBeforeChange });
      if (outcome.sequence !== fileSequences.current[side]) return;
      if (outcome.status === 'error' && allowsExternalApi) {
        flushSync(() => setDocuments((current) => current));
        externalEmit('error', { message: outcome.error.message, side, phase: 'import' });
      }
    },
    [allowsExternalApi, externalEmit, importDocument]
  );

  const handleFile = useCallback(
    async (side: PaneSide, file: File): Promise<void> => {
      onBeforeDocumentChange();
      latestOnMeta.current(undefined);
      await importLocalFile(side, file, true);
    },
    [importLocalFile, latestOnMeta, onBeforeDocumentChange]
  );

  const handleFilePair = useCallback(
    async (baseline: File, revised: File): Promise<void> => {
      onBeforeDocumentChange();
      latestOnMeta.current(undefined);
      await Promise.all([importLocalFile('A', baseline, true), importLocalFile('B', revised, true)]);
    },
    [importLocalFile, latestOnMeta, onBeforeDocumentChange]
  );

  useEffect(() => {
    if (!allowsExternalApi) return;
    return externalApiHost.install();
  }, [allowsExternalApi, externalApiHost]);

  const loadSamples = useCallback(async () => {
    if (loadingSample || hasDocuments) return;
    const sequence = ++sampleSequence.current;
    const download = new AbortController();
    sampleFetch.current = download;
    setLoadingSample(true);
    try {
      const samples = await loadSampleDocuments(
        import.meta.env.BASE_URL,
        {
          A: i18n.app.sampleOriginalFileName,
          B: i18n.app.sampleRevisedFileName
        },
        download.signal
      );
      if (sequence !== sampleSequence.current) return;
      sampleFetch.current = null;
      await handleFilePair(samples.A, samples.B);
    } catch {
      if (sequence === sampleSequence.current) onNotice(i18n.app.notices.sampleLoadFailed);
    } finally {
      if (sequence === sampleSequence.current) {
        sampleFetch.current = null;
        setLoadingSample(false);
      }
    }
  }, [handleFilePair, hasDocuments, i18n, loadingSample, onNotice]);

  const resetDocuments = useCallback(() => {
    onBeforeDocumentChange();
    latestOnMeta.current(undefined);
    cancelLoading();
    documentErrors.current = {};
    adoptImageUrls('A', []);
    adoptImageUrls('B', []);
    setDocuments({ A: createEmptyDocument(), B: createEmptyDocument() });
    onNotice(i18n.app.notices.newComparisonStarted);
  }, [adoptImageUrls, cancelLoading, i18n, latestOnMeta, onBeforeDocumentChange, onNotice]);

  const swapDocuments = useCallback(() => {
    if (!ready) return;
    onBeforeDocumentChange();
    // The markup moves panes, so its object URLs move with it.
    liveImageUrls.current = { A: liveImageUrls.current.B, B: liveImageUrls.current.A };
    setDocuments({
      A: { ...documents.B, highlightedHtml: '', comparisonComplete: false },
      B: { ...documents.A, highlightedHtml: '', comparisonComplete: false }
    });
    onNotice(i18n.app.notices.documentsSwapped);
  }, [documents, i18n, onBeforeDocumentChange, onNotice, ready]);

  return {
    documents,
    setDocuments,
    hasDocuments,
    ready,
    loadingSample,
    cancelLoading,
    handleFile,
    handleFilePair,
    externalEmit,
    loadSamples,
    resetDocuments,
    swapDocuments
  };
}

function isFileLike(value: unknown): value is File {
  if (typeof value !== 'object' || value === null) return false;
  const file = value as Partial<File>;
  return typeof file.name === 'string' && typeof file.size === 'number' && typeof file.arrayBuffer === 'function';
}

/** Left as it is when there is no markup to drop, so React sees no change. */
function withoutComparisonMarkup(document: DocumentPaneState): DocumentPaneState {
  return document.highlightedHtml || document.comparisonComplete
    ? { ...document, highlightedHtml: '', comparisonComplete: false }
    : document;
}
