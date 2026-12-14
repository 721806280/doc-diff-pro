import { useCallback, useRef, useState, type RefObject } from 'react';
import type { DiffTableContextHint } from '@/types/diff';
import type { DiffElementGroup, DiffElementIndex } from '@/utils/diffElementIndex';
import { alignDocumentTables, type TableAlignmentEntry } from '@/utils/tableAlignment';
import { resolveTableStructureHint } from '@/utils/tableStructureHint';
import { useLatestRef } from './useLatestRef';
import { useTimeoutRef } from './useTimeoutRef';

const HINT_VISIBLE_MS = 3000;

type TableStructureHintOptions = {
  enabled: boolean;
  ignoreSpaces: boolean;
  ignoreFullHalfWidth: boolean;
  indexVersion?: number;
  diffIndex: RefObject<DiffElementIndex>;
  paneA: RefObject<HTMLDivElement | null>;
  paneB: RefObject<HTMLDivElement | null>;
};

type CachedTableAlignment = {
  version: number;
  originalRoot: HTMLElement;
  revisedRoot: HTMLElement;
  entries: TableAlignmentEntry[];
};

/**
 * Owns the table-structure hint: resolving it for the focused difference,
 * marking the rows it refers to, and auto-dismissing the tip.
 *
 * The DOM markers live outside React because they decorate the diff elements
 * rendered from parsed DOCX markup, so they are added and cleared explicitly
 * rather than through render output.
 */
export function useTableStructureHint({
  enabled,
  ignoreSpaces,
  ignoreFullHalfWidth,
  indexVersion = 0,
  diffIndex,
  paneA,
  paneB
}: TableStructureHintOptions) {
  const [hint, setHint] = useState<DiffTableContextHint | null>(null);
  const [open, setOpen] = useState(false);
  const dismissTimer = useTimeoutRef();
  const resolvedForIndex = useRef<number | null>(null);
  const alignmentCache = useRef<CachedTableAlignment | null>(null);
  const latestIndexVersion = useLatestRef(indexVersion);

  const clearMarkers = useCallback(() => {
    diffIndex.current.forEach((group) =>
      [...group.A, ...group.B].forEach((element) => {
        element.classList.remove('table-structure-diff');
        delete element.dataset.tableHint;
      })
    );
  }, [diffIndex]);

  const reset = useCallback(() => {
    clearMarkers();
    dismissTimer.clear();
    resolvedForIndex.current = null;
    alignmentCache.current = null;
    setHint(null);
    setOpen(false);
  }, [clearMarkers, dismissTimer]);

  /**
   * Resolves and marks the hint for a focused group.
   *
   * Only a move to a different difference closes an open tip. Re-resolving the
   * same difference must leave `open` alone: showing the tip changes the layout,
   * which trips the pane ResizeObserver, rebuilds the diff index and re-runs
   * focusDiff — so a blanket reset here would close the tip the instant it
   * opened.
   */
  const resolveFor = useCallback(
    (index: number, group: DiffElementGroup) => {
      if (resolvedForIndex.current !== index) {
        resolvedForIndex.current = index;
        dismissTimer.clear();
        setOpen(false);
      }
      setHint(null);
      if (!enabled) {
        dismissTimer.clear();
        setOpen(false);
        return;
      }

      const originalRoot = paneA.current;
      const revisedRoot = paneB.current;
      let alignment: TableAlignmentEntry[] | undefined;
      if (
        originalRoot &&
        revisedRoot &&
        (group.A.some((element) => element.closest('table')) || group.B.some((element) => element.closest('table')))
      ) {
        const version = latestIndexVersion.current;
        const cached = alignmentCache.current;
        if (
          cached &&
          cached.version === version &&
          cached.originalRoot === originalRoot &&
          cached.revisedRoot === revisedRoot
        ) {
          alignment = cached.entries;
        } else {
          alignment = alignDocumentTables(originalRoot, revisedRoot);
          alignmentCache.current = { version, originalRoot, revisedRoot, entries: alignment };
        }
      }

      const resolution = resolveTableStructureHint(originalRoot, revisedRoot, group.A, group.B, {
        ignoreSpaces,
        ignoreFullHalfWidth,
        alignment
      });
      if (!resolution) return;

      const rows = new Set([...resolution.contextRows, ...resolution.candidateRows]);
      [...group.A, ...group.B].forEach((element) => {
        const row = element.closest<HTMLElement>('tr');
        if (row && rows.has(row)) {
          element.classList.add('table-structure-diff');
          element.dataset.tableHint = 'true';
        }
      });
      setHint(resolution.hint);
    },
    [dismissTimer, enabled, ignoreFullHalfWidth, ignoreSpaces, latestIndexVersion, paneA, paneB]
  );

  const show = useCallback(() => {
    if (!enabled) return;
    setOpen(true);
    dismissTimer.set(() => setOpen(false), HINT_VISIBLE_MS);
  }, [dismissTimer, enabled]);

  const hide = useCallback(() => {
    dismissTimer.clear();
    setOpen(false);
  }, [dismissTimer]);

  /** Keeps the tip on screen while the pointer rests on it. */
  const holdOpen = useCallback(() => dismissTimer.clear(), [dismissTimer]);

  return { hint, open, clearMarkers, reset, resolveFor, show, hide, holdOpen };
}
