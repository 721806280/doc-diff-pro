import type { I18nMessages } from '@/i18n/messages';
import type { DiffChangeKind, DiffSummary } from '@/types/diff';
import type { DocumentPair } from '@/types/document';
import { documentCoverage } from './documentCoverage';

export const DIFF_KINDS = ['modified', 'inserted', 'deleted'] as const;

type ComparisonSummaryInput = {
  summary: DiffSummary;
  documents: DocumentPair;
  activeDiffCount: number;
  ignoredCount: number;
  filter: DiffChangeKind | null;
  locale: string;
  i18n: I18nMessages;
};

/** Shared labels for the result bar and export, derived from session data. */
export function formatComparisonSummary({
  summary,
  documents,
  activeDiffCount,
  ignoredCount,
  filter,
  locale,
  i18n
}: ComparisonSummaryInput) {
  const limited = Object.values(documents).some((document) => documentCoverage(document, i18n).limited);
  const totalCount = filter ? summary[filter] : summary.total;
  const similarity = new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 0,
    maximumFractionDigits: 1
  }).format(summary.similarity);
  const differenceCount =
    summary.total === 0
      ? limited
        ? i18n.diffNavigator.noDiffsWithinScope
        : i18n.diffNavigator.noDiffsTag
      : activeDiffCount === totalCount
        ? i18n.diffNavigator.differenceCount(totalCount)
        : i18n.diffNavigator.activeDifferenceCount(activeDiffCount, totalCount);
  const text = [
    `${i18n.diffNavigator.similarity} ${similarity}`,
    differenceCount,
    ...(summary.total > 0 ? DIFF_KINDS.map((kind) => `${i18n.diffNavigator[kind]} ${summary[kind]}`) : []),
    ...(summary.layoutNoiseFiltered > 0 ? [i18n.diffNavigator.layoutNoiseFiltered(summary.layoutNoiseFiltered)] : []),
    ...(ignoredCount > 0 ? [i18n.diffNavigator.ignoredDiffs(ignoredCount)] : [])
  ].join(' · ');
  return { limited, similarity, differenceCount, text };
}
