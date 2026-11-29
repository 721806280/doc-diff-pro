import { useCallback, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { useAnimationFrameRef } from './useAnimationFrameRef';
import type { DiffSummary, IgnoredDiffItem } from '@/types/diff';
import type { DiffElementIndex } from '@/utils/diffElementIndex';
import {
  clearReviewClass,
  createReviewItem,
  diffReviewId,
  diffReviewIndex,
  findActiveReviewIndex,
  focusReviewElement,
  setReviewClass
} from '@/utils/diffReview';

type ReviewActionsOptions = {
  summary: DiffSummary;
  currentDiff: number;
  setCurrentDiff: Dispatch<SetStateAction<number>>;
  ignoredDiffs: Map<string, IgnoredDiffItem>;
  setIgnoredDiffs: Dispatch<SetStateAction<Map<string, IgnoredDiffItem>>>;
  diffIndex: RefObject<DiffElementIndex>;
  matchesFilter?: (index: number) => boolean;
  focusDiff: (index: number, behavior?: ScrollBehavior) => void;
  onIgnore: () => void;
  onNoActiveDiff: () => void;
};

export function useReviewActions({
  summary,
  currentDiff,
  setCurrentDiff,
  ignoredDiffs,
  setIgnoredDiffs,
  diffIndex,
  matchesFilter,
  focusDiff,
  onIgnore,
  onNoActiveDiff
}: ReviewActionsOptions) {
  const navigationFocusFrame = useAnimationFrameRef();
  const focusNavigatedElement = useCallback(
    (index: number) => {
      const group = diffIndex.current.get(diffReviewId(index));
      navigationFocusFrame.cancel();
      if (focusReviewElement(group)) return;
      // Revealing a one-sided change updates React's mobile pane on commit.
      // The hidden pane cannot accept focus until that commit has completed.
      navigationFocusFrame.schedule(() => {
        if (diffIndex.current.get(diffReviewId(index)) === group) focusReviewElement(group);
      });
    },
    [diffIndex, navigationFocusFrame]
  );

  const locateDiff = useCallback(
    (index: number, behavior: ScrollBehavior = 'smooth') => {
      if (index < 1 || index > summary.total) return;
      setCurrentDiff(index);
      focusDiff(index, behavior);
      // Only explicit navigation moves keyboard focus. The re-alignment that
      // follows a content rebuild goes through `focusDiff` alone, so it cannot
      // pull focus out of the settings panel a user is still working in.
      focusNavigatedElement(index);
    },
    [focusNavigatedElement, focusDiff, setCurrentDiff, summary.total]
  );

  const moveDiff = useCallback(
    (direction: 1 | -1) => {
      const target = findActiveReviewIndex(
        currentDiff + direction,
        direction,
        summary.total,
        new Set(ignoredDiffs.keys()),
        matchesFilter
      );
      if (target !== null) locateDiff(target);
    },
    [currentDiff, ignoredDiffs, locateDiff, matchesFilter, summary.total]
  );

  const ignoreDiffsById = useCallback(
    (ids: string[]) => {
      const next = new Map(ignoredDiffs);
      ids.forEach((id) => {
        if (next.has(id)) return;
        const index = diffReviewIndex(id);
        const item = createReviewItem(index, diffIndex.current.get(id));
        if (!Number.isNaN(index) && item) {
          next.set(id, item);
          setReviewClass(diffIndex.current.get(id), 'ignored-diff', true);
        }
      });
      setIgnoredDiffs(next);
      onIgnore();
      if (!ids.includes(diffReviewId(currentDiff))) return;
      const ignoredIds = new Set(next.keys());
      const nextIndex =
        findActiveReviewIndex(currentDiff + 1, 1, summary.total, ignoredIds, matchesFilter) ??
        findActiveReviewIndex(currentDiff - 1, -1, summary.total, ignoredIds, matchesFilter);
      if (nextIndex !== null) {
        locateDiff(nextIndex);
        return;
      }
      setCurrentDiff(0);
      clearReviewClass(diffIndex.current, 'focus-diff');
      // The popover that held the ignore button unmounts with the last active
      // difference; keeping focus on the difference just ignored leaves the
      // keyboard user in the document rather than dropping them onto <body>.
      focusReviewElement(diffIndex.current.get(diffReviewId(currentDiff)));
      onNoActiveDiff();
    },
    [
      currentDiff,
      diffIndex,
      ignoredDiffs,
      locateDiff,
      matchesFilter,
      onIgnore,
      onNoActiveDiff,
      setCurrentDiff,
      setIgnoredDiffs,
      summary.total
    ]
  );

  const restoreIgnored = useCallback(
    (id: string) => {
      const item = ignoredDiffs.get(id);
      if (!item) return;
      const next = new Map(ignoredDiffs);
      next.delete(id);
      setIgnoredDiffs(next);
      setReviewClass(diffIndex.current.get(id), 'ignored-diff', false);
      if (!currentDiff && (!matchesFilter || matchesFilter(item.index))) locateDiff(item.index, 'auto');
    },
    [currentDiff, diffIndex, ignoredDiffs, locateDiff, matchesFilter, setIgnoredDiffs]
  );

  const restoreAllIgnored = useCallback(() => {
    clearReviewClass(diffIndex.current, 'ignored-diff');
    setIgnoredDiffs(new Map());
    if (!currentDiff && summary.total) {
      const target = findActiveReviewIndex(1, 1, summary.total, new Set(), matchesFilter);
      if (target !== null) locateDiff(target, 'auto');
    }
  }, [currentDiff, diffIndex, locateDiff, matchesFilter, setIgnoredDiffs, summary.total]);

  return { locateDiff, moveDiff, ignoreDiffsById, restoreIgnored, restoreAllIgnored };
}
