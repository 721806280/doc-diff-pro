import type { DiffTableContextHint, LayoutNoiseSide } from '@/types/diff';
import { diceSimilarity } from './bigramSimilarity';
import { normalizeText } from './documentText';
import { alignDocumentTables, directTableRows, type TableAlignmentEntry } from './tableAlignment';
import { longestCommonSubsequenceLength } from './longestCommonSubsequence';

export type TableStructureHintOptions = {
  ignoreSpaces: boolean;
  ignoreFullHalfWidth: boolean;
  /** Optional precomputed table alignment for the current comparison result. */
  alignment?: readonly TableAlignmentEntry[];
};

export type TableStructureResolution = {
  hint: DiffTableContextHint;
  contextRows: HTMLElement[];
  candidateRows: HTMLElement[];
};

type TableInfo = {
  table: HTMLTableElement;
};

type TableSideData = {
  rows: HTMLTableRowElement[];
  rowSignatures: string[];
  cellSignatures: string[][];
};

type TableContext = {
  tableNumber: number;
  originalTable: HTMLTableElement;
  revisedTable: HTMLTableElement;
  original: TableSideData;
  revised: TableSideData;
  contextRows: HTMLElement[];
  /** Same rows as `contextRows`, for membership tests in the hot loops. */
  contextRowSet: ReadonlySet<Element>;
};

type TableDiagnosis = Omit<DiffTableContextHint, 'tableNumber'> & {
  candidateIndex?: number;
  candidateRows?: HTMLTableRowElement[];
};

type SplitRowWindowMatch = {
  splitIndex: number;
  splitRows: HTMLTableRowElement[];
  score: number;
};

type SplitRowMatch = SplitRowWindowMatch & {
  compactIndex: number;
};

/** A merged window must cover this much of the compact row to be reported. */
const MIN_SPLIT_ROW_SCORE = 0.72;
/** Below this, two cells are treated as unrelated rather than a weak match. */
const MIN_CELL_MATCH_SCORE = 0.72;
/** Floor applied when one cell fully contains the other; see textSimilarity. */
const CONTAINMENT_MATCH_SCORE = 0.72;
const MAX_SPLIT_ROW_WINDOW = 3;
/** Above this cell length, switch from O(n*m) LCS to linear bigram Dice similarity. */
const MAX_EXACT_CELL_SIMILARITY_LENGTH = 64;
/** Cap on normalized cell characters inspected by bigram similarity. */
const MAX_CELL_SIMILARITY_LENGTH = 2048;
/** Not whitespace, so structureNormalize leaves it in the row signature. */
const CELL_SEPARATOR = '\u0000';

/**
 * The structure diagnosis judges *structure* (same cells? same row count? a
 * row added/removed?), never surface content edits. Whitespace and full/half
 * width variants are pure formatting to the eye and to the diff the user chose
 * to show, so signatures must always collapse them — independent of the UI
 * compare-level normalization flags. Otherwise a user who disables "ignore
 * spaces" / "normalize width" would see every in-cell space edit fabricate a
 * bogus table-structure hint. See App.tsx table hint resolution callers.
 */
function structureNormalize(text: string): string {
  return normalizeText(text, true, false)
    .replace(/[\u200b\u200c\u200d\ufeff]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\s+/g, '');
}

export function resolveTableStructureHint(
  originalRoot: HTMLElement | null,
  revisedRoot: HTMLElement | null,
  originalElements: HTMLElement[],
  revisedElements: HTMLElement[],
  options: TableStructureHintOptions
): TableStructureResolution | null {
  const context = createTableContext(originalRoot, revisedRoot, originalElements, revisedElements, options.alignment);
  if (!context) return null;
  if (shouldSuppressInCellFormattingHint(context, originalElements, revisedElements, options)) return null;

  const diagnosis = diagnoseTableStructure(context);
  if (!diagnosis) return null;

  return buildResolution(context, diagnosis);
}

function createTableContext(
  originalRoot: HTMLElement | null,
  revisedRoot: HTMLElement | null,
  originalElements: HTMLElement[],
  revisedElements: HTMLElement[],
  alignment?: readonly TableAlignmentEntry[]
): TableContext | null {
  if (!originalRoot || !revisedRoot) return null;

  const tablePair = findTablePair(originalRoot, revisedRoot, originalElements, revisedElements, alignment);
  if (!tablePair) return null;

  const contextRows = collectContextRows(originalElements, revisedElements);

  return {
    tableNumber: tablePair.tableIndex + 1,
    originalTable: tablePair.originalTable,
    revisedTable: tablePair.revisedTable,
    original: createTableSideData(tablePair.originalTable),
    revised: createTableSideData(tablePair.revisedTable),
    contextRows,
    contextRowSet: new Set(contextRows)
  };
}

function shouldSuppressInCellFormattingHint(
  context: TableContext,
  originalElements: HTMLElement[],
  revisedElements: HTMLElement[],
  options: TableStructureHintOptions
): boolean {
  if (options.ignoreSpaces && options.ignoreFullHalfWidth) return false;

  const originalPositions = diffElementCellPositions(context.originalTable, context.original.rows, originalElements);
  const revisedPositions = diffElementCellPositions(context.revisedTable, context.revised.rows, revisedElements);
  if (originalPositions.length === 0 || revisedPositions.length === 0) return false;

  const originalRowIndex = singleSharedRowIndex(originalPositions);
  const revisedRowIndex = singleSharedRowIndex(revisedPositions);
  if (originalRowIndex === null || revisedRowIndex === null) return false;
  if (originalRowIndex !== revisedRowIndex) return false;

  const revisedCellIndexes = new Set(revisedPositions.map((position) => position.cellIndex));
  return originalPositions.some((position) => revisedCellIndexes.has(position.cellIndex));
}

function findTablePair(
  originalRoot: HTMLElement,
  revisedRoot: HTMLElement,
  originalElements: HTMLElement[],
  revisedElements: HTMLElement[],
  cachedAlignment?: readonly TableAlignmentEntry[]
): { tableIndex: number; originalTable: HTMLTableElement; revisedTable: HTMLTableElement } | null {
  const originalInfo = findDiffTableInfo(originalRoot, originalElements);
  const revisedInfo = findDiffTableInfo(revisedRoot, revisedElements);
  if (!originalInfo && !revisedInfo) return null;

  const alignment = cachedAlignment ?? alignDocumentTables(originalRoot, revisedRoot);
  const entry = alignment.find(
    (candidate) =>
      (!originalInfo || candidate.original === originalInfo.table) &&
      (!revisedInfo || candidate.revised === revisedInfo.table)
  );
  if (!entry?.original || !entry.revised) return null;

  const tableIndex = tableElements(originalRoot).indexOf(entry.original);
  if (tableIndex < 0) return null;

  return {
    tableIndex,
    originalTable: entry.original,
    revisedTable: entry.revised
  };
}

function createTableSideData(table: HTMLTableElement): TableSideData {
  const rows = directTableRows(table);
  // Normalize each cell once and derive both signatures from it; the previous
  // shape normalized every cell twice, once joined and once individually.
  const normalizedRows = rows.map(normalizedRowCells);

  return {
    rows,
    rowSignatures: normalizedRows.map(rowSignature),
    cellSignatures: normalizedRows.map((cells) => cells.filter(Boolean))
  };
}

function diagnoseTableStructure(context: TableContext): TableDiagnosis | null {
  return (
    detectSingleRowChange(context, 'revised') ??
    detectSingleRowChange(context, 'original') ??
    detectAdjacentRowShift(context) ??
    detectCellCountMismatch(context)
  );
}

function detectSingleRowChange(context: TableContext, candidateSide: LayoutNoiseSide): TableDiagnosis | null {
  const candidateData = sideData(context, candidateSide);
  const oppositeData = sideData(context, oppositeSide(candidateSide));
  if (candidateData.rows.length !== oppositeData.rows.length + 1) return null;

  const candidates = removableIndexes(candidateData.rowSignatures, oppositeData.rowSignatures);
  if (candidates.length !== 1) return null;

  const candidateIndex = candidates[0];
  if (candidateIndex === undefined) return null;
  const candidateRow = candidateData.rows[candidateIndex];
  if (!candidateRow || !touchesContextRows([candidateRow], context.contextRowSet)) return null;

  return {
    kind: candidateSide === 'revised' ? 'single-row-inserted' : 'single-row-deleted',
    candidateSide,
    candidateRow: candidateIndex + 1,
    candidateIndex
  };
}

function detectAdjacentRowShift(context: TableContext): TableDiagnosis | null {
  return findAdjacentRowShift(context, 'original', 'revised') ?? findAdjacentRowShift(context, 'revised', 'original');
}

function findAdjacentRowShift(
  context: TableContext,
  compactSide: LayoutNoiseSide,
  splitSide: LayoutNoiseSide
): TableDiagnosis | null {
  const compactData = sideData(context, compactSide);
  const splitData = sideData(context, splitSide);
  let bestMatch: SplitRowMatch | null = null;

  // Every accepted window has to touch a focused row, so enumerate outward
  // from those rows instead of walking every (compact row, split window) pair.
  // The candidate set is identical; the rejected majority is never built.
  const lastStart = splitData.rows.length - 2;
  const anchoredStarts = windowStartsTouchingContext(splitData.rows, context.contextRowSet);
  const everyStart = countUp(lastStart);

  for (let compactIndex = 0; compactIndex < compactData.cellSignatures.length; compactIndex++) {
    const compactCells = compactData.cellSignatures[compactIndex];
    const compactRow = compactData.rows[compactIndex];
    if (!compactCells || !compactRow || compactCells.length < 2) continue;

    // A focused compact row satisfies the touch test on its own, so it may
    // pair with any window. Otherwise the window itself has to supply it.
    const starts = context.contextRowSet.has(compactRow) ? everyStart : anchoredStarts;

    for (const splitIndex of starts) {
      const splitMatch = scoreSplitWindow(context, compactRow, compactCells, splitData, splitIndex);
      if (!splitMatch || splitMatch.score <= (bestMatch?.score ?? 0)) continue;

      bestMatch = { ...splitMatch, compactIndex };
    }
  }

  if (!bestMatch) return null;

  return {
    kind: 'row-content-shift',
    candidateSide: splitSide,
    candidateRow: bestMatch.splitIndex + 1,
    candidateRowEnd: bestMatch.splitIndex + bestMatch.splitRows.length,
    candidateIndex: bestMatch.splitIndex,
    candidateRows: bestMatch.splitRows
  };
}

/** Window start offsets, ascending, whose window can hold a focused row. */
function windowStartsTouchingContext(rows: HTMLTableRowElement[], contextRowSet: ReadonlySet<Element>): number[] {
  const lastStart = rows.length - 2;
  const starts = new Set<number>();

  rows.forEach((row, rowIndex) => {
    if (!contextRowSet.has(row)) return;
    for (let windowSize = 2; windowSize <= MAX_SPLIT_ROW_WINDOW; windowSize++) {
      const first = Math.max(0, rowIndex - windowSize + 1);
      const last = Math.min(rowIndex, rows.length - windowSize);
      for (let start = first; start <= Math.min(last, lastStart); start++) starts.add(start);
    }
  });

  return [...starts].sort((left, right) => left - right);
}

function countUp(lastIndex: number): number[] {
  return lastIndex < 0 ? [] : Array.from({ length: lastIndex + 1 }, (_, index) => index);
}

function scoreSplitWindow(
  context: TableContext,
  compactRow: HTMLTableRowElement,
  compactCells: string[],
  splitData: TableSideData,
  splitIndex: number
): SplitRowWindowMatch | null {
  let bestMatch: SplitRowWindowMatch | null = null;

  for (let windowSize = 2; windowSize <= MAX_SPLIT_ROW_WINDOW; windowSize++) {
    const splitRows = splitData.rows.slice(splitIndex, splitIndex + windowSize);
    if (splitRows.length < windowSize) continue;
    if (!touchesContextRows([compactRow, ...splitRows], context.contextRowSet)) continue;

    const mergedSplitCells = splitData.cellSignatures.slice(splitIndex, splitIndex + windowSize).flat();
    const score = cellCoverageScore(compactCells, mergedSplitCells);
    if (score < MIN_SPLIT_ROW_SCORE || score <= (bestMatch?.score ?? 0)) continue;

    bestMatch = { splitIndex, splitRows, score };
  }

  return bestMatch;
}

function detectCellCountMismatch(context: TableContext): TableDiagnosis | null {
  const pairs = pairContextRows(context);

  for (const [originalIndex, revisedIndex] of pairs) {
    const originalRow = context.original.rows[originalIndex];
    const revisedRow = context.revised.rows[revisedIndex];
    if (!originalRow || !revisedRow) continue;

    const originalCells = physicalCellCount(originalRow);
    const revisedCells = physicalCellCount(revisedRow);
    if (originalCells === revisedCells || Math.max(originalCells, revisedCells) < 2) continue;

    const candidateSide = originalCells < revisedCells ? 'original' : 'revised';
    const candidateRow = candidateSide === 'original' ? originalIndex + 1 : revisedIndex + 1;

    return {
      kind: 'cell-count-mismatch',
      candidateSide,
      candidateRow,
      candidateIndex: candidateRow - 1,
      candidateRows: [originalRow, revisedRow]
    };
  }

  return null;
}

function buildResolution(context: TableContext, diagnosis: TableDiagnosis): TableStructureResolution {
  const candidateRows = diagnosis.candidateRows ?? resolveCandidateRows(context, diagnosis);

  return {
    hint: {
      tableNumber: context.tableNumber,
      kind: diagnosis.kind,
      candidateSide: diagnosis.candidateSide,
      candidateRow: diagnosis.candidateRow,
      candidateRowEnd: diagnosis.candidateRowEnd
    },
    contextRows: context.contextRows,
    candidateRows
  };
}

function resolveCandidateRows(context: TableContext, diagnosis: TableDiagnosis): HTMLTableRowElement[] {
  if (!diagnosis.candidateSide) return [];

  const row = sideData(context, diagnosis.candidateSide).rows[diagnosis.candidateIndex ?? -1];
  return row ? [row] : [];
}

function sideData(context: TableContext, side: LayoutNoiseSide): TableSideData {
  return side === 'original' ? context.original : context.revised;
}

function oppositeSide(side: LayoutNoiseSide): LayoutNoiseSide {
  return side === 'original' ? 'revised' : 'original';
}

function pairContextRows(context: TableContext): Array<[number, number]> {
  const originalIndexes = contextRowIndexes(context.original.rows, context.contextRowSet);
  const revisedIndexes = contextRowIndexes(context.revised.rows, context.contextRowSet);

  if (originalIndexes.length > 0 && revisedIndexes.length > 0) {
    return originalIndexes.flatMap((originalIndex) =>
      revisedIndexes.map((revisedIndex) => [originalIndex, revisedIndex] as [number, number])
    );
  }

  if (originalIndexes.length > 0) {
    return originalIndexes
      .map(
        (originalIndex) => [originalIndex, Math.min(originalIndex, context.revised.rows.length - 1)] as [number, number]
      )
      .filter(([, revisedIndex]) => revisedIndex >= 0);
  }

  return revisedIndexes
    .map((revisedIndex) => [Math.min(revisedIndex, context.original.rows.length - 1), revisedIndex] as [number, number])
    .filter(([originalIndex]) => originalIndex >= 0);
}

function contextRowIndexes(rows: HTMLTableRowElement[], contextRowSet: ReadonlySet<Element>): number[] {
  return rows.map((row, index) => (contextRowSet.has(row) ? index : -1)).filter((index) => index >= 0);
}

function touchesContextRows(rows: HTMLTableRowElement[], contextRowSet: ReadonlySet<Element>): boolean {
  return rows.some((row) => row && contextRowSet.has(row));
}

function physicalCellCount(row: HTMLTableRowElement): number {
  return row.cells.length;
}

function normalizedRowCells(row: HTMLTableRowElement): string[] {
  return Array.from(row.cells).map((cell) => structureNormalize(cell.textContent ?? ''));
}

/**
 * Joined with a separator that survives structureNormalize, which strips all
 * whitespace. Joining on a tab first, as this used to, let the normalizer eat
 * the boundary: ["AB","C"] and ["A","BC"] collapsed to the same signature, so
 * a row whose cell split had moved read as unchanged.
 */
function rowSignature(cells: string[]): string {
  return cells.join(CELL_SEPARATOR);
}

function cellCoverageScore(sourceCells: string[], targetCells: string[]): number {
  if (sourceCells.length === 0 || targetCells.length === 0) return 0;

  const availableTargets = [...targetCells];
  const denominator = Math.max(sourceCells.length, targetCells.length);
  let score = 0;

  for (let index = 0; index < sourceCells.length; index++) {
    // Each remaining cell can contribute at most 1. Once even a perfect run of
    // them cannot reach the window threshold, the result is already decided.
    if ((score + (sourceCells.length - index)) / denominator < MIN_SPLIT_ROW_SCORE) return 0;

    const sourceCell = sourceCells[index];
    if (sourceCell === undefined) continue;
    const match = findBestCellMatch(sourceCell, availableTargets);
    if (!match) continue;

    score += match.score;
    availableTargets.splice(match.index, 1);
  }

  return score / denominator;
}

/**
 * True when the two lengths are close enough that textSimilarity could still
 * reach MIN_CELL_MATCH_SCORE, so the subsequence/bigram scan is worth running.
 *
 * Containment yields at least the score floor only from a ratio of 0.5, and
 * the subsequence/Dice branches are bounded by 2r/(1+r), which is 0.67 at r = 0.5.
 * Below that ratio neither branch can clear 0.72.
 */
function couldReachCellMatch(left: string, right: string): boolean {
  const longest = Math.max(left.length, right.length);
  if (longest === 0) return false;
  return Math.min(left.length, right.length) / longest >= 0.5;
}

function findBestCellMatch(sourceCell: string, targetCells: string[]): { index: number; score: number } | null {
  let bestIndex = -1;
  let bestScore = 0;

  targetCells.forEach((targetCell, index) => {
    if (!couldReachCellMatch(sourceCell, targetCell)) return;
    const score = textSimilarity(sourceCell, targetCell);
    if (score <= bestScore) return;

    bestScore = score;
    bestIndex = index;
  });

  return bestScore >= MIN_CELL_MATCH_SCORE ? { index: bestIndex, score: bestScore } : null;
}

function textSimilarity(left: string, right: string): number {
  if (left === right) return 1;
  if (!left || !right) return 0;

  const shorter = left.length <= right.length ? left : right;
  const longer = left.length > right.length ? left : right;
  if (longer.includes(shorter)) {
    const containmentRatio = shorter.length / longer.length;
    return containmentRatio >= 0.5 ? Math.max(CONTAINMENT_MATCH_SCORE, containmentRatio) : containmentRatio;
  }

  // Keep main-thread hint resolution bounded on multi-paragraph contract cells.
  if (Math.max(left.length, right.length) > MAX_EXACT_CELL_SIMILARITY_LENGTH) {
    return diceSimilarity(left.slice(0, MAX_CELL_SIMILARITY_LENGTH), right.slice(0, MAX_CELL_SIMILARITY_LENGTH));
  }

  const commonLength = longestCommonSubsequenceLength(left, right);
  return (2 * commonLength) / (left.length + right.length);
}

function removableIndexes(source: string[], target: string[]): number[] {
  if (source.length !== target.length + 1) return [];

  const candidates: number[] = [];
  const prefixMatches = new Array<boolean>(target.length + 1);
  const suffixMatches = new Array<boolean>(target.length + 1);

  prefixMatches[0] = true;
  for (let index = 0; index < target.length; index++) {
    prefixMatches[index + 1] = (prefixMatches[index] ?? false) && source[index] === target[index];
  }

  suffixMatches[target.length] = true;
  for (let index = target.length - 1; index >= 0; index--) {
    suffixMatches[index] = (suffixMatches[index + 1] ?? false) && source[index + 1] === target[index];
  }

  for (let index = 0; index < source.length; index++) {
    if (prefixMatches[index] && suffixMatches[index]) candidates.push(index);
  }

  return candidates;
}

function findDiffTableInfo(root: HTMLElement, elements: HTMLElement[]): TableInfo | null {
  const tables = tableElements(root);

  for (const element of elements) {
    const table = element.closest<HTMLTableElement>('table');
    if (!table) continue;

    if (tables.includes(table)) return { table };
  }

  return null;
}

function tableElements(root: HTMLElement): HTMLTableElement[] {
  return Array.from(root.querySelectorAll<HTMLTableElement>('table'));
}

function collectContextRows(originalElements: HTMLElement[], revisedElements: HTMLElement[]): HTMLElement[] {
  const rows = new Set<HTMLElement>();

  [...originalElements, ...revisedElements].forEach((element) => {
    const row = element.closest<HTMLElement>('tr');
    if (row) rows.add(row);
  });

  return Array.from(rows);
}

type TableCellPosition = {
  rowIndex: number;
  cellIndex: number;
};

function diffElementCellPositions(
  table: HTMLTableElement,
  rows: HTMLTableRowElement[],
  elements: HTMLElement[]
): TableCellPosition[] {
  return elements.flatMap((element) => {
    const row = element.closest<HTMLTableRowElement>('tr');
    const cell = element.closest<HTMLTableCellElement>('td, th');
    if (!row || !cell || row.closest('table') !== table || cell.closest('table') !== table) return [];

    const rowIndex = rows.indexOf(row);
    if (rowIndex < 0 || cell.cellIndex < 0) return [];

    return [{ rowIndex, cellIndex: cell.cellIndex }];
  });
}

function singleSharedRowIndex(positions: TableCellPosition[]): number | null {
  const [first] = positions;
  if (!first) return null;

  return positions.every((position) => position.rowIndex === first.rowIndex) ? first.rowIndex : null;
}
