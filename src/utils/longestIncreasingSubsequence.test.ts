import { describe, expect, it } from 'vitest';
import { longestIncreasingSubsequence } from './longestIncreasingSubsequence';

describe('longestIncreasingSubsequence', () => {
  it('handles empty, strictly increasing, and strictly decreasing inputs', () => {
    expect(longestIncreasingSubsequence([], (value: number) => value)).toEqual([]);
    expect(longestIncreasingSubsequence([1, 2, 3, 4], (value) => value)).toEqual([1, 2, 3, 4]);
    expect(longestIncreasingSubsequence([4, 3, 2, 1], (value) => value)).toEqual([4]);
  });

  it('prefers the earliest occurrence when runs of equal length tie', () => {
    const items = [
      { id: 'a', value: 2 },
      { id: 'b', value: 1 },
      { id: 'c', value: 3 },
      { id: 'd', value: 3 }
    ];
    expect(longestIncreasingSubsequence(items, (item) => item.value).map((item) => item.id)).toEqual(['a', 'c']);
  });

  it('supports negative values', () => {
    expect(longestIncreasingSubsequence([-5, -1, -4, -3, -2], (value) => value)).toEqual([-5, -4, -3, -2]);
  });
});
