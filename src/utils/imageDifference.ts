import { ComparisonAbortedError, throwIfAborted, yieldToBrowser } from './comparisonScheduling';
import type { ImageSize } from './imageViewport';

const NOISE_THRESHOLD = 16;
const REMOVED_LUMA_DELTA = 20;
const UNCHANGED_CONTRAST = 0.36;
const MAX_PIXELS = 4_000_000;
const MAX_EDGE = 4096;
const PIXELS_PER_TASK = 65_536;

// Clean rose-red palette for region callouts and removed fills.
const HIGHLIGHT_R = 244;
const HIGHLIGHT_G = 63;
const HIGHLIGHT_B = 94;
const OUTLINE_R = 225;
const OUTLINE_G = 29;
const OUTLINE_B = 72;

type ImageDifferenceFailure = 'invalid-size' | 'image-load' | 'canvas-unavailable' | 'render-failed';

type RegionBox = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export class ImageDifferenceError extends Error {
  constructor(
    readonly reason: ImageDifferenceFailure,
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = 'ImageDifferenceError';
  }
}

export type ImageDifferenceResult =
  { status: 'ready' } | { status: 'cancelled' } | { status: 'error'; error: ImageDifferenceError };

/** Bound working buffers and canvas dimensions, including very long diagrams. */
export function imageDifferenceRenderSize(size: ImageSize): ImageSize {
  if (!Number.isFinite(size.width) || !Number.isFinite(size.height) || size.width <= 0 || size.height <= 0) {
    return { width: 0, height: 0 };
  }
  const scale = Math.min(
    1,
    MAX_EDGE / Math.max(size.width, size.height),
    Math.sqrt(MAX_PIXELS / (size.width * size.height))
  );
  return { width: Math.max(1, Math.floor(size.width * scale)), height: Math.max(1, Math.floor(size.height * scale)) };
}

/** Allow rounding in re-exports, but never stretch a crop to fill the other image. */
export function imageAspectMatches(left: ImageSize, right: ImageSize): boolean {
  const first = left.width * right.height;
  const second = right.width * left.height;
  return first > 0 && second > 0 && Math.abs(first - second) / Math.max(first, second) < 0.005;
}

/**
 * Highlights changes over the revised image. Unchanged areas recede into quiet
 * neutral grayscale while revised content stays sharp inside crisp rounded
 * highlight regions and removed areas carry a soft coral-rose fill. Proportional
 * re-exports are scaled uniformly; different shapes keep their original
 * coordinates on a white page. Processing yields between bounded batches so
 * closing the dialog can cancel both image loading and the mask before anything
 * is committed to the canvas.
 */
export async function renderImageDifference(
  left: string,
  right: string,
  size: ImageSize,
  canvas: HTMLCanvasElement,
  signal?: AbortSignal
): Promise<ImageDifferenceResult> {
  const output = imageDifferenceRenderSize(size);
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  let maskCanvas: HTMLCanvasElement | undefined;

  try {
    throwIfAborted(signal);
    if (!output.width || !output.height) throw new ImageDifferenceError('invalid-size', 'Invalid overlay dimensions');
    const context = getContext(canvas, true);
    const [leftImage, rightImage] = await Promise.all([
      loadImage(left, controller.signal),
      loadImage(right, controller.signal)
    ]);
    throwIfAborted(controller.signal);
    const normalize = imageAspectMatches(
      { width: leftImage.naturalWidth, height: leftImage.naturalHeight },
      { width: rightImage.naturalWidth, height: rightImage.naturalHeight }
    );
    // Compare proportional exports at the lower source resolution. Upsampling
    // the smaller copy invents interpolation edges that look like real edits.
    const raster = normalize
      ? imageDifferenceRenderSize({
          width: Math.min(leftImage.naturalWidth, rightImage.naturalWidth),
          height: Math.min(leftImage.naturalHeight, rightImage.naturalHeight)
        })
      : output;
    const leftPixels = readPixels(leftImage, size, raster, normalize);
    await yieldToBrowser(controller.signal);
    const rightPixels = readPixels(rightImage, size, raster, normalize);

    const pixelCount = raster.width * raster.height;
    // 0 = unchanged, 1 = revised/added content, 2..255 = removed content intensity.
    const changeMap = new Uint8Array(pixelCount);
    let changedCount = 0;

    for (let start = 0; start < pixelCount; start += PIXELS_PER_TASK) {
      const end = Math.min(start + PIXELS_PER_TASK, pixelCount);
      for (let pixel = start; pixel < end; pixel++) {
        const index = pixel * 4;
        const lR = leftPixels.data[index] ?? 0;
        const lG = leftPixels.data[index + 1] ?? 0;
        const lB = leftPixels.data[index + 2] ?? 0;
        const rR = rightPixels.data[index] ?? 0;
        const rG = rightPixels.data[index + 1] ?? 0;
        const rB = rightPixels.data[index + 2] ?? 0;
        const difference = Math.max(Math.abs(lR - rR), Math.abs(lG - rG), Math.abs(lB - rB));
        if (difference < NOISE_THRESHOLD) continue;
        changedCount += 1;
        const leftLuma = 0.299 * lR + 0.587 * lG + 0.114 * lB;
        const rightLuma = 0.299 * rR + 0.587 * rG + 0.114 * rB;
        if (rightLuma > leftLuma + REMOVED_LUMA_DELTA) {
          const intensity = Math.min(1, (difference - NOISE_THRESHOLD) / (255 - NOISE_THRESHOLD));
          changeMap[pixel] = Math.max(2, Math.round(2 + intensity * 253));
        } else {
          changeMap[pixel] = 1;
        }
      }
      await yieldToBrowser(controller.signal);
    }

    maskCanvas = document.createElement('canvas');
    maskCanvas.width = raster.width;
    maskCanvas.height = raster.height;
    const maskContext = getContext(maskCanvas);
    const mask = maskContext.createImageData(raster.width, raster.height);
    let calloutBoxes: RegionBox[] = [];

    if (changedCount > 0) {
      const minEdge = Math.min(raster.width, raster.height);
      const useRegions = minEdge >= 16;
      const regions = useRegions ? extractChangedRegions(changeMap, raster.width, raster.height, minEdge) : null;
      calloutBoxes = regions?.boxes ?? [];
      await yieldToBrowser(controller.signal);

      const { data } = mask;
      for (let start = 0; start < pixelCount; start += PIXELS_PER_TASK) {
        const end = Math.min(start + PIXELS_PER_TASK, pixelCount);
        for (let pixel = start; pixel < end; pixel++) {
          const index = pixel * 4;
          const kind = changeMap[pixel]!;
          if (!useRegions) {
            if (kind === 0) continue;
            data[index] = HIGHLIGHT_R;
            data[index + 1] = HIGHLIGHT_G;
            data[index + 2] = HIGHLIGHT_B;
            data[index + 3] = kind >= 2 ? Math.round(80 + ((kind - 2) / 253) * 70) : 130;
            continue;
          }

          if (kind === 0) {
            const rR = rightPixels.data[index] ?? 255;
            const rG = rightPixels.data[index + 1] ?? 255;
            const rB = rightPixels.data[index + 2] ?? 255;
            const luma = 0.299 * rR + 0.587 * rG + 0.114 * rB;
            const saturation = Math.max(rR, rG, rB) - Math.min(rR, rG, rB);

            // Inside a compact change box, keep neutral dark strokes (e.g.
            // overlapping strokes where '3' and '2' intersect) 100% crisp
            // instead of punching gray holes through edited digits.
            if (regions!.boxMembership[pixel] === 1 && luma < 150 && saturation < 55) {
              continue;
            }

            const muted = 255 - (255 - luma) * UNCHANGED_CONTRAST;
            const fallback = regions!.fallbackHalo ? regions!.fallbackHalo[pixel]! : 0;
            if (fallback <= 0.22) {
              const gray = Math.round(muted);
              data[index] = gray;
              data[index + 1] = gray;
              data[index + 2] = gray;
              data[index + 3] = 255;
            } else {
              const fillAlpha = clamp01((fallback - 0.34) / 0.26) * 0.1;
              const edgeAlpha = clamp01(1 - Math.abs(fallback - 0.45) / 0.2) * 0.44;
              let r = muted + (HIGHLIGHT_R - muted) * fillAlpha;
              let g = muted + (HIGHLIGHT_G - muted) * fillAlpha;
              let b = muted + (HIGHLIGHT_B - muted) * fillAlpha;
              if (edgeAlpha > 0) {
                r += (OUTLINE_R - r) * edgeAlpha;
                g += (OUTLINE_G - g) * edgeAlpha;
                b += (OUTLINE_B - b) * edgeAlpha;
              }
              data[index] = Math.round(r);
              data[index + 1] = Math.round(g);
              data[index + 2] = Math.round(b);
              data[index + 3] = 255;
            }
          } else if (kind >= 2) {
            // Removed content (revised is significantly lighter than original): clean pastel coral fill.
            const intensity = (kind - 2) / 253;
            const alpha = 0.2 + intensity * 0.16;
            data[index] = HIGHLIGHT_R;
            data[index + 1] = HIGHLIGHT_G;
            data[index + 2] = HIGHLIGHT_B;
            data[index + 3] = Math.round(alpha * 255);
          }
          // kind === 1 (revised/added content) stays transparent so the sharp
          // full-resolution revised image shines through directly.
        }
        await yieldToBrowser(controller.signal);
      }
    }

    maskContext.putImageData(mask, 0, 0);
    throwIfAborted(controller.signal);
    canvas.width = output.width;
    canvas.height = output.height;
    drawOnPage(context, rightImage, size, output, normalize);
    if (changedCount > 0) {
      context.drawImage(maskCanvas, 0, 0, output.width, output.height);
      if (calloutBoxes.length > 0) {
        drawRegionCallouts(context, calloutBoxes, raster, output);
      }
    }
    return { status: 'ready' };
  } catch (error) {
    if (signal?.aborted || error instanceof ComparisonAbortedError) return { status: 'cancelled' };
    return {
      status: 'error',
      error:
        error instanceof ImageDifferenceError
          ? error
          : new ImageDifferenceError('render-failed', 'Could not render image difference', { cause: error })
    };
  } finally {
    signal?.removeEventListener('abort', abort);
    // A failed source must also release its still-loading peer.
    controller.abort();
    if (maskCanvas) maskCanvas.width = maskCanvas.height = 0;
  }
}

/**
 * Groups nearby changed pixels into crisp vector callout boxes using a coarse
 * anisotropic grid (wider horizontally so words/numbers on one line stay unified
 * without merging separate rows). Sparse L-shaped or full-image spans fall back
 * to a smooth pixel contour so unchanged interior space is not boxed over.
 */
function extractChangedRegions(
  changeMap: Uint8Array,
  width: number,
  height: number,
  minEdge: number
): { boxes: RegionBox[]; boxMembership: Uint8Array; fallbackHalo: Float32Array | null } {
  const cellSize = Math.max(1, Math.min(4, Math.floor(minEdge / 120)));
  const gridWidth = Math.ceil(width / cellSize);
  const gridHeight = Math.ceil(height / cellSize);
  const gridCount = gridWidth * gridHeight;
  const rawGrid = new Uint8Array(gridCount);

  for (let y = 0; y < height; y++) {
    const gy = Math.floor(y / cellSize) * gridWidth;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (changeMap[row + x]! > 0) rawGrid[gy + Math.floor(x / cellSize)] = 1;
    }
  }

  const mergeX = Math.max(2, Math.round((minEdge * 0.012) / cellSize));
  const mergeY = Math.max(1, Math.round((minEdge * 0.005) / cellSize));
  const dilated = dilateBinary(rawGrid, gridWidth, gridHeight, mergeX, mergeY);

  const visited = new Uint8Array(gridCount);
  const queue = new Int32Array(gridCount);
  const boxes: RegionBox[] = [];
  const fallbackGrid = new Uint8Array(gridCount);
  let hasFallback = false;

  for (let start = 0; start < gridCount; start++) {
    if (dilated[start] === 0 || visited[start] === 1) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;

    let minGX = gridWidth;
    let minGY = gridHeight;
    let maxGX = -1;
    let maxGY = -1;
    let cellArea = 0;
    const componentCells: number[] = [];

    while (head < tail) {
      const current = queue[head++]!;
      const gx = current % gridWidth;
      const gy = (current - gx) / gridWidth;
      if (rawGrid[current] === 1) {
        if (gx < minGX) minGX = gx;
        if (gy < minGY) minGY = gy;
        if (gx > maxGX) maxGX = gx;
        if (gy > maxGY) maxGY = gy;
      }
      cellArea += 1;
      componentCells.push(current);

      if (gx > 0 && dilated[current - 1] === 1 && visited[current - 1] === 0) {
        visited[current - 1] = 1;
        queue[tail++] = current - 1;
      }
      if (gx + 1 < gridWidth && dilated[current + 1] === 1 && visited[current + 1] === 0) {
        visited[current + 1] = 1;
        queue[tail++] = current + 1;
      }
      if (gy > 0 && dilated[current - gridWidth] === 1 && visited[current - gridWidth] === 0) {
        visited[current - gridWidth] = 1;
        queue[tail++] = current - gridWidth;
      }
      if (gy + 1 < gridHeight && dilated[current + gridWidth] === 1 && visited[current + gridWidth] === 0) {
        visited[current + gridWidth] = 1;
        queue[tail++] = current + gridWidth;
      }
    }

    if (maxGX < minGX || maxGY < minGY) continue;

    // Refine exact pixel bounds from only the component's own boundary cells so
    // nested components are never conflated and large spans stay O(perimeter).
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (const cell of componentCells) {
      if (rawGrid[cell] === 0) continue;
      const gx = cell % gridWidth;
      const gy = (cell - gx) / gridWidth;
      if (gx !== minGX && gx !== maxGX && gy !== minGY && gy !== maxGY) continue;
      const cellMinX = gx * cellSize;
      const cellMinY = gy * cellSize;
      const cellMaxX = Math.min(width - 1, cellMinX + cellSize - 1);
      const cellMaxY = Math.min(height - 1, cellMinY + cellSize - 1);
      for (let y = cellMinY; y <= cellMaxY; y++) {
        const row = y * width;
        for (let x = cellMinX; x <= cellMaxX; x++) {
          if (changeMap[row + x]! === 0) continue;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) continue;

    const dilatedBoxW = Math.min(gridWidth - 1, maxGX + mergeX) - Math.max(0, minGX - mergeX) + 1;
    const dilatedBoxH = Math.min(gridHeight - 1, maxGY + mergeY) - Math.max(0, minGY - mergeY) + 1;
    const fillRatio = cellArea / (dilatedBoxW * dilatedBoxH);
    const coverage = ((maxX - minX + 1) * (maxY - minY + 1)) / (width * height);

    if (fillRatio >= 0.3 && coverage <= 0.8) {
      boxes.push({ minX, minY, maxX, maxY });
    } else {
      hasFallback = true;
      for (const cell of componentCells) {
        if (rawGrid[cell] === 1) fallbackGrid[cell] = 1;
      }
    }
  }

  const boxMembership = new Uint8Array(width * height);
  for (const box of boxes) {
    for (let y = box.minY; y <= box.maxY; y++) {
      boxMembership.fill(1, y * width + box.minX, y * width + box.maxX + 1);
    }
  }

  let fallbackHalo: Float32Array | null = null;
  if (hasFallback) {
    const fallbackPixels = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      const gy = Math.floor(y / cellSize) * gridWidth;
      const row = y * width;
      for (let x = 0; x < width; x++) {
        if (changeMap[row + x]! > 0 && fallbackGrid[gy + Math.floor(x / cellSize)] === 1) {
          fallbackPixels[row + x] = 1;
        }
      }
    }
    const dilateRadius = Math.max(2, Math.min(8, Math.round(minEdge * 0.007)));
    const smoothRadius = Math.max(1, Math.min(3, Math.round(minEdge * 0.003)));
    const expanded = dilateBinary(fallbackPixels, width, height, dilateRadius, dilateRadius);
    fallbackHalo = boxBlurBinary(expanded, width, height, smoothRadius);
  }

  return { boxes, boxMembership, fallbackHalo };
}

function drawRegionCallouts(
  context: CanvasRenderingContext2D,
  boxes: RegionBox[],
  raster: ImageSize,
  output: ImageSize
): void {
  if (typeof context.beginPath !== 'function' || typeof context.stroke !== 'function') return;
  const scaleX = output.width / raster.width;
  const scaleY = output.height / raster.height;
  const minOut = Math.min(output.width, output.height);
  const padX = Math.max(3, Math.min(11, Math.round(minOut * 0.009)));
  const padY = Math.max(3, Math.min(9, Math.round(minOut * 0.007)));
  const strokeWidth = Math.max(1.25, Math.min(2, minOut * 0.0016));
  const cornerBase = Math.max(4, Math.min(9, Math.round(minOut * 0.007)));

  context.save();
  context.fillStyle = `rgba(${HIGHLIGHT_R}, ${HIGHLIGHT_G}, ${HIGHLIGHT_B}, 0.075)`;
  context.strokeStyle = `rgba(${OUTLINE_R}, ${OUTLINE_G}, ${OUTLINE_B}, 0.48)`;
  context.lineWidth = strokeWidth;

  for (const box of boxes) {
    const left = Math.max(strokeWidth, box.minX * scaleX - padX);
    const top = Math.max(strokeWidth, box.minY * scaleY - padY);
    const right = Math.min(output.width - strokeWidth, (box.maxX + 1) * scaleX + padX);
    const bottom = Math.min(output.height - strokeWidth, (box.maxY + 1) * scaleY + padY);
    const w = right - left;
    const h = bottom - top;
    if (w <= 0 || h <= 0) continue;
    const radius = Math.min(cornerBase, w / 3, h / 3);
    traceRoundedRect(context, left, top, w, h, radius);
    context.fill();
    context.stroke();
  }
  context.restore();
}

function traceRoundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function dilateBinary(source: Uint8Array, width: number, height: number, radiusX: number, radiusY: number): Uint8Array {
  const count = width * height;
  const horizontal = new Uint8Array(count);
  const dilated = new Uint8Array(count);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    let active = 0;
    for (let x = 0; x <= Math.min(radiusX, width - 1); x++) {
      if (source[row + x]! > 0) active++;
    }
    for (let x = 0; x < width; x++) {
      horizontal[row + x] = active > 0 ? 1 : 0;
      const leaving = x - radiusX;
      if (leaving >= 0 && source[row + leaving]! > 0) active--;
      const entering = x + radiusX + 1;
      if (entering < width && source[row + entering]! > 0) active++;
    }
  }

  for (let x = 0; x < width; x++) {
    let active = 0;
    for (let y = 0; y <= Math.min(radiusY, height - 1); y++) {
      if (horizontal[y * width + x]! > 0) active++;
    }
    for (let y = 0; y < height; y++) {
      dilated[y * width + x] = active > 0 ? 1 : 0;
      const leaving = y - radiusY;
      if (leaving >= 0 && horizontal[leaving * width + x]! > 0) active--;
      const entering = y + radiusY + 1;
      if (entering < height && horizontal[entering * width + x]! > 0) active++;
    }
  }

  return dilated;
}

function boxBlurBinary(source: Uint8Array, width: number, height: number, radius: number): Float32Array {
  const count = width * height;
  const horizontal = new Float32Array(count);
  const result = new Float32Array(count);
  const span = radius * 2 + 1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let x = -radius; x <= radius; x++) {
      if (x >= 0 && x < width && source[row + x]! > 0) sum += 1;
    }
    for (let x = 0; x < width; x++) {
      horizontal[row + x] = sum / span;
      const leaving = x - radius;
      if (leaving >= 0 && source[row + leaving]! > 0) sum -= 1;
      const entering = x + radius + 1;
      if (entering < width && source[row + entering]! > 0) sum += 1;
    }
  }

  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -radius; y <= radius; y++) {
      if (y >= 0 && y < height) sum += horizontal[y * width + x]!;
    }
    for (let y = 0; y < height; y++) {
      result[y * width + x] = sum / span;
      const leaving = y - radius;
      if (leaving >= 0) sum -= horizontal[leaving * width + x]!;
      const entering = y + radius + 1;
      if (entering < height) sum += horizontal[entering * width + x]!;
    }
  }

  return result;
}

function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

function getContext(canvas: HTMLCanvasElement, willReadFrequently = false): CanvasRenderingContext2D {
  const context = canvas.getContext('2d', { willReadFrequently });
  if (!context) throw new ImageDifferenceError('canvas-unavailable', 'Canvas 2D context is unavailable');
  return context;
}

function drawOnPage(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  size: ImageSize,
  output: ImageSize,
  normalize: boolean
): void {
  const scale = normalize ? Math.min(size.width / image.naturalWidth, size.height / image.naturalHeight) : 1;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, output.width, output.height);
  context.drawImage(
    image,
    0,
    0,
    image.naturalWidth * scale * (output.width / size.width),
    image.naturalHeight * scale * (output.height / size.height)
  );
}

function readPixels(image: HTMLImageElement, size: ImageSize, output: ImageSize, normalize: boolean): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = output.width;
  canvas.height = output.height;
  try {
    const context = getContext(canvas, true);
    drawOnPage(context, image, size, output, normalize);
    return context.getImageData(0, 0, output.width, output.height);
  } finally {
    canvas.width = canvas.height = 0;
  }
}

function loadImage(src: string, signal?: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const cleanup = () => {
      image.removeEventListener('load', loaded);
      image.removeEventListener('error', failed);
      signal?.removeEventListener('abort', aborted);
    };
    const loaded = () => {
      cleanup();
      resolve(image);
    };
    const failed = () => {
      cleanup();
      reject(new ImageDifferenceError('image-load', 'Image could not load'));
    };
    const aborted = () => {
      cleanup();
      image.src = '';
      reject(new ComparisonAbortedError());
    };
    image.addEventListener('load', loaded, { once: true });
    image.addEventListener('error', failed, { once: true });
    signal?.addEventListener('abort', aborted, { once: true });
    image.src = src;
  });
}
