import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent
} from 'react';
import { createPortal } from 'react-dom';
import { ImagePreviewToolbar, previewClass, PreviewIcon } from '@/components/ImagePreviewToolbar';
import { IMAGE_PREVIEW_NARROW_QUERY } from '@/config/breakpoints';
import { useDialog } from '@/hooks/useDialog';
import { useImageDifference } from '@/hooks/useImageDifference';
import { useImagePreviewViews } from '@/hooks/useImagePreviewViews';
import { useLatestRef } from '@/hooks/useLatestRef';
import { useI18n } from '@/i18n';
import type { PaneSide } from '@/types/document';
import type { ImagePreview } from '@/utils/imagePreview';
import { imageAspectMatches, imageDifferenceRenderSize } from '@/utils/imageDifference';
import {
  EMPTY_IMAGE_SIZE,
  FIT_IMAGE_VIEW,
  MAX_IMAGE_SCALE,
  fitScale,
  linkImageViews,
  orientedSize,
  orientImageViews,
  panImageViews,
  resolveView,
  zoomImageViews,
  type ImagePoint,
  type ImageSize,
  type OrientationAction,
  type ResolvedImageView
} from '@/utils/imageViewport';

const SIDES: PaneSide[] = ['A', 'B'];

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export default function ImagePreviewModal({
  preview,
  fileNames,
  onClose
}: {
  preview: ImagePreview;
  fileNames: Record<PaneSide, string>;
  onClose: () => void;
}) {
  const { locale, messages: i18n } = useI18n();
  const copy = i18n.imagePreview;
  const panel = useRef<HTMLElement>(null);
  const canvases = useRef<Record<PaneSide, HTMLDivElement | null>>({ A: null, B: null });
  const differenceCanvas = useRef<HTMLCanvasElement | null>(null);
  const pointers = useRef(new Map<number, ImagePoint & { side: PaneSide }>());
  const [images, setImages] = useState(preview.images);
  const [loadState, setLoadState] = useState<Record<PaneSide, 'loading' | 'ready' | 'error'>>({
    A: 'loading',
    B: 'loading'
  });
  const [sizes, setSizes] = useState<Record<PaneSide, ImageSize>>({ A: EMPTY_IMAGE_SIZE, B: EMPTY_IMAGE_SIZE });
  const {
    views,
    setViews,
    differenceViews,
    setDifferenceViews,
    resetDifferenceViews,
    zoomFeedback,
    clearZoomFeedback
  } = useImagePreviewViews();
  const [selectedSide, setActive] = useState(preview.side);
  const [linked, setLinked] = useState(true);
  const [differenceMode, setDifferenceMode] = useState(
    () => preview.compared && preview.kind === 'revised' && SIDES.every((side) => Boolean(preview.images[side]?.src))
  );
  const [differenceLayer, setDifferenceLayer] = useState<'diff' | 'A' | 'B'>('diff');
  const [peekingOriginal, setPeekingOriginal] = useState(false);
  const [dragging, setDragging] = useState<PaneSide | null>(null);
  const [narrow, setNarrow] = useState(() => window.matchMedia?.(IMAGE_PREVIEW_NARROW_QUERY).matches ?? false);
  const [viewport, setViewport] = useState<ImageSize>(() => ({
    width: window.innerWidth,
    height: window.innerHeight
  }));
  const canCompare =
    preview.compared &&
    preview.kind === 'revised' &&
    SIDES.every((side) => Boolean(images[side]?.src) && loadState[side] !== 'error');
  const otherSide = selectedSide === 'A' ? 'B' : 'A';
  const singleSide =
    images[selectedSide]?.src && loadState[selectedSide] !== 'error'
      ? selectedSide
      : images[otherSide]?.src && loadState[otherSide] !== 'error'
        ? otherSide
        : selectedSide;
  const overlay = canCompare && differenceMode;
  const imageA = images.A;
  const imageB = images.B;
  const bothDimensionsKnown = Boolean(imageA?.width && imageA.height && imageB?.width && imageB.height);
  const reference = useMemo(
    () => ({
      width: Math.max(imageA?.width ?? 0, imageB?.width ?? 0),
      height: Math.max(imageA?.height ?? 0, imageB?.height ?? 0)
    }),
    [imageA?.width, imageA?.height, imageB?.width, imageB?.height]
  );
  const rawDifferenceState = useImageDifference(
    overlay && bothDimensionsKnown,
    differenceCanvas,
    imageA?.src ?? '',
    imageB?.src ?? '',
    reference
  );
  const differenceState = overlay && !bothDimensionsKnown ? 'loading' : rawDifferenceState;
  const active = overlay ? 'B' : canCompare ? selectedSide : singleSide;
  const sides: PaneSide[] = overlay ? ['B'] : canCompare ? SIDES : [singleSide];
  const controlsSide = canCompare && !overlay ? (narrow ? 'A' : 'B') : active;
  const canLink = canCompare && !overlay && SIDES.every((side) => loadState[side] === 'ready');
  const canControl = Boolean(images[active]?.src) && imageReady(active);
  const renderImage = (side: PaneSide): ImageSize => (overlay ? reference : (images[side] ?? EMPTY_IMAGE_SIZE));
  const viewportImages: Record<PaneSide, ImageSize | null> = overlay ? { A: reference, B: reference } : images;
  const viewportContext = { images: viewportImages, sizes, linked: linked && canLink };
  const currentViews = overlay ? differenceViews : views;
  const updateViews = overlay ? setDifferenceViews : setViews;
  const activeView = resolveView(currentViews[active], renderImage(active), sizes[active]);
  const actualSize = canControl && currentViews[active].scale !== null && Math.abs(activeView.scale - 1) < 0.001;
  const canRestore =
    canControl &&
    (linked && canLink ? SIDES : [active]).some((side) => {
      const view = currentViews[side];
      return view.scale !== null || view.x !== 0.5 || view.y !== 0.5 || view.rotation !== 0 || view.flipX || view.flipY;
    });

  function imageReady(side: PaneSide): boolean {
    return overlay ? differenceState === 'ready' : loadState[side] === 'ready';
  }

  useEffect(() => {
    if (!overlay || bothDimensionsKnown) return;
    let cancelled = false;
    const pending: HTMLImageElement[] = [];
    for (const [side, source] of [
      ['A', imageA],
      ['B', imageB]
    ] as const) {
      if (!source?.src || (source.width > 0 && source.height > 0)) continue;
      const probe = new Image();
      probe.onload = () => {
        if (cancelled) return;
        if (!probe.naturalWidth || !probe.naturalHeight) {
          setLoadState((previous) => ({ ...previous, [side]: 'error' }));
          return;
        }
        setImages((previous) => ({
          ...previous,
          [side]: { ...previous[side]!, width: probe.naturalWidth, height: probe.naturalHeight }
        }));
        setLoadState((previous) => ({ ...previous, [side]: 'ready' }));
      };
      probe.onerror = () => {
        if (cancelled) return;
        setLoadState((previous) => ({ ...previous, [side]: 'error' }));
      };
      probe.src = source.src;
      pending.push(probe);
    }
    return () => {
      cancelled = true;
      for (const probe of pending) {
        probe.onload = null;
        probe.onerror = null;
        probe.src = '';
      }
    };
  }, [overlay, bothDimensionsKnown, imageA, imageB]);

  function toggleDifference(): void {
    pointers.current.clear();
    setDragging(null);
    clearZoomFeedback();
    setDifferenceLayer('diff');
    setPeekingOriginal(false);
    if (!overlay) {
      resetDifferenceViews();
    }
    setDifferenceMode(!overlay);
  }

  useEffect(() => {
    if (!overlay || differenceState !== 'ready') return;
    canvases.current.B?.focus({ preventScroll: true });
  }, [overlay, differenceState]);

  useEffect(() => {
    if (!peekingOriginal) return;
    const release = () => setPeekingOriginal(false);
    window.addEventListener('blur', release);
    return () => window.removeEventListener('blur', release);
  }, [peekingOriginal]);

  useDialog(true, panel, onClose);

  useEffect(() => {
    const query = window.matchMedia?.(IMAGE_PREVIEW_NARROW_QUERY);
    if (!query) return;
    const change = () => setNarrow(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    const measure = () => {
      setSizes((previous) => {
        const next = { ...previous };
        let changed = false;
        for (const side of SIDES) {
          const canvas = canvases.current[side];
          const size =
            canvas?.clientWidth && canvas.clientHeight
              ? { width: canvas.clientWidth, height: canvas.clientHeight }
              : null;
          if (!size || (size.width === previous[side].width && size.height === previous[side].height)) continue;
          next[side] = size;
          changed = true;
        }
        return changed ? next : previous;
      });
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    for (const canvas of Object.values(canvases.current)) {
      if (canvas) observer?.observe(canvas);
    }
    const handleResize = () => {
      setViewport((previous) =>
        previous.width === window.innerWidth && previous.height === window.innerHeight
          ? previous
          : { width: window.innerWidth, height: window.innerHeight }
      );
      measure();
    };
    measure();
    window.addEventListener('resize', handleResize);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [canCompare, singleSide, overlay]);

  function zoom(side: PaneSide, factor: number, anchor?: ImagePoint): void {
    if (!imageReady(side)) return;
    if (!overlay) setActive(side);
    const bounds = canvases.current[side]?.getBoundingClientRect();
    const offset = {
      x: anchor && bounds ? anchor.x - bounds.left - bounds.width / 2 : 0,
      y: anchor && bounds ? anchor.y - bounds.top - bounds.height / 2 : 0
    };
    updateViews((previous) => zoomImageViews(previous, viewportContext, side, factor, offset), side);
  }

  function pan(side: PaneSide, dx: number, dy: number): void {
    if (!imageReady(side)) return;
    updateViews((previous) => panImageViews(previous, viewportContext, side, { x: dx, y: dy }));
  }

  function resetView(scale: number | null, side = active): void {
    if (!overlay) setActive(side);
    updateViews((previous) => {
      const next = { ...previous };
      for (const target of linked && canLink ? SIDES : [side]) {
        next[target] = { ...previous[target], scale, x: 0.5, y: 0.5 };
      }
      return next;
    }, side);
  }

  function restoreView(side = active): void {
    if (!overlay) setActive(side);
    updateViews((previous) =>
      linked && canLink ? { A: FIT_IMAGE_VIEW, B: FIT_IMAGE_VIEW } : { ...previous, [side]: FIT_IMAGE_VIEW }
    );
  }

  function orient(side: PaneSide, action: OrientationAction): void {
    if (!imageReady(side)) return;
    if (!overlay) setActive(side);
    updateViews((previous) => orientImageViews(previous, viewportContext, side, action));
  }

  function toggleLink(): void {
    if (!linked) {
      setViews((previous) => linkImageViews(previous, viewportContext, active));
    }
    setLinked(!linked);
  }

  const zoomRef = useLatestRef(zoom);
  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      const canvas =
        event.target instanceof Element ? event.target.closest<HTMLElement>('.image-preview-canvas') : null;
      const side = canvas?.dataset.side;
      if (!canvas || (side !== 'A' && side !== 'B')) return;
      event.preventDefault();
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
      zoomRef.current(side, Math.exp(-clamp(event.deltaY * units, -160, 160) * 0.003), {
        x: event.clientX,
        y: event.clientY
      });
    };
    // React's delegated wheel listener is passive; zoom must not scroll the document behind the dialog.
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [zoomRef]);

  function startPointer(event: ReactPointerEvent<HTMLDivElement>, side: PaneSide): void {
    if (event.button !== 0 || !imageReady(side)) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { side, x: event.clientX, y: event.clientY });
    if (!overlay) setActive(side);
    setDragging(side);
  }

  function movePointer(event: ReactPointerEvent<HTMLDivElement>, side: PaneSide): void {
    if (!pointers.current.has(event.pointerId)) return;
    const before = Array.from(pointers.current.values()).filter((point) => point.side === side);
    const previous = pointers.current.get(event.pointerId)!;
    pointers.current.set(event.pointerId, { side, x: event.clientX, y: event.clientY });
    const after = Array.from(pointers.current.values()).filter((point) => point.side === side);
    if (before.length >= 2 && after.length >= 2) {
      const a = before[0]!;
      const b = before[1]!;
      const c = after[0]!;
      const d = after[1]!;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > 0) {
        zoom(side, Math.hypot(c.x - d.x, c.y - d.y) / distance, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        pan(side, (c.x + d.x - a.x - b.x) / 2, (c.y + d.y - a.y - b.y) / 2);
      }
    } else {
      pan(side, event.clientX - previous.x, event.clientY - previous.y);
    }
  }

  function endPointer(event: ReactPointerEvent<HTMLDivElement>): void {
    pointers.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (pointers.current.size === 0) setDragging(null);
  }

  function loaded(side: PaneSide, image: HTMLImageElement): void {
    setImages((previous) => ({
      ...previous,
      [side]: { ...previous[side]!, width: image.naturalWidth, height: image.naturalHeight }
    }));
    setLoadState((previous) => ({ ...previous, [side]: 'ready' }));
  }

  function emptyMessage(side: PaneSide): string {
    if (images[side]) return images[side].src ? copy.loadError : copy.unavailable;
    return preview.kind === 'inserted' || preview.kind === 'deleted' ? copy.missing[side] : copy.unmatched;
  }

  const counterpartSide = active === 'A' ? 'B' : 'A';
  const unavailableNotice =
    preview.compared &&
    !canCompare &&
    images[counterpartSide] &&
    (!images[counterpartSide].src || loadState[counterpartSide] === 'error')
      ? copy.counterpartUnavailable[counterpartSide]
      : null;

  const output = imageDifferenceRenderSize(reference);
  const proportionalOverlay = Boolean(images.A && images.B && imageAspectMatches(images.A, images.B));
  const activeLayer: 'diff' | PaneSide =
    overlay && differenceState === 'ready' ? (peekingOriginal ? 'A' : differenceLayer) : 'diff';
  const differentDimensions =
    images.A && images.B && (images.A.width !== images.B.width || images.A.height !== images.B.height);
  const differenceNotice = overlay
    ? [
        differentDimensions ? (proportionalOverlay ? copy.scaledComparison : copy.differentDimensions) : null,
        output.width < reference.width || output.height < reference.height ? copy.reducedResolution : null
      ]
        .filter(Boolean)
        .join(' ')
    : null;
  const notice = unavailableNotice || differenceNotice;

  const sideBySide = canCompare && !overlay;
  const visibleImages = sides.map(renderImage);
  const imageWidth = Math.max(0, ...visibleImages.map((image) => image?.width ?? 0));
  const imageHeight = Math.max(0, ...visibleImages.map((image) => image?.height ?? 0));
  const overlayPadding = narrow ? 20 : 48;
  const chromeHeight = (narrow ? 155 : 108) + (overlay ? (narrow ? 32 : 36) : 0) + (notice ? 36 : 0);
  const maxWidthCap = canCompare ? 1320 : 1120;
  const maxPanelWidth = Math.max(300, Math.min(maxWidthCap, viewport.width - overlayPadding));
  const maxPanelHeight = Math.max(360, Math.min(1040, viewport.height - overlayPadding));
  const maxPaneWidth = sideBySide ? maxPanelWidth / 2 : maxPanelWidth;
  const maxPaneHeight = Math.max(
    120,
    sideBySide && narrow ? (maxPanelHeight - chromeHeight) / 2 : maxPanelHeight - chromeHeight
  );
  const fitRatio =
    imageWidth > 0 && imageHeight > 0
      ? Math.min(1, Math.max(0, maxPaneWidth - 48) / imageWidth, Math.max(0, maxPaneHeight - 48) / imageHeight)
      : 1;
  const fittedWidth = Math.round(imageWidth * fitRatio);
  const fittedHeight = Math.round(imageHeight * fitRatio);
  const panelWidth = sideBySide
    ? clamp((fittedWidth + 96) * 2, 900, 1320)
    : overlay
      ? clamp(fittedWidth + 96, 640, 1320)
      : clamp(fittedWidth + 96, 560, 1120);
  const panelHeight = clamp(fittedHeight + chromeHeight + 72, 420, 1040);
  const panelStyle = {
    '--image-preview-width': panelWidth + 'px',
    '--image-preview-height': panelHeight + 'px'
  } as CSSProperties;
  const similarityPercent =
    preview.similarity === undefined
      ? null
      : new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(preview.similarity);
  const similarityHelpId = useId();
  const similarity =
    canCompare && similarityPercent !== null ? (
      <span className={previewClass('image-preview-similarity')}>
        <button
          type="button"
          className={previewClass('image-preview-similarity-trigger')}
          aria-label={copy.similarity + ' ' + similarityPercent}
          aria-describedby={similarityHelpId}
        >
          <strong>{similarityPercent}</strong>
        </button>
        <span className={previewClass('image-preview-tooltip')} role="tooltip" id={similarityHelpId}>
          {copy.similarityHint}
        </span>
      </span>
    ) : null;

  return createPortal(
    <div
      className={previewClass('image-preview-overlay')}
      onFocus={(event) => {
        const side = canvasSide(event.target);
        if (side && !overlay) setActive(side);
      }}
      onDoubleClick={(event) => {
        const side = canvasSide(event.target);
        if (!side || !imageReady(side)) return;
        const fit = fitScale(renderImage(side), sizes[side], currentViews[side].rotation);
        const view = resolveView(currentViews[side], renderImage(side), sizes[side]);
        if (Math.abs(view.scale - fit) < 0.001)
          zoom(side, (fit < 1 ? 1 : 2) / view.scale, { x: event.clientX, y: event.clientY });
        else resetView(null, side);
      }}
      onKeyDown={(event) => {
        const side = canvasSide(event.target);
        if (!side || event.altKey || event.ctrlKey || event.metaKey || !imageReady(side)) return;
        if (overlay && event.key === ' ') {
          if (!event.repeat) setPeekingOriginal(true);
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (event.key === '+' || event.key === '=') zoom(side, 1.25);
        else if (event.key === '-') zoom(side, 0.8);
        else if (event.key === '0') resetView(null, side);
        else if (event.key === '1') resetView(1, side);
        else if (event.key.toLowerCase() === 'r') orient(side, event.shiftKey ? 'left' : 'right');
        else if (event.key.toLowerCase() === 'h') orient(side, 'horizontal');
        else if (event.key.toLowerCase() === 'v') orient(side, 'vertical');
        else if (event.key === 'Home') restoreView(side);
        else if (event.key === 'ArrowLeft') pan(side, 40, 0);
        else if (event.key === 'ArrowRight') pan(side, -40, 0);
        else if (event.key === 'ArrowUp') pan(side, 0, 40);
        else if (event.key === 'ArrowDown') pan(side, 0, -40);
        else return;
        event.preventDefault();
        event.stopPropagation();
      }}
      onKeyUp={(event) => {
        if (event.key === ' ' && peekingOriginal) setPeekingOriginal(false);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={panel}
        className={previewClass(
          'image-preview-panel',
          canCompare ? 'is-comparison' : 'is-single',
          overlay && 'is-difference',
          canCompare && !overlay && !linked && 'is-independent'
        )}
        style={panelStyle}
        role="dialog"
        aria-modal="true"
        aria-label={overlay ? copy.difference : canCompare ? copy.title : i18n.documentPane.imagePreviewTitle}
        aria-describedby={notice ? 'image-preview-notice' : undefined}
      >
        <div className={previewClass('image-preview-panes')}>
          {sides.map((side) => {
            const source = images[side];
            const displayedSide = overlay && activeLayer === 'A' ? 'A' : side;
            const displayedSource = images[displayedSide];
            const image = renderImage(side);
            const view = resolveView(currentViews[side], image, sizes[side]);
            const ready = Boolean(source?.src) && imageReady(side);
            return (
              <section
                className={previewClass('image-preview-pane', active === side && 'is-active')}
                data-side={side}
                key={side}
                aria-label={overlay ? copy.difference : i18n.app.documents[side].title}
              >
                <header className={previewClass('image-preview-source')}>
                  {(canCompare || preview.compared) && (
                    <span
                      className={previewClass(
                        'image-preview-source-label',
                        overlay ? 'is-difference' : !canCompare && 'image-preview-status',
                        !overlay && !canCompare && `is-${preview.kind}`
                      )}
                    >
                      {canCompare
                        ? overlay
                          ? copy.difference
                          : side === 'A'
                            ? copy.original
                            : copy.revised
                        : copy.status[preview.kind]}
                    </span>
                  )}
                  <h2
                    className={previewClass('image-preview-filename')}
                    title={
                      fileNames[displayedSide] +
                      (ready && displayedSource ? `\n${displayedSource.width} × ${displayedSource.height}` : '')
                    }
                  >
                    {fileNames[displayedSide]}
                  </h2>
                  {overlay && differenceState === 'ready' && (
                    <div
                      className={previewClass('image-preview-layer-switch')}
                      role="group"
                      aria-label={copy.differenceLayer}
                      title={copy.differenceLayerHint}
                    >
                      {(['diff', 'A', 'B'] as const).map((layer) => (
                        <button
                          key={layer}
                          type="button"
                          className={previewClass('image-preview-layer-option')}
                          aria-pressed={activeLayer === layer}
                          onClick={() => setDifferenceLayer(layer)}
                        >
                          {layer === 'diff' ? copy.differenceLayerDiff : layer === 'A' ? copy.original : copy.revised}
                        </button>
                      ))}
                    </div>
                  )}
                  {ready && displayedSource && displayedSource.width > 0 && displayedSource.height > 0 && (
                    <span className={previewClass('image-preview-dimensions')}>
                      {displayedSource.width} × {displayedSource.height}
                    </span>
                  )}
                  {side === controlsSide && (
                    <div className={previewClass('image-preview-header-actions')}>
                      <button
                        type="button"
                        className={previewClass('image-preview-close')}
                        aria-label={i18n.diffNavigator.closeDetails}
                        title={i18n.diffNavigator.closeDetails}
                        onClick={onClose}
                      >
                        <PreviewIcon name="close" />
                      </button>
                    </div>
                  )}
                </header>
                {notice && (
                  <p className={previewClass('image-preview-notice')} id="image-preview-notice" role="status">
                    {notice}
                  </p>
                )}
                <div
                  ref={(node) => {
                    canvases.current[side] = node;
                  }}
                  className={previewClass(
                    'image-preview-canvas',
                    dragging === side && 'is-dragging',
                    overlay && 'is-difference'
                  )}
                  data-side={side}
                  role="group"
                  aria-label={(overlay ? copy.difference : i18n.app.documents[side].title) + ' · ' + copy.canvas}
                  aria-busy={overlay && differenceState === 'loading' ? true : undefined}
                  aria-describedby="image-preview-keyboard-help"
                  tabIndex={ready ? 0 : -1}
                  onPointerDown={(event) => startPointer(event, side)}
                  onPointerMove={(event) => movePointer(event, side)}
                  onPointerUp={endPointer}
                  onPointerCancel={endPointer}
                  onLostPointerCapture={endPointer}
                >
                  {overlay && differenceState === 'error' ? (
                    <div className={previewClass('image-preview-empty')} role="status">
                      <PreviewIcon name="image" />
                      <strong>{copy.differenceError}</strong>
                      <button type="button" onClick={toggleDifference}>
                        {copy.sideBySideHint}
                      </button>
                    </div>
                  ) : source?.src && loadState[side] !== 'error' ? (
                    <>
                      {(overlay ? differenceState === 'loading' : loadState[side] === 'loading') && (
                        <div className={previewClass('image-preview-loading')} role="status">
                          {overlay ? copy.differenceLoading : copy.loading}
                        </div>
                      )}
                      {overlay ? (
                        <>
                          <canvas
                            ref={(node) => {
                              differenceCanvas.current = node;
                            }}
                            className={previewClass('image-preview-image', 'image-preview-difference-canvas')}
                            role="img"
                            aria-label={copy.differenceHint}
                            style={imageStyle(image, view, ready && activeLayer === 'diff')}
                          />
                          {ready && activeLayer !== 'diff' && images[activeLayer]?.src && (
                            <img
                              className={previewClass('image-preview-image', 'image-preview-difference-source')}
                              src={images[activeLayer].src}
                              alt={images[activeLayer].alt || i18n.documentPane.embeddedImageAlt}
                              draggable={false}
                              style={overlaySourceStyle(image, view, ready, proportionalOverlay)}
                            />
                          )}
                        </>
                      ) : (
                        <img
                          className={previewClass('image-preview-image')}
                          src={source.src}
                          alt={source.alt || i18n.documentPane.embeddedImageAlt}
                          draggable={false}
                          onLoad={(event) => loaded(side, event.currentTarget)}
                          onError={() => setLoadState((previous) => ({ ...previous, [side]: 'error' }))}
                          style={imageStyle(image, view, ready)}
                        />
                      )}
                    </>
                  ) : (
                    <div className={previewClass('image-preview-empty')}>
                      <PreviewIcon name="image" />
                      <strong>{emptyMessage(side)}</strong>
                    </div>
                  )}
                  {zoomFeedback === side && (
                    <span className={previewClass('image-preview-scale-overlay')} role="status" aria-live="polite">
                      {Math.round(view.scale * 100)}%
                    </span>
                  )}
                </div>
                {overlay && (
                  <div className={previewClass('image-preview-difference-legend-bar')} aria-hidden="true">
                    {ready && (activeLayer === 'diff' || peekingOriginal) && (
                      <div className={previewClass('image-preview-difference-legend', peekingOriginal && 'is-peeking')}>
                        {peekingOriginal ? (
                          <span className={previewClass('image-preview-legend-item')}>
                            <span className={previewClass('image-preview-legend-dot', 'is-peek')} />
                            {copy.differencePeeking}
                          </span>
                        ) : (
                          <>
                            <span className={previewClass('image-preview-legend-item')}>
                              <span className={previewClass('image-preview-legend-swatch', 'is-changed')} />
                              {copy.differenceLegendChanged}
                            </span>
                            <span className={previewClass('image-preview-legend-sep')} />
                            <span className={previewClass('image-preview-legend-item')}>
                              <span className={previewClass('image-preview-legend-swatch', 'is-removed')} />
                              {copy.differenceLegendRemoved}
                            </span>
                            <span className={previewClass('image-preview-legend-sep', 'is-desktop-only')} />
                            <span className={previewClass('image-preview-legend-hint', 'is-desktop-only')}>
                              {copy.differenceLegendPeek}
                            </span>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <ImagePreviewToolbar
          copy={copy}
          canControl={canControl}
          canZoomIn={canControl && activeView.scale < MAX_IMAGE_SCALE}
          canZoomOut={
            canControl && activeView.scale > fitScale(renderImage(active), sizes[active], activeView.rotation)
          }
          actualSize={actualSize}
          canRestore={canRestore}
          canCompare={canCompare}
          canToggleDifference={overlay || SIDES.every((side) => loadState[side] === 'ready')}
          overlay={overlay}
          linked={linked}
          canLink={canLink}
          activeView={activeView}
          similarity={similarity}
          onZoomIn={() => zoom(active, 1.25)}
          onZoomOut={() => zoom(active, 0.8)}
          onToggleActualSize={() => resetView(actualSize ? null : 1)}
          onOrient={(action) => orient(active, action)}
          onRestoreView={() => restoreView()}
          onToggleDifference={toggleDifference}
          onFit={() => resetView(null)}
          onToggleLink={toggleLink}
        />
      </section>
    </div>,
    document.body
  );
}

function canvasSide(target: EventTarget): PaneSide | null {
  const side = target instanceof Element ? target.closest<HTMLElement>('.image-preview-canvas')?.dataset.side : null;
  return side === 'A' || side === 'B' ? side : null;
}

function imageStyle(image: ImageSize, view: ResolvedImageView, ready: boolean): CSSProperties {
  const frame = orientedSize(image, view.rotation);
  const x = (0.5 - view.x) * frame.width * view.scale;
  const y = (0.5 - view.y) * frame.height * view.scale;
  return {
    width: image.width || undefined,
    height: image.height || undefined,
    visibility: ready ? 'visible' : 'hidden',
    transform:
      `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${view.scale})` +
      ` scaleX(${view.flipX ? -1 : 1}) scaleY(${view.flipY ? -1 : 1}) rotate(${view.rotation}deg)`
  };
}

function overlaySourceStyle(
  image: ImageSize,
  view: ResolvedImageView,
  ready: boolean,
  proportional: boolean
): CSSProperties {
  return {
    ...imageStyle(image, view, ready),
    objectFit: proportional ? 'fill' : 'none',
    objectPosition: proportional ? 'center' : 'left top'
  };
}
