import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ImageDifferenceError,
  imageAspectMatches,
  imageDifferenceRenderSize,
  renderImageDifference
} from './imageDifference';
import { yieldToBrowser } from './comparisonScheduling';

vi.mock('./comparisonScheduling', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./comparisonScheduling')>();
  return { ...actual, yieldToBrowser: vi.fn(async (signal?: AbortSignal) => actual.throwIfAborted(signal)) };
});

type Listener = (event?: Event) => void;

class FakeImage {
  static instances: FakeImage[] = [];
  naturalWidth = 1;
  naturalHeight = 1;
  private listeners: Partial<Record<'error' | 'load', Listener>> = {};
  source = '';

  constructor() {
    FakeImage.instances.push(this);
  }

  addEventListener(type: 'error' | 'load', listener: Listener): void {
    this.listeners[type] = listener;
  }

  removeEventListener(type: 'error' | 'load'): void {
    delete this.listeners[type];
  }

  set src(value: string) {
    this.source = value;
    if (value === 'slow') return;
    const dimensions = /:(\d+)x(\d+)/.exec(value);
    if (dimensions) {
      this.naturalWidth = Number(dimensions[1]);
      this.naturalHeight = Number(dimensions[2]);
    }
    queueMicrotask(() => {
      if (value === 'error') this.listeners.error?.();
      else this.listeners.load?.();
    });
  }
}

function createContext() {
  return {
    beginPath: vi.fn(),
    clearRect: vi.fn(),
    closePath: vi.fn(),
    createImageData: vi.fn((width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4)
    })),
    drawImage: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    filter: '',
    fillStyle: '',
    getImageData: vi.fn(),
    lineTo: vi.fn(),
    lineWidth: 1,
    moveTo: vi.fn(),
    putImageData: vi.fn(),
    quadraticCurveTo: vi.fn(),
    restore: vi.fn(),
    save: vi.fn(),
    stroke: vi.fn(),
    strokeStyle: ''
  };
}

function createCanvas(context: ReturnType<typeof createContext> | null) {
  return { width: 0, height: 0, getContext: vi.fn(() => context) };
}

function createReadCanvas(data: number[]) {
  const context = createContext();
  context.getImageData.mockReturnValue({
    width: 1,
    height: 1,
    data: new Uint8ClampedArray(data)
  });
  return createCanvas(context);
}

describe('renderImageDifference', () => {
  beforeEach(() => {
    FakeImage.instances = [];
    vi.stubGlobal('Image', FakeImage);
    vi.mocked(yieldToBrowser).mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('rejects invalid dimensions immediately', async () => {
    const canvas = createCanvas(createContext());
    await expect(
      renderImageDifference('a', 'b', { width: 0, height: 10 }, canvas as unknown as HTMLCanvasElement)
    ).resolves.toMatchObject({ status: 'error', error: { reason: 'invalid-size' } });
    expect(canvas.getContext).not.toHaveBeenCalled();
  });

  it('reports an unavailable canvas context', async () => {
    const canvas = createCanvas(null);
    await expect(
      renderImageDifference('a', 'b', { width: 1, height: 1 }, canvas as unknown as HTMLCanvasElement)
    ).resolves.toMatchObject({ status: 'error', error: { reason: 'canvas-unavailable' } });
  });

  it('reports image-load failures and cancels the still-loading peer', async () => {
    const canvas = createCanvas(createContext());
    await expect(
      renderImageDifference('slow', 'error', { width: 1, height: 1 }, canvas as unknown as HTMLCanvasElement)
    ).resolves.toMatchObject({ status: 'error', error: { reason: 'image-load' } });
    expect(FakeImage.instances[0]!.source).toBe('');
    expect(canvas.width).toBe(0);
  });

  it('draws the revised image with a blended red change mask', async () => {
    const targetContext = createContext();
    const target = createCanvas(targetContext);
    const left = createReadCanvas([8, 8, 8, 255]);
    const right = createReadCanvas([28, 8, 8, 255]);
    const maskContext = createContext();
    const mask = createCanvas(maskContext);
    let created = 0;
    const createElement = vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'canvas') {
        created += 1;
        if (created === 1) return left as unknown as HTMLElement;
        if (created === 2) return right as unknown as HTMLElement;
        return mask as unknown as HTMLElement;
      }
      throw new Error('Unexpected element');
    });

    const rendered = await renderImageDifference(
      'left',
      'right',
      { width: 1, height: 1 },
      target as unknown as HTMLCanvasElement
    );

    expect(createElement).toHaveBeenCalledTimes(3);
    expect(maskContext.createImageData).toHaveBeenCalledWith(1, 1);
    expect(maskContext.putImageData).toHaveBeenCalledTimes(1);
    const maskData = maskContext.putImageData.mock.calls[0]![0].data;
    expect(maskData[0]).toBeGreaterThan(240);
    expect(maskData[1]).toBeLessThan(100);
    expect(maskData[2]).toBeLessThan(120);
    expect(maskData[3]).toBeGreaterThan(80);
    expect(targetContext.fillRect).toHaveBeenCalledWith(0, 0, 1, 1);
    expect(targetContext.drawImage.mock.calls[0]![0]).toBeInstanceOf(FakeImage);
    expect(targetContext.drawImage).toHaveBeenNthCalledWith(2, mask, 0, 0, 1, 1);
    expect(rendered).toEqual({ status: 'ready' });
  });

  it('mutes unchanged context, highlights region halos, and separates removed vs revised edits', async () => {
    const width = 24;
    const height = 24;
    const fillSolid = (r: number, g: number, b: number) => {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
      return data;
    };
    const setPixel = (data: Uint8ClampedArray, x: number, y: number, r: number, g: number, b: number) => {
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    };

    // Unchanged colored background at corner (0,0) should become neutral muted gray.
    const leftData = fillSolid(255, 255, 255);
    const rightData = fillSolid(255, 255, 255);
    setPixel(leftData, 0, 0, 40, 80, 200);
    setPixel(rightData, 0, 0, 40, 80, 200);
    // Added dark pixel at (10,10) and overlapping dark stroke at (11,10).
    setPixel(leftData, 11, 10, 20, 20, 20);
    setPixel(rightData, 10, 10, 20, 20, 20);
    setPixel(rightData, 11, 10, 20, 20, 20);
    // Removed dark ink at (18,18): translucent coral-rose fill.
    setPixel(leftData, 18, 18, 20, 20, 20);

    const makeCanvas = (data: Uint8ClampedArray) => {
      const context = createContext();
      context.getImageData.mockReturnValue({ width, height, data });
      return createCanvas(context);
    };
    const left = makeCanvas(leftData);
    const right = makeCanvas(rightData);
    const maskContext = createContext();
    const mask = createCanvas(maskContext);
    const targetContext = createContext();
    const target = createCanvas(targetContext);
    const canvases = [left, right, mask];
    vi.spyOn(document, 'createElement').mockImplementation(() => canvases.shift() as unknown as HTMLElement);

    const rendered = await renderImageDifference(
      `left:${width}x${height}`,
      `right:${width}x${height}`,
      { width, height },
      target as unknown as HTMLCanvasElement
    );

    expect(rendered).toEqual({ status: 'ready' });
    const maskData = maskContext.putImageData.mock.calls[0]![0].data as Uint8ClampedArray;
    const at = (x: number, y: number) => {
      const i = (y * width + x) * 4;
      return [maskData[i]!, maskData[i + 1]!, maskData[i + 2]!, maskData[i + 3]!] as const;
    };
    // Far unchanged colored pixel muted to neutral light gray.
    const corner = at(0, 0);
    expect(corner[0]).toBe(corner[1]);
    expect(corner[1]).toBe(corner[2]);
    expect(corner[0]).toBeGreaterThan(180);
    expect(corner[3]).toBe(255);
    // Added dark pixel lets crisp revised image show through directly.
    expect(at(10, 10)[3]).toBe(0);
    // Removed pixel gets coral-rose highlight fill.
    const removed = at(18, 18);
    expect(removed[0]).toBeGreaterThan(removed[1] + 100);
    expect(removed[3]).toBeGreaterThan(40);
    // Compact changed clusters are framed with vector rounded rectangles.
    expect(targetContext.fill).toHaveBeenCalled();
    expect(targetContext.stroke).toHaveBeenCalled();
  });

  it('falls back to a smooth contour halo for sparse diagonal spans instead of boxing the whole image', async () => {
    const width = 40;
    const height = 40;
    const leftData = new Uint8ClampedArray(width * height * 4).fill(255);
    const rightData = new Uint8ClampedArray(width * height * 4).fill(255);
    // A thin diagonal stroke spans almost the whole image with low bounding-box fill ratio.
    for (let p = 2; p < 38; p++) {
      const i = (p * width + p) * 4;
      rightData[i] = 20;
      rightData[i + 1] = 20;
      rightData[i + 2] = 20;
    }
    const makeCanvas = (data: Uint8ClampedArray) => {
      const context = createContext();
      context.getImageData.mockReturnValue({ width, height, data });
      return createCanvas(context);
    };
    const maskContext = createContext();
    const targetContext = createContext();
    const canvases = [makeCanvas(leftData), makeCanvas(rightData), createCanvas(maskContext)];
    vi.spyOn(document, 'createElement').mockImplementation(() => canvases.shift() as unknown as HTMLElement);

    await expect(
      renderImageDifference(
        `left:${width}x${height}`,
        `right:${width}x${height}`,
        { width, height },
        createCanvas(targetContext) as unknown as HTMLCanvasElement
      )
    ).resolves.toEqual({ status: 'ready' });
    // Sparse diagonal uses contour halo rather than a giant full-canvas box.
    expect(targetContext.stroke).not.toHaveBeenCalled();
    const maskData = maskContext.putImageData.mock.calls[0]![0].data as Uint8ClampedArray;
    const nearDiagonal = (10 * width + 12) * 4;
    expect(maskData[nearDiagonal]!).toBeGreaterThan(maskData[nearDiagonal + 1]!);
  });

  it('skips drawing the mask when images have no visible differences', async () => {
    const left = createReadCanvas([120, 120, 120, 255]);
    const right = createReadCanvas([120, 120, 120, 255]);
    const mask = createCanvas(createContext());
    const targetContext = createContext();
    const canvases = [left, right, mask];
    vi.spyOn(document, 'createElement').mockImplementation(() => canvases.shift() as unknown as HTMLElement);

    await expect(
      renderImageDifference(
        'left',
        'right',
        { width: 1, height: 1 },
        createCanvas(targetContext) as unknown as HTMLCanvasElement
      )
    ).resolves.toEqual({ status: 'ready' });
    expect(targetContext.drawImage).toHaveBeenCalledTimes(1);
  });

  it('preserves crop coordinates instead of stretching unchanged content', async () => {
    const left = createReadCanvas([255, 255, 255, 255]);
    const right = createReadCanvas([255, 255, 255, 255]);
    const mask = createCanvas(createContext());
    const canvases = [left, right, mask];
    vi.spyOn(document, 'createElement').mockImplementation(() => canvases.shift() as unknown as HTMLElement);
    await expect(
      renderImageDifference(
        'left:120x100',
        'right:100x100',
        { width: 120, height: 100 },
        createCanvas(createContext()) as unknown as HTMLCanvasElement
      )
    ).resolves.toEqual({ status: 'ready' });
    expect(left.getContext()!.drawImage).toHaveBeenCalledWith(expect.any(FakeImage), 0, 0, 120, 100);
    expect(right.getContext()!.drawImage).toHaveBeenCalledWith(expect.any(FakeImage), 0, 0, 100, 100);
  });

  it('uniformly scales a proportional re-export and composites transparency over white', async () => {
    const left = createReadCanvas([255, 255, 255, 255]);
    const right = createReadCanvas([255, 255, 255, 255]);
    const canvases = [left, right, createCanvas(createContext())];
    vi.spyOn(document, 'createElement').mockImplementation(() => canvases.shift() as unknown as HTMLElement);
    const target = createContext();
    await renderImageDifference(
      'left:40x20',
      'right:80x40',
      { width: 80, height: 40 },
      createCanvas(target) as unknown as HTMLCanvasElement
    );
    expect(left.getContext()!.drawImage).toHaveBeenCalledWith(expect.any(FakeImage), 0, 0, 40, 20);
    expect(target.fillStyle).toBe('#fff');
    expect(target.fillRect).toHaveBeenCalledWith(0, 0, 80, 40);
  });

  it('cancels image loading and leaves the destination untouched', async () => {
    const controller = new AbortController();
    const context = createContext();
    const target = createCanvas(context);
    const pending = renderImageDifference(
      'slow',
      'slow',
      { width: 10, height: 10 },
      target as unknown as HTMLCanvasElement,
      controller.signal
    );
    controller.abort();
    await expect(pending).resolves.toEqual({ status: 'cancelled' });
    expect(target.width).toBe(0);
    expect(context.drawImage).not.toHaveBeenCalled();
    await expect(
      renderImageDifference(
        'left',
        'right',
        { width: 10, height: 10 },
        target as unknown as HTMLCanvasElement,
        controller.signal
      )
    ).resolves.toEqual({ status: 'cancelled' });
  });

  it('stops a cancelled mask before committing pixels', async () => {
    const controller = new AbortController();
    const canvases = [
      createReadCanvas([0, 0, 0, 255]),
      createReadCanvas([255, 255, 255, 255]),
      createCanvas(createContext())
    ];
    vi.spyOn(document, 'createElement').mockImplementation(() => canvases.shift() as unknown as HTMLElement);
    vi.mocked(yieldToBrowser)
      .mockImplementationOnce(async () => {})
      .mockImplementationOnce(async () => {
        controller.abort();
      });
    const target = createCanvas(createContext());
    await expect(
      renderImageDifference(
        'left',
        'right',
        { width: 1, height: 1 },
        target as unknown as HTMLCanvasElement,
        controller.signal
      )
    ).resolves.toEqual({ status: 'cancelled' });
    expect(target.width).toBe(0);
    expect(canvases).toHaveLength(0);
  });

  it('preserves unexpected rendering errors and releases the temporary canvas', async () => {
    const cause = new DOMException('Cannot read pixels', 'SecurityError');
    const read = createReadCanvas([255, 255, 255, 255]);
    read.getContext()!.getImageData.mockImplementation(() => {
      throw cause;
    });
    vi.spyOn(document, 'createElement').mockReturnValue(read as unknown as HTMLElement);
    const target = createCanvas(createContext());

    const result = await renderImageDifference(
      'left',
      'right',
      { width: 1, height: 1 },
      target as unknown as HTMLCanvasElement
    );

    expect(result.status).toBe('error');
    if (result.status !== 'error') throw new Error('Expected a render error');
    expect(result.error).toBeInstanceOf(ImageDifferenceError);
    expect(result.error.reason).toBe('render-failed');
    expect(result.error.cause).toBe(cause);
    expect(read.width).toBe(0);
    expect(target.width).toBe(0);
  });

  it('bounds both pixel count and the longest edge without stretching', () => {
    expect(imageDifferenceRenderSize({ width: 4000, height: 4000 })).toEqual({ width: 2000, height: 2000 });
    expect(imageDifferenceRenderSize({ width: 40_960, height: 10 })).toEqual({ width: 4096, height: 1 });
    expect(imageDifferenceRenderSize({ width: Number.POSITIVE_INFINITY, height: 10 })).toEqual({ width: 0, height: 0 });
    expect(imageAspectMatches({ width: 800, height: 523 }, { width: 1600, height: 1045 })).toBe(true);
    expect(imageAspectMatches({ width: 120, height: 100 }, { width: 100, height: 100 })).toBe(false);
  });
});
