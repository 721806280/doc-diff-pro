import { useImperativeHandle, type Ref, type RefObject } from 'react';
import DiffActionPopover from '@/components/DiffActionPopover';
import { useDiffActionPosition } from '@/hooks/useDiffActionPosition';
import type { I18nMessages } from '@/i18n/messages';
import type { PaneSide } from '@/types/document';
import type { DiffElementIndex } from '@/utils/diffElementIndex';

export type DiffActionOverlayHandle = {
  schedule: () => void;
  clear: () => void;
};

type DiffActionOverlayProps = {
  ref?: Ref<DiffActionOverlayHandle>;
  currentDiff: number;
  enabled: boolean;
  hasComparisonResult: boolean;
  indexVersion: number;
  mobilePane: PaneSide;
  settingsOpen: boolean;
  diffIndex: RefObject<DiffElementIndex>;
  preferredElement: RefObject<HTMLElement | null>;
  label: string;
  ignored: boolean;
  similarCount: number;
  i18n: I18nMessages;
  onIgnore: () => void;
  onRestore: () => void;
  onShowSimilar: () => void;
};

/**
 * Isolates per-frame popover placement state from App so scrolling only
 * re-renders this overlay instead of the entire application tree.
 */
export default function DiffActionOverlay({
  ref,
  currentDiff,
  enabled,
  hasComparisonResult,
  indexVersion,
  mobilePane,
  settingsOpen,
  diffIndex,
  preferredElement,
  label,
  ignored,
  similarCount,
  i18n,
  onIgnore,
  onRestore,
  onShowSimilar
}: DiffActionOverlayProps) {
  const { position, schedule, measure, clear } = useDiffActionPosition({
    currentDiff,
    enabled,
    hasComparisonResult,
    indexVersion,
    mobilePane,
    settingsOpen,
    diffIndex,
    preferredElement
  });

  useImperativeHandle(ref, () => ({ schedule, clear }), [clear, schedule]);

  return (
    <DiffActionPopover
      open={enabled && currentDiff > 0}
      position={position}
      label={label}
      ignored={ignored}
      similarCount={similarCount}
      i18n={i18n}
      onIgnore={onIgnore}
      onRestore={onRestore}
      onShowSimilar={onShowSimilar}
      onMeasure={measure}
    />
  );
}
