import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { I18nMessages } from '@/i18n/messages';
import type { DiffActionPosition } from '@/types/diff';
import type { PlacementSize } from '@/utils/diffActionPlacement';
import styles from './DiffActionPopover.module.css';

export default function DiffActionPopover({
  open,
  position,
  label,
  ignored,
  similarCount,
  i18n,
  onIgnore,
  onRestore,
  onShowSimilar,
  onMeasure
}: {
  open: boolean;
  position: DiffActionPosition | null;
  label: string;
  ignored: boolean;
  similarCount: number;
  i18n: I18nMessages;
  onIgnore: () => void;
  onRestore: () => void;
  onShowSimilar: () => void;
  onMeasure?: (size: PlacementSize) => void;
}) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const report = useCallback(
    (element: HTMLDivElement | null) => {
      setNode(element);
      if (element) onMeasure?.({ width: element.offsetWidth, height: element.offsetHeight });
    },
    [onMeasure]
  );

  /**
   * The popover keeps the same node while the reviewer walks the differences,
   * yet its width changes with the label and the optional "similar" button, so
   * placement needs every resize — not just the first mount.
   */
  useEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => onMeasure?.({ width: node.offsetWidth, height: node.offsetHeight }));
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, onMeasure]);

  if (!open || !position) return null;
  const actionTitle = i18n.diffNavigator.shortcutTitle(
    ignored ? i18n.diffNavigator.unignoreHereTitle : i18n.diffNavigator.ignoreHereTitle,
    'I'
  );
  return createPortal(
    <div
      ref={report}
      role="group"
      aria-label={label}
      className={`diff-action-popover ${styles.popover} diff-action-popover--${position.side} ${position.side === 'above' ? styles.above : styles.below} ${ignored ? `ignored ${styles.ignored}` : ''}`}
      style={{ top: position.top, left: position.left, '--diff-action-arrow': `${position.arrow}px` } as CSSProperties}
    >
      <span className={`diff-action-popover__rail ${styles.rail}`} aria-hidden="true" />
      <span className={`diff-action-popover__label ${styles.label}`}>
        <span className={`diff-action-popover__label-dot ${styles.labelDot}`} aria-hidden="true" />
        {label}
      </span>
      <button
        type="button"
        className={`diff-action-popover__button ${styles.button} diff-action-popover__button--main ${styles.buttonMain}`}
        title={actionTitle}
        aria-label={actionTitle}
        aria-keyshortcuts="I"
        onClick={ignored ? onRestore : onIgnore}
      >
        <span className={`diff-action-popover__icon ${styles.icon}`} aria-hidden="true">
          {ignored ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12a8 8 0 0 1 13.7-5.7" />
              <path d="M20 4v5h-5" />
              <path d="M20 12a8 8 0 0 1-13.7 5.7" />
              <path d="M4 20v-5h5" />
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14" />
              <path d="M7 5l10 14" />
            </svg>
          )}
        </span>
        <span className={`diff-action-popover__button-text ${styles.buttonText}`}>
          {ignored ? i18n.diffNavigator.unignoreHere : i18n.diffNavigator.ignoreHere}
        </span>
      </button>
      {!ignored && similarCount > 0 && (
        <button
          type="button"
          className={`diff-action-popover__button ${styles.button} diff-action-popover__button--similar ${styles.buttonSimilar}`}
          title={i18n.diffNavigator.similarDiffsTitle(similarCount)}
          aria-label={i18n.diffNavigator.similarDiffsTitle(similarCount)}
          onClick={onShowSimilar}
        >
          <span className={`diff-action-popover__icon ${styles.icon}`} aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 8h8" />
              <path d="M8 16h8" />
              <path d="M5 5l14 14" />
            </svg>
          </span>
          <span className={`diff-action-popover__button-text ${styles.buttonText}`}>
            {i18n.diffNavigator.similarDiffsLabel}
          </span>
          <span className={`diff-action-popover__count ${styles.count}`}>{similarCount}</span>
        </button>
      )}
    </div>,
    document.body
  );
}
