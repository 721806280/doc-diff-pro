const MAX_FILE_NAME_BYTES = 200;
const SEPARATOR = '_vs_';
const ELLIPSIS = '…';
const encoder = new TextEncoder();

/** Name both documents and keep a sortable local timestamp from export start. */
export function createComparisonPdfFileName(
  original: string,
  revised: string,
  label: string,
  exportedAt = new Date()
): string {
  const left = documentStem(original) || 'A';
  const right = documentStem(revised) || 'B';
  const suffix = `_${label}_${timestamp(exportedAt)}.pdf`;
  const available = MAX_FILE_NAME_BYTES - byteLength(suffix);
  if (left === right) return truncateStem(left, available) + suffix;

  // Reuse the shorter name's spare space while reserving the label and time.
  const nameBudget = available - byteLength(SEPARATOR);
  let leftBudget = Math.min(byteLength(left), Math.floor(nameBudget / 2));
  const rightBudget = Math.min(byteLength(right), nameBudget - leftBudget);
  leftBudget = Math.min(byteLength(left), nameBudget - rightBudget);
  return truncateStem(left, leftBudget) + SEPARATOR + truncateStem(right, rightBudget) + suffix;
}

function documentStem(name: string): string {
  return name
    .normalize('NFC')
    .trim()
    .replace(/\.docx$/i, '')
    .replace(/[\p{Cc}<>:"/\\|?*]+/gu, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[-. ]+|[-. ]+$/g, '');
}

function byteLength(value: string): number {
  return encoder.encode(value).length;
}

/** Keep the title's beginning and its version suffix without splitting code points. */
function truncateStem(value: string, budget: number): string {
  if (byteLength(value) <= budget) return value;
  const characters = Array.from(value);
  const tailBudget = Math.min(24, Math.floor(budget / 3));
  let tail = '';
  let tailBytes = 0;
  for (let index = characters.length - 1; index >= 0; index--) {
    const character = characters[index]!;
    const size = byteLength(character);
    if (tailBytes + size > tailBudget) break;
    tail = character + tail;
    tailBytes += size;
  }
  const headBudget = budget - byteLength(ELLIPSIS) - tailBytes;
  let head = '';
  let headBytes = 0;
  for (const character of characters) {
    const size = byteLength(character);
    if (headBytes + size > headBudget) break;
    head += character;
    headBytes += size;
  }
  return head + ELLIPSIS + tail;
}

function timestamp(date: Date): string {
  const pad = (value: number, width = 2) => String(value).padStart(width, '0');
  return `${pad(date.getFullYear(), 4)}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}-${pad(date.getMilliseconds(), 3)}`;
}
