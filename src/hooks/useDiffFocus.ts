import { useCallback, useEffect, type RefObject } from 'react';
import type { PaneSide } from '@/types/document';
import type { DiffElementIndex, DiffElementGroup } from '@/utils/diffElementIndex';
import { clearReviewClass, diffReviewId, firstReviewElement, setReviewClass } from '@/utils/diffReview';

/** Fraction of the viewport height kept above a focused difference. */
const FOCUS_VIEWPORT_OFFSET = 0.28;

function elementScrollTop(container: HTMLElement, element: HTMLElement): number {
  const containerRect = container.getBoundingClientRect();
  const elementRect = element.getBoundingClientRect();
  return elementRect.top - containerRect.top + container.scrollTop;
}

function alignElement(container: HTMLElement, element: HTMLElement, behavior: ScrollBehavior): number {
  const top =
    elementScrollTop(container, element) - container.clientHeight * FOCUS_VIEWPORT_OFFSET + element.offsetHeight / 2;
  container.scrollTo({ top, behavior });
  return top;
}

type UseDiffFocusOptions = {
  paneA: RefObject<HTMLDivElement | null>;
  paneB: RefObject<HTMLDivElement | null>;
  diffIndex: RefObject<DiffElementIndex>;
  preferredDiffActionElement: RefObject<HTMLElement | null>;
  latestCurrentDiff: RefObject<number>;
  latestImagePreview: RefObject<unknown>;
  hasComparisonResult: boolean;
  indexVersion: number;
  ignoredDiffIds: Set<string>;
  syncScroll: boolean;
  setMobilePane: (side: PaneSide) => void;
  clearTableHintMarkers: () => void;
  resolveTableHintFor: (index: number, group: DiffElementGroup) => void;
  clearDiffActionPosition: () => void;
  scheduleDiffActionUpdate: () => void;
  resetPaneSync: () => void;
  syncPaneFrom: (side: PaneSide, top: number, behavior: ScrollBehavior) => void;
};

export function useDiffFocus({
  paneA,
  paneB,
  diffIndex,
  preferredDiffActionElement,
  latestCurrentDiff,
  latestImagePreview,
  hasComparisonResult,
  indexVersion,
  ignoredDiffIds,
  syncScroll,
  setMobilePane,
  clearTableHintMarkers,
  resolveTableHintFor,
  clearDiffActionPosition,
  scheduleDiffActionUpdate,
  resetPaneSync,
  syncPaneFrom
}: UseDiffFocusOptions) {
  const focusDiff = useCallback(
    (
      index: number,
      behavior: ScrollBehavior = 'smooth',
      preferredElement: HTMLElement | null = null,
      scroll = true
    ) => {
      if (scroll && latestImagePreview.current) return;
      clearReviewClass(diffIndex.current, 'focus-diff');
      clearTableHintMarkers();
      const group = diffIndex.current.get(diffReviewId(index));
      preferredDiffActionElement.current = preferredElement;
      clearDiffActionPosition();
      if (!group) return;
      setReviewClass(group, 'focus-diff', true);
      const targetA = firstReviewElement(group, 'A');
      const targetB = firstReviewElement(group, 'B');
      resolveTableHintFor(index, group);
      scheduleDiffActionUpdate();
      if (!scroll) return;
      const alignedTopA = paneA.current && targetA ? alignElement(paneA.current, targetA, behavior) : null;
      const alignedTopB = paneB.current && targetB ? alignElement(paneB.current, targetB, behavior) : null;
      resetPaneSync();
      if (targetA && targetB) return;
      if (syncScroll && alignedTopA !== null) syncPaneFrom('A', alignedTopA, behavior);
      else if (syncScroll && alignedTopB !== null) syncPaneFrom('B', alignedTopB, behavior);
    },
    [
      clearDiffActionPosition,
      clearTableHintMarkers,
      diffIndex,
      latestImagePreview,
      paneA,
      paneB,
      preferredDiffActionElement,
      resolveTableHintFor,
      resetPaneSync,
      scheduleDiffActionUpdate,
      syncPaneFrom,
      syncScroll
    ]
  );

  useEffect(() => {
    const index = latestCurrentDiff.current;
    if (hasComparisonResult && index > 0 && indexVersion > 0) {
      focusDiff(index, 'auto', preferredDiffActionElement.current);
    }
  }, [focusDiff, hasComparisonResult, indexVersion, latestCurrentDiff, preferredDiffActionElement]);

  useEffect(() => {
    if (!hasComparisonResult || indexVersion === 0) return;
    // React can reuse the same DOM when a successful refresh produces identical
    // HTML. Drop classes from the previous review even in that case.
    if (ignoredDiffIds.size === 0) clearReviewClass(diffIndex.current, 'ignored-diff');
    ignoredDiffIds.forEach((id) => setReviewClass(diffIndex.current.get(id), 'ignored-diff', true));
  }, [diffIndex, hasComparisonResult, ignoredDiffIds, indexVersion]);

  const focusNavigatedDiff = useCallback(
    (index: number, behavior?: ScrollBehavior) => {
      const group = diffIndex.current.get(diffReviewId(index));
      if (group?.A.length && !group.B.length) setMobilePane('A');
      else if (group?.B.length && !group.A.length) setMobilePane('B');
      focusDiff(index, behavior);
    },
    [diffIndex, focusDiff, setMobilePane]
  );

  return { focusDiff, focusNavigatedDiff };
}
