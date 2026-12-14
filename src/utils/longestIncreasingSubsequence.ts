/**
 * Longest strictly increasing subsequence in O(n log n) time.
 *
 * Scans backwards to compute the longest increasing run starting at each item,
 * then recovers forwards so ties prefer the earliest occurrence in `items`.
 */
export function longestIncreasingSubsequence<T>(items: readonly T[], valueOf: (item: T) => number): T[] {
  if (items.length === 0) return [];

  const lengths = new Uint32Array(items.length);
  const tails: number[] = [];
  for (let index = items.length - 1; index >= 0; index--) {
    const negated = -valueOf(items[index]!);
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (tails[middle]! < negated) low = middle + 1;
      else high = middle;
    }
    tails[low] = negated;
    lengths[index] = low + 1;
  }

  const selected: T[] = [];
  let remaining = tails.length;
  let previous = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < items.length && remaining > 0; index++) {
    const item = items[index]!;
    const value = valueOf(item);
    if (value > previous && lengths[index]! >= remaining) {
      selected.push(item);
      previous = value;
      remaining--;
    }
  }
  return selected;
}
