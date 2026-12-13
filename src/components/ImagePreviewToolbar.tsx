import type { ReactNode } from 'react';
import type { I18nMessages } from '@/i18n/messages';
import type { OrientationAction, ResolvedImageView } from '@/utils/imageViewport';
import styles from './ImagePreviewModal.module.css';

export function previewClass(...names: Array<string | false | null | undefined>): string {
  return names
    .filter((name): name is string => Boolean(name))
    .map((name) => (styles[name] ? `${name} ${styles[name]}` : name))
    .join(' ');
}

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

// Toolbar glyphs from the supplied Fancyapps UI Panzoom reference: fancyapps.com/license.
const ICON_PATHS = {
  close: 'M6 6l12 12M6 18L18 6',
  zoomIn: 'm21 21-4.35-4.35M8 11h6M11 8v6',
  zoomOut: 'm21 21-4.35-4.35M8 11h6',
  actualSize:
    'M3.51 3.07c5.74.02 11.48-.02 17.22.02 1.37.1 2.34 1.64 2.18 3.13 0 4.08.02 8.16 0 12.23-.1 1.54-1.47 2.64-2.79 2.46-5.61-.01-11.24.02-16.86-.01-1.36-.12-2.33-1.65-2.17-3.14 0-4.07-.02-8.16 0-12.23.1-1.36 1.22-2.48 2.42-2.46Z M5.65 8.54h1.49v6.92m8.94-6.92h1.49v6.92M11.5 9.4v.02m0 5.18v0',
  fit: 'M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5',
  rotateLeft:
    'M15 4.55a8 8 0 0 0-6 14.9M9 15v5H4M18.37 7.16v.01M13 19.94v.01M16.84 18.37v.01M19.37 15.1v.01M19.94 11v.01',
  rotateRight: 'M9 4.55a8 8 0 0 1 6 14.9M15 15v5h5M5.63 7.16v.01M4.06 11v.01M4.63 15.1v.01M7.16 18.37v.01M11 19.94v.01',
  flipHorizontal: 'M12 3v18M16 7v10h5L16 7M8 7v10H3L8 7',
  flipVertical: 'M3 12h18M7 16h10L7 21v-5M7 8h10L7 3v5',
  reset: 'M20 11A8.1 8.1 0 0 0 4.5 9M4 5v4h4M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4',
  similarity: 'M14 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm8 0a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  unlink: 'M8 3v3M3 8h3M16 18v3M18 16h3M10 8l3-3a4 4 0 0 1 6 6l-3 3M14 16l-3 3a4 4 0 0 1-6-6l3-3',
  columns: 'M3 4h18v16H3zM12 4v16',
  difference: 'M4 8h12v12H4zM8 4h12v12h-4M8 4v4M20 12v4',
  image: 'M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M15 8h.01'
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
