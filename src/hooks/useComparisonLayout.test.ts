import { renderHook, act } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useComparisonLayout } from './useComparisonLayout';

type ObserverRecord = { targets: Element[]; disconnected: boolean; trigger: () => void };

let observers: ObserverRecord[];

/** Minimal ResizeObserver double that lets a test fire the callback on demand. */
class FakeResizeObserver {
  private record: ObserverRecord;

  constructor(callback: () => void) {
    this.record = { targets: [], disconnected: false, trigger: callback };
    observers.push(this.record);
  }

  observe(target: Element): void {
    this.record.targets.push(target);
  }

  disconnect(): void {
    this.record.disconnected = true;
  }

  unobserve(): void {
    // Not used by the hook.
  }
}

function buildPane(): HTMLDivElement {
  const pane = document.createElement('div');
  const content = document.createElement('div');
  content.className = 'docx-render-content';
  pane.append(content);
  document.body.append(pane);
  return pane;
}

function mountLayout(overrides: Partial<{ hasComparisonResult: boolean }> = {}) {
  const paneA = createRef<HTMLDivElement>() as { current: HTMLDivElement | null };
  const paneB = createRef<HTMLDivElement>() as { current: HTMLDivElement | null };
  paneA.current = buildPane();
  paneB.current = buildPane();

  const rebuildResultIndex = vi.fn();
  const remeasureResultIndex = vi.fn();
  const onLayoutChange = vi.fn();

  const view = renderHook<
    ReturnType<typeof useComparisonLayout>,
    { hasComparisonResult: boolean; originalHtml: string; revisedHtml: string; resultVersion?: number }
  >(
    (props: { hasComparisonResult: boolean; originalHtml: string; revisedHtml: string; resultVersion?: number }) =>
      useComparisonLayout({
        paneA,
        paneB,
        hasComparisonResult: props.hasComparisonResult,
        resultVersion: props.resultVersion ?? 1,
        originalHtml: props.originalHtml,
        revisedHtml: props.revisedHtml,
        rebuildResultIndex,
        remeasureResultIndex,
        onLayoutChange
      }),
    {
      initialProps: {
        hasComparisonResult: overrides.hasComparisonResult ?? true,
        originalHtml: '<p>a</p>',
        revisedHtml: '<p>b</p>',
        resultVersion: 1
      }
    }
  );

  return {
    ...view,
    paneA,
    paneB,
    rebuildResultIndex,
    remeasureResultIndex,
    onLayoutChange
  };
}

describe('useComparisonLayout', () => {
  let frames: FrameRequestCallback[];

  beforeEach(() => {
    vi.useFakeTimers();
    observers = [];
    frames = [];
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => {
      frames[handle - 1] = () => undefined;
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const flushFrames = () => {
    act(() => {
      frames.splice(0).forEach((frame) => frame(0));
    });
  };

  it('indexes the result before animation frames are delivered', () => {
    const view = mountLayout();

    expect(view.rebuildResultIndex).toHaveBeenCalledTimes(1);
    flushFrames();

    expect(view.rebuildResultIndex).toHaveBeenCalledTimes(1);
  });

  it('observes both panes and their rendered content', () => {
    mountLayout();

    expect(observers).toHaveLength(1);
    expect(observers[0]?.targets).toHaveLength(4);
  });

  it('does nothing while there is no comparison result', () => {
    const view = mountLayout({ hasComparisonResult: false });

    flushFrames();

    expect(observers).toHaveLength(0);
    expect(view.rebuildResultIndex).not.toHaveBeenCalled();
  });

  it('debounces a resize into a single geometry remeasure', () => {
    const view = mountLayout();
    flushFrames();
    view.remeasureResultIndex.mockClear();

    act(() => {
      observers[0]?.trigger();
      observers[0]?.trigger();
      observers[0]?.trigger();
    });
    expect(view.remeasureResultIndex).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(120);
    });

    expect(view.remeasureResultIndex).toHaveBeenCalledTimes(1);
    expect(view.onLayoutChange).toHaveBeenCalledTimes(1);
    expect(view.remeasureResultIndex.mock.invocationCallOrder[0]).toBeLessThan(
      view.onLayoutChange.mock.invocationCallOrder[0]!
    );
  });

  it('does not rebuild the index on a resize', () => {
    const view = mountLayout();
    flushFrames();
    view.rebuildResultIndex.mockClear();

    act(() => {
      observers[0]?.trigger();
    });
    act(() => {
      vi.advanceTimersByTime(120);
    });

    expect(view.rebuildResultIndex).not.toHaveBeenCalled();
  });

  it('refreshes on a window resize', () => {
    const view = mountLayout();
    flushFrames();
    view.remeasureResultIndex.mockClear();

    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    act(() => {
      vi.advanceTimersByTime(120);
    });

    expect(view.remeasureResultIndex).toHaveBeenCalledTimes(1);
  });

  it('discards a pending resize when the comparison is cleared', () => {
    const view = mountLayout();

    act(() => {
      observers[0]?.trigger();
    });
    view.rerender({
      hasComparisonResult: false,
      originalHtml: '',
      revisedHtml: ''
    });
    act(() => {
      vi.advanceTimersByTime(120);
    });

    expect(view.remeasureResultIndex).not.toHaveBeenCalled();
    expect(view.onLayoutChange).not.toHaveBeenCalled();
  });

  it('re-observes when the rendered markup changes', () => {
    const view = mountLayout();

    view.rerender({
      hasComparisonResult: true,
      originalHtml: '<p>changed</p>',
      revisedHtml: '<p>b</p>'
    });

    expect(observers).toHaveLength(2);
    expect(observers[0]?.disconnected).toBe(true);
  });

  it('rebuilds an identical result without restarting its resize observer', () => {
    const view = mountLayout();
    view.rerender({
      hasComparisonResult: true,
      originalHtml: '<p>a</p>',
      revisedHtml: '<p>b</p>',
      resultVersion: 2
    });

    expect(view.rebuildResultIndex).toHaveBeenCalledTimes(2);
    expect(observers).toHaveLength(1);
  });

  it('disconnects observers and drops pending work on unmount', () => {
    const view = mountLayout();
    flushFrames();
    view.remeasureResultIndex.mockClear();

    act(() => {
      observers[0]?.trigger();
    });
    view.unmount();
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(observers[0]?.disconnected).toBe(true);
    expect(view.remeasureResultIndex).not.toHaveBeenCalled();
  });

  it('stops refreshing on window resize after unmount', () => {
    const view = mountLayout();
    flushFrames();
    view.remeasureResultIndex.mockClear();
    view.unmount();

    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(view.remeasureResultIndex).not.toHaveBeenCalled();
  });
});
