import type { ReactNode } from 'react';
import type { I18nMessages } from '@/i18n/messages';
import type { OrientationAction, ResolvedImageView } from '@/utils/imageViewport';
import { createModuleClass } from '@/utils/moduleClass';
import styles from './ImagePreviewModal.module.css';

export const previewClass = createModuleClass(styles);

type ImagePreviewToolbarProps = {
  copy: I18nMessages['imagePreview'];
  canControl: boolean;
  canZoomIn: boolean;
  canZoomOut: boolean;
  actualSize: boolean;
  canRestore: boolean;
  canCompare: boolean;
  canToggleDifference: boolean;
  overlay: boolean;
  linked: boolean;
  canLink: boolean;
  activeView: ResolvedImageView;
  similarity: ReactNode;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleActualSize: () => void;
  onOrient: (action: OrientationAction) => void;
  onRestoreView: () => void;
  onToggleDifference: () => void;
  onFit: () => void;
  onToggleLink: () => void;
};

export function ImagePreviewToolbar({
  copy,
  canControl,
  canZoomIn,
  canZoomOut,
  actualSize,
  canRestore,
  canCompare,
  canToggleDifference,
  overlay,
  linked,
  canLink,
  activeView,
  similarity,
  onZoomIn,
  onZoomOut,
  onToggleActualSize,
  onOrient,
  onRestoreView,
  onToggleDifference,
  onFit,
  onToggleLink
}: ImagePreviewToolbarProps) {
  return (
    <footer className={previewClass('image-preview-footer')}>
      <div className={previewClass('image-preview-toolbar')} role="group" aria-label={copy.tools}>
        <div className={previewClass('image-preview-zoom')} role="group" aria-label={copy.zoom}>
          <button type="button" aria-label={copy.zoomIn} title={copy.zoomIn} disabled={!canZoomIn} onClick={onZoomIn}>
            <PreviewIcon name="zoomIn" />
          </button>
          <button
            type="button"
            aria-label={copy.zoomOut}
            title={copy.zoomOut}
            disabled={!canZoomOut}
            onClick={onZoomOut}
          >
            <PreviewIcon name="zoomOut" />
          </button>
          <button
            type="button"
            aria-label={copy.actualSize}
            title={copy.actualSizeHint}
            aria-keyshortcuts="1"
            aria-pressed={actualSize}
            disabled={!canControl}
            onClick={onToggleActualSize}
          >
            <PreviewIcon name="actualSize" />
          </button>
        </div>
        <div className={previewClass('image-preview-orientation')} role="group" aria-label={copy.orientation}>
          <button
            type="button"
            aria-label={copy.rotateLeft}
            title={copy.rotateLeft + ' (Shift+R)'}
            aria-keyshortcuts="Shift+R"
            disabled={!canControl}
            onClick={() => onOrient('left')}
          >
            <PreviewIcon name="rotateLeft" />
          </button>
          <button
            type="button"
            aria-label={copy.rotateRight}
            title={copy.rotateRight + ' (R)'}
            aria-keyshortcuts="R"
            disabled={!canControl}
            onClick={() => onOrient('right')}
          >
            <PreviewIcon name="rotateRight" />
          </button>
          <button
            type="button"
            aria-label={copy.flipHorizontal}
            title={copy.flipHorizontal + ' (H)'}
            aria-keyshortcuts="H"
            aria-pressed={activeView.flipX}
            disabled={!canControl}
            onClick={() => onOrient('horizontal')}
          >
            <PreviewIcon name="flipHorizontal" />
          </button>
          <button
            type="button"
            aria-label={copy.flipVertical}
            title={copy.flipVertical + ' (V)'}
            aria-keyshortcuts="V"
            aria-pressed={activeView.flipY}
            disabled={!canControl}
            onClick={() => onOrient('vertical')}
          >
            <PreviewIcon name="flipVertical" />
          </button>
          <button
            type="button"
            className={previewClass('image-preview-reset')}
            aria-label={copy.resetView}
            title={copy.resetHint + ' (Home)'}
            aria-keyshortcuts="Home"
            disabled={!canRestore}
            onClick={onRestoreView}
          >
            <PreviewIcon name="reset" />
          </button>
        </div>
        {canCompare && (
          <button
            type="button"
            aria-label={copy.difference}
            title={overlay ? copy.sideBySideHint : copy.differenceHint}
            aria-pressed={overlay}
            disabled={!canToggleDifference}
            onClick={onToggleDifference}
          >
            <PreviewIcon name={overlay ? 'columns' : 'difference'} />
          </button>
        )}
        <div className={previewClass('image-preview-actions')}>
          <button
            type="button"
            className={previewClass('image-preview-fit')}
            aria-label={copy.fit}
            title={copy.fit}
            aria-keyshortcuts="0"
            disabled={!canControl}
            onClick={onFit}
          >
            <PreviewIcon name="fit" />
          </button>
          {canCompare && !overlay && (
            <button
              type="button"
              className={previewClass('image-preview-link')}
              aria-label={copy.linkViews}
              aria-pressed={linked}
              title={linked ? copy.unlinkHint : copy.linkHint}
              disabled={!canLink}
              onClick={onToggleLink}
            >
              <PreviewIcon name={linked ? 'link' : 'unlink'} />
            </button>
          )}
        </div>
        {similarity}
      </div>
      <span className={previewClass('image-preview-sr-only')} id="image-preview-keyboard-help">
        {copy.keyboardHint}
      </span>
    </footer>
  );
}

const ICON_PATHS = {
  close: 'M6 6L18 18M18 6L6 18',
  zoomIn: 'M16.5 16.5L21 21M8 11H14M11 8V14',
  zoomOut: 'M16.5 16.5L21 21M8 11H14',
  actualSize:
    'M4 5H20A1 1 0 0 1 21 6V18A1 1 0 0 1 20 19H4A1 1 0 0 1 3 18V6A1 1 0 0 1 4 5ZM7 9L8.5 8V16M15.5 9L17 8V16M12 10V10.5M12 14V14.5',
  fit: 'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15',
  rotateLeft: 'M4 7V3M4 7H8M4 7A8 8 0 1 1 6 17',
  rotateRight: 'M20 7V3M20 7H16M20 7A8 8 0 1 0 18 17',
  flipHorizontal: 'M12 3V21M8 7L3 17H8V7ZM16 7L21 17H16V7Z',
  flipVertical: 'M3 12H21M7 8L17 3V8H7ZM7 16L17 21V16H7Z',
  reset: 'M4 12A8 8 0 0 1 18.5 7.5M19 4V8H15M20 12A8 8 0 0 1 5.5 16.5M5 20V16H9',
  link: 'M9 15L15 9M7 12L5 14A3.5 3.5 0 0 0 10 19L12 17M17 12L19 10A3.5 3.5 0 0 0 14 5L12 7',
  unlink: 'M7 12L5 14A3.5 3.5 0 0 0 10 19L12 17M17 12L19 10A3.5 3.5 0 0 0 14 5L12 7M4 4L20 20',
  columns: 'M3 5H21V19H3V5ZM12 5V19',
  difference: 'M4 8H16V20H4V8ZM8 8V4H20V16H16',
  image: 'M3 5H21V19H3V5ZM4 16L9 11L13 15L16 12L20 16M15.5 9H15.51'
};

export function PreviewIcon({ name }: { name: keyof typeof ICON_PATHS }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {(name === 'zoomIn' || name === 'zoomOut') && <circle cx="11" cy="11" r="7.5" />}
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
