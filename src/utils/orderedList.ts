/** Materialize list ordinals so numbering changes participate in text comparison. */
export function ensureOrderedListMarker(element: HTMLElement, counters: WeakMap<HTMLElement, number>): void {
  if (element.tagName.toUpperCase() !== 'LI') return;
  const parent = element.parentElement;
  if (!parent || parent.tagName.toUpperCase() !== 'OL') return;

  const value = readOrdinal(element, 'value') ?? counters.get(parent) ?? listStart(parent);
  counters.set(parent, value + (parent.hasAttribute('reversed') ? -1 : 1));
  if (hasOwnListNumber(element)) return;

  const marker = element.ownerDocument.createElement('span');
  marker.className = 'mammoth-list-number';
  marker.dataset.ddvSyntheticListNumber = 'true';
  marker.textContent = `${formatOrdinal(value, parent.getAttribute('type'))} `;
  element.style.listStyleType = 'none';
  element.insertBefore(marker, element.firstChild);
}

function hasOwnListNumber(element: HTMLElement): boolean {
  // Diff merging can move the marker inside an ins/del. A nested item's
  // marker still belongs to that item and must not suppress the outer one.
  return Array.from(
    element.querySelectorAll('[data-mammoth-list-number="true"], [data-ddv-synthetic-list-number="true"]')
  ).some((marker) => marker.closest('li') === element);
}

function readOrdinal(element: HTMLElement, attribute: 'start' | 'value'): number | undefined {
  const raw = element.getAttribute(attribute);
  if (raw === null) return;
  const value = Number.parseInt(raw, 10);
  return Number.isSafeInteger(value) ? value : undefined;
}

function listStart(parent: HTMLElement): number {
  const explicit = readOrdinal(parent, 'start');
  if (explicit !== undefined) return explicit;
  if (!parent.hasAttribute('reversed')) return 1;
  return Array.from(parent.children).filter((child) => child.tagName.toUpperCase() === 'LI').length;
}

function formatOrdinal(value: number, type: string | null): string {
  // CSS alphabetic and roman counters fall back to decimal outside their range.
  if (value <= 0) return `${value}.`;
  switch (type) {
    case 'A':
      return `${alphaMarker(value).toUpperCase()}.`;
    case 'a':
      return `${alphaMarker(value)}.`;
    case 'I':
      return `${romanMarker(value).toUpperCase()}.`;
    case 'i':
      return `${romanMarker(value)}.`;
    default:
      return `${value}.`;
  }
}

function alphaMarker(value: number): string {
  let marker = '';
  for (let current = value; current > 0; current = Math.floor(current / 26)) {
    current -= 1;
    marker = String.fromCharCode(97 + (current % 26)) + marker;
  }
  return marker;
}

function romanMarker(value: number): string {
  if (value > 3999) return String(value);
  const pairs: Array<[number, string]> = [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i']
  ];
  let current = value;
  let marker = '';
  for (const [amount, roman] of pairs) {
    while (current >= amount) {
      marker += roman;
      current -= amount;
    }
  }
  return marker;
}
