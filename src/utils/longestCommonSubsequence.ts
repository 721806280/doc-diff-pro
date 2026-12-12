/**
 * Length of the longest common subsequence, counted in UTF-16 code units.
 *
 * Shared by paragraph, table and difference matching. One rolling row is
 * sized to the shorter string; the saved diagonal retains the previous row's
 * value before that cell is overwritten.
 */
export function longestCommonSubsequenceLength(left: string, right: string): number {
  if (left === right) return left.length;
  // Equal ends belong to an optimal subsequence. Remove them before allocating
  // the quadratic search, so small edits in long table cells stay cheap.
  let prefix = 0;
  const limit = Math.min(left.length, right.length);
  while (prefix < limit && left.charCodeAt(prefix) === right.charCodeAt(prefix)) prefix++;
  let leftEnd = left.length;
  let rightEnd = right.length;
  while (leftEnd > prefix && rightEnd > prefix && left.charCodeAt(leftEnd - 1) === right.charCodeAt(rightEnd - 1)) {
    leftEnd--;
    rightEnd--;
  }
  const shared = prefix + left.length - leftEnd;
  left = left.slice(prefix, leftEnd);
  right = right.slice(prefix, rightEnd);
  if (left.length < right.length) [left, right] = [right, left];
  if (right.length === 0) return shared;

  const row = new Uint32Array(right.length + 1);
  for (let leftIndex = 0; leftIndex < left.length; leftIndex++) {
    const character = left.charCodeAt(leftIndex);
    let diagonal = 0;
    for (let rightIndex = 0; rightIndex < right.length; rightIndex++) {
      const above = row[rightIndex + 1]!;
      row[rightIndex + 1] =
        character === right.charCodeAt(rightIndex) ? diagonal + 1 : Math.max(above, row[rightIndex]!);
      diagonal = above;
    }
  }

  return shared + row[right.length]!;
}
