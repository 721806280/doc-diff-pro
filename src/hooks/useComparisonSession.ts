import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { ComparisonRules } from '@/config/userSettings';
import type { I18nMessages } from '@/i18n/messages';
import { cancelPendingTextDiffs } from '@/services/diffWorkerClient';
import type { ComparisonPhase } from '@/services/diffEngine';
import { throwIfAborted } from '@/utils/comparisonScheduling';
import type { DiffSummary } from '@/types/diff';
import type { DocumentPair } from '@/types/document';
import { createEmptyImageComparisonSummary } from '@/utils/textDiffCore';
import { useLatestRef } from './useLatestRef';

const EMPTY_SUMMARY: DiffSummary = {
  total: 0,
  inserted: 0,
  deleted: 0,
  modified: 0,
  similarity: 1,
  images: createEmptyImageComparisonSummary(),
  layoutNoiseFiltered: 0,
  layoutNoiseItems: []
};

type ComparisonSessionOptions = {
  documents: DocumentPair;
  i18n: I18nMessages;
  ready: boolean;
  rules: ComparisonRules;
  setDocuments: Dispatch<SetStateAction<DocumentPair>>;
  /** Stop work tied to the current markup without discarding its review. */
  onStart?: () => void;
  onClearReviewState: () => void;
  onResult: (summary: DiffSummary) => void;
  onNotice: (message: string) => void;
};

export function useComparisonSession({
  documents,
  i18n,
  ready,
  rules,
  setDocuments,
  onStart,
  onClearReviewState,
  onResult,
  onNotice
}: ComparisonSessionOptions) {
  const [comparing, setComparing] = useState(false);
  const [phase, setPhase] = useState<ComparisonPhase | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<DiffSummary>(EMPTY_SUMMARY);
  const [completedResult, setCompletedResult] = useState<{ summary: DiffSummary; sequence: number } | null>(null);
  const latestOnResult = useLatestRef(onResult);
  const compareSequence = useRef(0);
  const activeCompare = useRef<AbortController | null>(null);

  const cancelCompare = useCallback(() => {
    setCancelled(activeCompare.current !== null);
    compareSequence.current++;
    activeCompare.current?.abort();
    activeCompare.current = null;
    cancelPendingTextDiffs();
    setComparing(false);
    setPhase(null);
    setError('');
  }, []);

  const runCompare = useCallback(
    async (nextDocuments: DocumentPair, showDoneNotice = false) => {
      if (nextDocuments.A.status !== 'ready' || nextDocuments.B.status !== 'ready') return;
      const sequence = ++compareSequence.current;
      // Stops the previous run at its next phase boundary. Its result was
      // going to be discarded either way; this stops it being computed.
      activeCompare.current?.abort();
      const compare = new AbortController();
      activeCompare.current = compare;
      cancelPendingTextDiffs();
      setComparing(true);
      setPhase('preparing');
      setCancelled(false);
      setError('');
      onStart?.();
      try {
        // The comparison engine and diff-match-patch behind it are worth a few
        // hundred kilobytes that the landing screen has no use for. By the time
        // this runs the reader has already picked and parsed two documents, so
        // the fetch overlaps work they were waiting on anyway.
        const { compareDocuments } = await import('@/services/diffEngine');
        throwIfAborted(compare.signal);
        const result = await compareDocuments(nextDocuments.A.originalHtml, nextDocuments.B.originalHtml, {
          granularity: rules.diffGranularity,
          ignoreSpaces: rules.ignoreSpaces,
          ignoreFullHalfWidth: rules.ignoreFullHalfWidth,
          filterLayoutNoise: rules.filterLayoutNoise,
          layoutNoise: { original: nextDocuments.A.layoutNoise, revised: nextDocuments.B.layoutNoise },
          images: { original: nextDocuments.A.imageDescriptors, revised: nextDocuments.B.imageDescriptors },
          imageLabel: i18n.documentPane.imageDifferenceLabel,
          unrenderableImageLabel: i18n.documentPane.unrenderableImageLabel,
          semanticLabels: i18n.documentPane.semanticDifferenceLabels,
          signal: compare.signal,
          onProgress: (nextPhase) => {
            if (sequence === compareSequence.current) setPhase(nextPhase);
          }
        });
        if (sequence !== compareSequence.current) return;
        // A failed or cancelled refresh keeps the last committed result,
        // including ignored changes. Reset its review only on replacement.
        onClearReviewState();
        setDocuments({
          A: { ...nextDocuments.A, highlightedHtml: result.originalHtml, comparisonComplete: true },
          B: { ...nextDocuments.B, highlightedHtml: result.revisedHtml, comparisonComplete: true }
        });
        setSummary(result.summary);
        setCompletedResult({ summary: result.summary, sequence });
        if (showDoneNotice) onNotice(i18n.app.notices.compareRefreshed);
        return;
      } catch (reason) {
        if (sequence !== compareSequence.current) return;
        const detail = reason instanceof Error ? reason.message : String(reason);
        setError(i18n.app.errors.compareFailed(detail));
        onNotice(i18n.app.notices.compareFailed);
      } finally {
        if (sequence === compareSequence.current) {
          activeCompare.current = null;
          setComparing(false);
          setPhase(null);
        }
      }
    },
    [
      i18n,
      onClearReviewState,
      onStart,
      onNotice,
      rules.diffGranularity,
      rules.filterLayoutNoise,
      rules.ignoreFullHalfWidth,
      rules.ignoreSpaces,
      setDocuments
    ]
  );

  const clearComparison = useCallback(() => {
    cancelCompare();
    onClearReviewState();
    setSummary(EMPTY_SUMMARY);
    setCompletedResult(null);
    setCancelled(false);
  }, [cancelCompare, onClearReviewState]);

  // Subscribers must see the committed documents and idle state when reading
  // getState() from a result callback. Locale changes do not re-emit a result.
  useEffect(() => {
    if (completedResult && completedResult.sequence === compareSequence.current) {
      latestOnResult.current(completedResult.summary);
    }
  }, [completedResult, latestOnResult]);

  useEffect(
    () => () => {
      compareSequence.current++;
      activeCompare.current?.abort();
      activeCompare.current = null;
      cancelPendingTextDiffs();
    },
    []
  );

  useEffect(() => {
    if (
      !ready ||
      activeCompare.current ||
      cancelled ||
      error ||
      documents.A.comparisonComplete ||
      documents.B.comparisonComplete ||
      documents.A.highlightedHtml ||
      documents.B.highlightedHtml
    )
      return;
    void runCompare(documents);
  }, [documents, ready, runCompare, cancelled, error]);

  return {
    comparing,
    phase,
    cancelled,
    error,
    summary,
    resultVersion: completedResult?.sequence ?? 0,
    runCompare,
    cancelCompare,
    clearComparison
  };
}
