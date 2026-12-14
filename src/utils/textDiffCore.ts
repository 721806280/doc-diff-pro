import type { DiffGranularity, DiffOperation, DiffSummary, DiffTuple, ImageComparisonSummary } from '@/types/diff';

/**
 * Difference identifiers and summary arithmetic — everything about a diff that
 * does not require computing one. Deliberately free of diff-match-patch: the
 * review UI reads these from the first paint, while the engine that produces
 * the diffs (`textDiffCompute`) only loads once there is something to compare.
 *
 * The image marker and empty image summary live here for the same reason. Both
 * are needed eagerly — the review list reads the marker to preview a figure, and
 * an empty summary exists before any comparison has run — while the descriptor
 * arithmetic that produces a real one has no business on the landing screen.
 */
export const DIFF_DELETE = -1 satisfies DiffOperation;
export const DIFF_EQUAL = 0 satisfies DiffOperation;
export const DIFF_INSERT = 1 satisfies DiffOperation;
const MIN_SIMILARITY = 0;
const MAX_SIMILARITY = 1;
const DIFF_ID_PREFIX = 'diff-';
/** Selector shared by markup, group refinement, indexing and interaction handlers. */
export const DIFF_ELEMENT_SELECTOR = 'ins[data-diff-id], del[data-diff-id]';

/** Marks a `<del>`/`<ins>` that wraps an image, and carries its review label. */
export const IMAGE_DIFF_ATTRIBUTE = 'data-diff-image';

/**
 * Ties an `<img>` to its fingerprint. Stamped while parsing, because a figure no
 * browser can draw ends up with no `src` to be found by.
 */
export const IMAGE_ID_ATTRIBUTE = 'data-ddv-image-id';

/** Pair identities also cover unchanged images and survive difference regrouping. */
export const IMAGE_PAIR_ATTRIBUTE = 'data-ddv-image-pair';
export const IMAGE_CHANGE_ATTRIBUTE = 'data-ddv-image-change';
export const IMAGE_SIMILARITY_ATTRIBUTE = 'data-ddv-image-similarity';
/** A content attribute or inline structure that text alone cannot compare. */
export const SEMANTIC_DIFF_ATTRIBUTE = 'data-diff-semantic';
/** A real inline break, whose visible marker is excluded from text extraction. */
export const LINE_BREAK_DIFF_ATTRIBUTE = 'data-diff-line-break';
/** UI placeholders never contribute characters to the comparison input. */
export const GENERATED_DOCUMENT_TEXT_ATTRIBUTE = 'data-ddv-generated-text';

export function createEmptyImageComparisonSummary(): ImageComparisonSummary {
  return { paired: 0, revised: 0, moved: 0, inserted: 0, deleted: 0, cosmetic: 0 };
}

export function diffId(index: number): string {
  return `${DIFF_ID_PREFIX}${index}`;
}

export function parseDiffId(id: string): number {
  return Number.parseInt(id.slice(DIFF_ID_PREFIX.length), 10);
}

/**
 * Tags each edit entry in `diffs` with its group id in place and returns the
 * operations observed in each group.
 *
 * Kept separate from `summarizeDiffs` so callers that only need group ids
 * (such as post-enrichment markup or table-cell repair) invoke the mutation
 * explicitly instead of discarding a summary.
 */
export function assignDiffGroupIds(diffs: DiffTuple[], granularity: DiffGranularity): Map<string, Set<DiffOperation>> {
  const gapThreshold = getGapThreshold(granularity);
  let groupCount = 0;
  let inGroup = false;
  const groupOperations = new Map<string, Set<DiffOperation>>();

  for (let index = 0; index < diffs.length; index++) {
    const entry = diffs[index];
    if (!entry) continue;
    const [operation, text] = entry;

    if (operation !== DIFF_EQUAL) {
      if (!inGroup) {
        groupCount++;
        inGroup = true;
      }
      const groupId = diffId(groupCount);
      const operations = groupOperations.get(groupId) ?? new Set<DiffOperation>();

      operations.add(operation);
      entry.groupId = groupId;
      groupOperations.set(groupId, operations);
      continue;
    }

    const nextDiff = diffs[index + 1];
    const bridgesChanges = text.length <= gapThreshold && nextDiff?.[0] !== DIFF_EQUAL;
    if (!bridgesChanges) inGroup = false;
  }

  return groupOperations;
}

export function summarizeDiffs(
  diffs: DiffTuple[],
  granularity: DiffGranularity,
  originalLength: number,
  revisedLength: number
): DiffSummary {
  const groupOperations = assignDiffGroupIds(diffs, granularity);
  return buildDiffSummary(groupOperations, diffs, originalLength, revisedLength);
}

function buildDiffSummary(
  groupOperations: Map<string, Set<DiffOperation>>,
  diffs: DiffTuple[],
  originalLength: number,
  revisedLength: number
): DiffSummary {
  const summary: DiffSummary = {
    total: groupOperations.size,
    inserted: 0,
    deleted: 0,
    modified: 0,
    similarity: calculateSimilarity(diffs, originalLength, revisedLength),
    images: createEmptyImageComparisonSummary(),
    layoutNoiseFiltered: 0,
    layoutNoiseItems: []
  };

  for (const operations of groupOperations.values()) {
    const hasDeletion = operations.has(DIFF_DELETE);
    const hasInsertion = operations.has(DIFF_INSERT);

    if (hasDeletion && hasInsertion) {
      summary.modified++;
    } else if (hasInsertion) {
      summary.inserted++;
    } else if (hasDeletion) {
      summary.deleted++;
    }
  }

  return summary;
}

/**
 * How much of the longer document survived the revision, as a fraction.
 *
 * Measured against the longer side so that the figure means the same thing
 * whether text was added or removed: rewriting half of a document and deleting
 * half of it both read as 50%.
 */
function calculateSimilarity(diffs: DiffTuple[], originalLength: number, revisedLength: number): number {
  const baselineLength = Math.max(originalLength, revisedLength);
  if (baselineLength === 0) return MAX_SIMILARITY;

  const editDistance = estimateEditDistance(diffs);
  const similarity = 1 - editDistance / baselineLength;
  return clampSimilarity(similarity);
}

/**
 * Charges a replacement once rather than twice.
 *
 * Adjacent deletions and insertions are one edit to a reader — a phrase was
 * swapped — so each run between two unchanged stretches costs the longer of
 * the two sides, not their sum. Summing them would drive a thoroughly reworded
 * document past a full document's worth of edits and into the clamp, where
 * every such document would look equally unrecognisable.
 */
export function estimateEditDistance(diffs: DiffTuple[]): number {
  let distance = 0;
  let insertions = 0;
  let deletions = 0;

  for (const [operation, text] of diffs) {
    if (operation === DIFF_INSERT) {
      insertions += text.length;
    } else if (operation === DIFF_DELETE) {
      deletions += text.length;
    } else {
      distance += Math.max(insertions, deletions);
      insertions = 0;
      deletions = 0;
    }
  }

  return distance + Math.max(insertions, deletions);
}

function clampSimilarity(value: number): number {
  if (!Number.isFinite(value)) return MIN_SIMILARITY;
  return Math.min(MAX_SIMILARITY, Math.max(MIN_SIMILARITY, value));
}

/**
 * How much unchanged text may sit between two edits before they stop reading
 * as one difference.
 *
 * Character granularity allows none: the reader asked to see edits
 * individually, so two of them stay two. Word granularity allows enough for a
 * short word plus its spaces, so a reworded phrase arrives as one difference.
 * Semantic sits between the two.
 */
function getGapThreshold(granularity: DiffGranularity): number {
  if (granularity === 'word') return 6;
  if (granularity === 'char') return 0;
  return 2;
}
