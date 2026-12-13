import { memo, useEffect, useState } from 'react';
import { useI18n } from '@/i18n';
import type { DiffChangeKind, DiffSummary, IgnoredDiffItem } from '@/types/diff';
import { IgnoredDiffModal, LayoutNoiseModal } from '@/components/ReviewModals';
import type { DocumentPair } from '@/types/document';
import { getReviewNavigationModifier } from '@/utils/diffReview';
import { DIFF_KINDS, formatComparisonSummary } from '@/utils/comparisonSummary';
import styles from './DiffNavigator.module.css';

function navClass(...names: Array<string | false | null | undefined>): string {
  return names
    .filter((name): name is string => Boolean(name))
    .map((name) => (styles[name] ? `${name} ${styles[name]}` : name))
    .join(' ');
}

type DiffNavigatorProps = {
  summary: DiffSummary;
  documents: DocumentPair;
  activeDiffCount: number;
  activeDiffIndex: number;
  diffKindFilter: DiffChangeKind | null;
  onChangeDiffKind: (kind: DiffChangeKind | null) => void;
  ignoredDiffs: IgnoredDiffItem[];
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onLocateIgnored: (id: string) => void;
  onRestoreIgnored: (id: string) => void;
  onRestoreAllIgnored: () => void;
  canExportPdf: boolean;
  preparingPdf: boolean;
  onExportPdf: () => void;
};

/**
 * Memoized so unrelated app state updates do not re-render the navigator.
 */
export default memo(function DiffNavigator({
  summary,
  documents,
  activeDiffCount,
  activeDiffIndex,
  diffKindFilter,
  onChangeDiffKind,
  ignoredDiffs,
  canPrevious,
  canNext,
  onPrevious,
  onNext,
  onLocateIgnored,
  onRestoreIgnored,
  onRestoreAllIgnored,
  canExportPdf,
  preparingPdf,
  onExportPdf
}: DiffNavigatorProps) {
  const { locale, messages: i18n } = useI18n();
  const [ignoredOpen, setIgnoredOpen] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const ignoredCount = ignoredDiffs.length;
  const { limited, similarity, differenceCount } = formatComparisonSummary({
    summary,
    documents,
    activeDiffCount,
    ignoredCount,
    filter: diffKindFilter,
    locale,
    i18n
  });
  const progressPercent = activeDiffCount > 0 ? Math.round((activeDiffIndex / activeDiffCount) * 100) : 0;
  const navigationModifier = getReviewNavigationModifier();
  useEffect(() => {
    if (ignoredCount === 0) setIgnoredOpen(false);
  }, [ignoredCount]);
  useEffect(() => {
    if (summary.layoutNoiseFiltered === 0) setLayoutOpen(false);
  }, [summary.layoutNoiseFiltered]);

  const exportButton = (
    <button
      type="button"
      className={navClass('btn-action-nav', 'navigator-export')}
      title={i18n.diffNavigator.exportPdfHint}
      aria-label={preparingPdf ? i18n.diffNavigator.preparingPdf : undefined}
      aria-busy={preparingPdf}
      disabled={!canExportPdf || preparingPdf}
      onClick={onExportPdf}
    >
      <span className={navClass('btn-action-nav__icon')} aria-hidden="true">
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3v12m-5-5 5 5 5-5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
        </svg>
      </span>
      <span className={navClass('btn-action-nav__label')}>{i18n.diffNavigator.exportPdf}</span>
    </button>
  );

  return (
    <>
      <div className={navClass('floating-navigator', summary.total === 0 && 'floating-navigator--no-diffs')}>
        <div className={navClass('navigator-summary')}>
          <div className={navClass('summary-strip')}>
            <span className={navClass('summary-chip', 'similarity')} title={i18n.diffNavigator.similarityTitle}>
              {i18n.diffNavigator.similarity} <strong>{similarity}</strong>
            </span>
            <span
              className={navClass(
                'summary-chip',
                'total',
                summary.total === 0 ? (limited ? 'limited' : 'clean') : activeDiffCount === 0 ? 'muted' : 'alert'
              )}
            >
              {differenceCount}
            </span>
            {summary.total > 0 &&
              DIFF_KINDS.map((kind) => {
                const selected = diffKindFilter === kind;
                const label = i18n.diffNavigator[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    className={navClass('summary-chip', 'kind-filter', kind)}
                    aria-pressed={selected}
                    disabled={summary[kind] === 0}
                    title={selected ? i18n.diffNavigator.clearFilterTitle : i18n.diffNavigator.filterByKindTitle(label)}
                    onClick={() => onChangeDiffKind(kind)}
                  >
                    {label} <strong>{summary[kind]}</strong>
                  </button>
                );
              })}
            {summary.layoutNoiseFiltered > 0 && (
              <button
                type="button"
                className={navClass('summary-chip', 'layout-noise', layoutOpen && 'active')}
                title={i18n.diffNavigator.layoutNoiseTitle}
                aria-expanded={layoutOpen}
                aria-haspopup="dialog"
                onClick={() => setLayoutOpen((value) => !value)}
              >
                <span>{i18n.diffNavigator.layoutNoiseFiltered(summary.layoutNoiseFiltered)}</span>
                <svg
                  className={navClass('summary-chip__chevron')}
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            )}
            {ignoredCount > 0 && (
              <button
                type="button"
                className={navClass('summary-chip', 'ignored', ignoredOpen && 'active')}
                title={i18n.diffNavigator.ignoredDetailsTitle}
                aria-expanded={ignoredOpen}
                aria-haspopup="dialog"
                onClick={() => setIgnoredOpen((value) => !value)}
              >
                <span>{i18n.diffNavigator.ignoredDiffs(ignoredCount)}</span>
                <svg
                  className={navClass('summary-chip__chevron')}
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {summary.total > 0 && activeDiffCount > 0 ? (
          <div className={navClass('navigator-controls')}>
            <div
              className={navClass('diff-progress')}
              role="progressbar"
              aria-label={i18n.diffNavigator.currentPositionAria(activeDiffIndex, activeDiffCount)}
              aria-valuemin={activeDiffIndex > 0 ? 1 : 0}
              aria-valuemax={activeDiffCount}
              aria-valuenow={activeDiffIndex}
            >
              <div className={navClass('diff-progress-meta')}>
                <span className={navClass('diff-progress-index')}>
                  <span className={navClass('diff-progress-label')}>{i18n.diffNavigator.difference}</span>
                  <span className={navClass('diff-progress-count')}>
                    {activeDiffIndex}
                    <span className={navClass('slash')}>/</span>
                    {activeDiffCount}
                  </span>
                </span>
                <strong>{progressPercent}%</strong>
              </div>
              <div className={navClass('diff-progress-track')}>
                <div className={navClass('diff-progress-bar')} style={{ width: `${progressPercent}%` }} />
              </div>
            </div>
            <div className={navClass('nav-triggers')}>
              <button
                className={navClass('btn-action-nav', 'btn-action-nav--previous')}
                title={i18n.diffNavigator.shortcutTitle(i18n.diffNavigator.previous, `${navigationModifier} + ↑`)}
                aria-keyshortcuts="Alt+ArrowUp"
                onClick={onPrevious}
                disabled={!canPrevious}
              >
                <span className={navClass('btn-action-nav__icon')} aria-hidden="true">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                </span>
                <span className={navClass('btn-action-nav__label')}>{i18n.diffNavigator.previous}</span>
              </button>
              <button
                className={navClass('btn-action-nav', 'btn-action-nav--next')}
                title={i18n.diffNavigator.shortcutTitle(i18n.diffNavigator.next, `${navigationModifier} + ↓`)}
                aria-keyshortcuts="Alt+ArrowDown"
                onClick={onNext}
                disabled={!canNext}
              >
                <span className={navClass('btn-action-nav__label')}>{i18n.diffNavigator.next}</span>
                <span className={navClass('btn-action-nav__icon')} aria-hidden="true">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </span>
              </button>
              {exportButton}
            </div>
          </div>
        ) : (
          <div className={navClass('navigator-idle-actions')}>
            {summary.total > 0 && (
              <div className={navClass('ignored-empty')}>
                <span>
                  {diffKindFilter ? i18n.diffNavigator.allFilteredDiffsIgnored : i18n.diffNavigator.allDiffsIgnored}
                </span>
                <button type="button" onClick={diffKindFilter ? () => onChangeDiffKind(null) : onRestoreAllIgnored}>
                  {diffKindFilter ? i18n.diffNavigator.showAllDiffs : i18n.diffNavigator.restoreIgnored}
                </button>
              </div>
            )}
            {exportButton}
          </div>
        )}
      </div>

      <IgnoredDiffModal
        open={ignoredOpen}
        items={ignoredDiffs}
        onClose={() => setIgnoredOpen(false)}
        onLocate={(id) => {
          onLocateIgnored(id);
          setIgnoredOpen(false);
        }}
        onRestore={onRestoreIgnored}
        onRestoreAll={() => {
          onRestoreAllIgnored();
          setIgnoredOpen(false);
        }}
      />
      <LayoutNoiseModal
        open={layoutOpen}
        total={summary.layoutNoiseFiltered}
        items={summary.layoutNoiseItems}
        onClose={() => setLayoutOpen(false)}
      />
    </>
  );
});
