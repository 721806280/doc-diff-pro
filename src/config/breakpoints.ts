/**
 * Shared responsive viewport breakpoints used by TypeScript layout logic.
 * Keep in sync with the corresponding `@media (max-width: ...)` rules in `src/styles/`.
 */
export const BREAKPOINTS = {
  /** Matches `diff-action-popover.css` compact popover margin breakpoint. */
  popoverNarrow: 520,
  /** Matches `image-preview.css` stacked side-by-side preview breakpoint. */
  imagePreviewNarrow: 760
} as const;

export const IMAGE_PREVIEW_NARROW_QUERY = `(max-width: ${BREAKPOINTS.imagePreviewNarrow}px)`;
