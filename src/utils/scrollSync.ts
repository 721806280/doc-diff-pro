import type { PaneSide } from '@/types/document';

export type ScrollAnchor = {
  topA: number;
  topB: number;
};

type AnchorTopKey = keyof ScrollAnchor;

type SyncScrollOptions = {
  sourceKey: PaneSide;
  sourceTop: number;
  maxSourceTop: number;
  maxTargetTop: number;
  anchors: readonly ScrollAnchor[];
};

const EDGE_TOLERANCE = 4;

/**
 * Keep the largest set of anchors ordered in both documents. Moved images or
 * table rows can cross other matches; using them all would make the follower
 * scroll backwards and invalidate the binary search in either direction.
 */
export function selectScrollAnchors(anchors: readonly ScrollAnchor[]): ScrollAnchor[] {
  if (
    anchors.every(
      (anchor, index) =>
        index === 0 || (anchor.topA > anchors[index - 1]!.topA && anchor.topB > anchors[index - 1]!.topB)
    )
  ) {
    return [...anchors];
  }
  const ordered = [...anchors].sort((left, right) => left.topA - right.topA || right.topB - left.topB);
  const tails: number[] = [];
  const predecessors = new Int32Array(ordered.length).fill(-1);
  for (let index = 0; index < ordered.length; index++) {
    let start = 0;
    let end = tails.length;
    while (start < end) {
      const middle = Math.floor((start + end) / 2);
      if (ordered[tails[middle]!]!.topB < ordered[index]!.topB) start = middle + 1;
      else end = middle;
    }
    if (start > 0) predecessors[index] = tails[start - 1]!;
    tails[start] = index;
  }
  const selected: ScrollAnchor[] = [];
  for (let index = tails.at(-1) ?? -1; index >= 0; index = predecessors[index]!) {
    selected.push(ordered[index]!);
  }
  return selected.reverse();
}

export function resolveSyncScrollTop({
  sourceKey,
  sourceTop,
  maxSourceTop,
  maxTargetTop,
  anchors
}: SyncScrollOptions): number {
  const sourceMax = Math.max(0, maxSourceTop);
  const targetMax = Math.max(0, maxTargetTop);
  const currentTop = clampScrollTop(sourceTop, sourceMax);

  if (currentTop <= EDGE_TOLERANCE) return 0;
  if (currentTop >= sourceMax - EDGE_TOLERANCE) return targetMax;

  if (anchors.length === 0) {
    return proportionalTop(currentTop, sourceMax, targetMax);
  }

  return resolveAnchoredTop(sourceKey, currentTop, sourceMax, targetMax, anchors);
}

/** Straight ratio mapping, used whenever no usable anchor pair is available. */
function proportionalTop(currentTop: number, sourceMax: number, targetMax: number): number {
  return sourceMax > 0 ? Math.round((currentTop / sourceMax) * targetMax) : 0;
}

export function findNextAnchorIndex(anchors: readonly ScrollAnchor[], key: AnchorTopKey, sourceTop: number): number {
  let start = 0;
  let end = anchors.length - 1;
  let nextIndex = -1;

  while (start <= end) {
    const middle = Math.floor((start + end) / 2);
    const anchor = anchors[middle];
    if (!anchor) break;

    if (anchor[key] >= sourceTop) {
      nextIndex = middle;
      end = middle - 1;
    } else {
      start = middle + 1;
    }
  }

  return nextIndex;
}

function resolveAnchoredTop(
  sourceKey: PaneSide,
  currentTop: number,
  maxSourceTop: number,
  maxTargetTop: number,
  anchors: readonly ScrollAnchor[]
): number {
  const sourceTopKey = sourceKey === 'A' ? 'topA' : 'topB';
  const targetTopKey = sourceKey === 'A' ? 'topB' : 'topA';
  const nextIndex = findNextAnchorIndex(anchors, sourceTopKey, currentTop);

  if (nextIndex === 0) {
    const first = anchors[0];
    if (first) return interpolateScrollTop(currentTop, 0, first[sourceTopKey], 0, first[targetTopKey]);
  }

  if (nextIndex === -1) {
    const last = anchors[anchors.length - 1];
    if (last) {
      return interpolateScrollTop(currentTop, last[sourceTopKey], maxSourceTop, last[targetTopKey], maxTargetTop);
    }
  }

  const previous = anchors[nextIndex - 1];
  const next = anchors[nextIndex];
  if (!previous || !next) return proportionalTop(currentTop, maxSourceTop, maxTargetTop);

  return interpolateScrollTop(
    currentTop,
    previous[sourceTopKey],
    next[sourceTopKey],
    previous[targetTopKey],
    next[targetTopKey]
  );
}

function clampScrollTop(value: number, maxScrollTop: number): number {
  return Math.min(Math.max(value, 0), maxScrollTop);
}

function interpolateScrollTop(
  sourceTop: number,
  sourceStart: number,
  sourceEnd: number,
  targetStart: number,
  targetEnd: number
): number {
  const sourceDistance = sourceEnd - sourceStart;
  if (sourceDistance <= 0) return targetStart;

  const ratio = (sourceTop - sourceStart) / sourceDistance;
  return targetStart + ratio * (targetEnd - targetStart);
}
