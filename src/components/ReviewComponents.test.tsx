import { createEmptyImageComparisonSummary } from '@/utils/textDiffCore';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '@/i18n';
import { messages } from '@/i18n/messages';
import { createRenderRegistry } from '@/test-utils/renderReact';
import type { DiffSummary } from '@/types/diff';
import { createEmptyDocument } from '@/services/documentFile';
import type { PlacementSize } from '@/utils/diffActionPlacement';
import DiffActionPopover from './DiffActionPopover';
import DiffNavigator from './DiffNavigator';
import { ConfirmModal, IgnoredDiffModal, LayoutNoiseModal, SimilarDiffModal } from './ReviewModals';

const renders = createRenderRegistry();
const navigatorActions = {
  diffKindFilter: null,
  onChangeDiffKind: () => undefined,
  canExportPdf: true,
  preparingPdf: false,
  onExportPdf: () => undefined
};

beforeEach(() => setLocale('zh-CN'));

afterEach(() => {
  renders.cleanup();
  document.body.style.overflow = '';
  setLocale('zh-CN');
});

describe('review components', () => {
  it('runs ignore, restore, and similar actions from the contextual popover', () => {
    const events: string[] = [];
    const first = renders.render(
      <DiffActionPopover
        open
        position={{ top: 120, left: 240, side: 'above', arrow: 95 }}
        label="差异 1"
        ignored={false}
        similarCount={2}
        i18n={messages['zh-CN']}
        onIgnore={() => events.push('ignore')}
        onRestore={() => events.push('restore')}
        onShowSimilar={() => events.push('similar')}
      />
    );
    act(() => document.body.querySelector<HTMLButtonElement>('.diff-action-popover__button--main')?.click());
    act(() => document.body.querySelector<HTMLButtonElement>('.diff-action-popover__button--similar')?.click());
    expect(events).toEqual(['ignore', 'similar']);
    // Portalled to the end of the body, so the group name is what tells a
    // screen-reader user which difference these buttons act on.
    const popover = document.body.querySelector('.diff-action-popover');
    expect(popover?.getAttribute('role')).toBe('group');
    expect(popover?.getAttribute('aria-label')).toBe('差异 1');
    first.rerender(
      <DiffActionPopover
        open
        position={{ top: 120, left: 240, side: 'above', arrow: 95 }}
        label="差异 1"
        ignored
        similarCount={2}
        i18n={messages['zh-CN']}
        onIgnore={() => events.push('ignore')}
        onRestore={() => events.push('restore')}
        onShowSimilar={() => events.push('similar')}
      />
    );
    act(() => document.body.querySelector<HTMLButtonElement>('.diff-action-popover__button--main')?.click());
    expect(events).toEqual(['ignore', 'similar', 'restore']);
    expect(document.body.querySelector('.diff-action-popover__button--similar')).toBeNull();
  });

  // Placement is computed from the popover's real width, and that width changes
  // with the label and the optional "similar" button while the popover stays
  // mounted on the same difference.
  it('reports its box on mount and on every later resize', () => {
    const sizes: PlacementSize[] = [];
    let width = 190;
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => width);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => 34);
    let notify: (() => void) | null = null;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          notify = callback;
        }
        observe() {}
        disconnect() {}
      }
    );

    renders.render(
      <DiffActionPopover
        open
        position={{ top: 120, left: 240, side: 'above', arrow: 95 }}
        label="差异 1"
        ignored={false}
        similarCount={2}
        i18n={messages['zh-CN']}
        onIgnore={() => undefined}
        onRestore={() => undefined}
        onShowSimilar={() => undefined}
        onMeasure={(size) => sizes.push(size)}
      />
    );

    expect(sizes).toEqual([{ width: 190, height: 34 }]);

    width = 240;
    act(() => notify?.());

    expect(sizes.at(-1)).toEqual({ width: 240, height: 34 });

    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('exposes original navigation labels, shortcuts, and ignored details', () => {
    const events: string[] = [];
    const { host } = renders.render(
      <DiffNavigator
        {...navigatorActions}
        documents={{ A: createEmptyDocument(), B: createEmptyDocument() }}
        summary={summary()}
        activeDiffCount={2}
        activeDiffIndex={1}
        ignoredDiffs={[item('diff-2', 2)]}
        canPrevious
        canNext
        onPrevious={() => events.push('previous')}
        onNext={() => events.push('next')}
        onLocateIgnored={(id) => events.push(`locate:${id}`)}
        onRestoreIgnored={(id) => events.push(`restore:${id}`)}
        onRestoreAllIgnored={() => events.push('restoreAll')}
      />
    );
    expect(host.textContent).toContain('差异 2/3');
    const nav = host.querySelectorAll<HTMLButtonElement>('.btn-action-nav');
    expect(nav[0]?.getAttribute('aria-keyshortcuts')).toBe('Alt+ArrowUp');
    expect(nav[1]?.title).toMatch(/(?:Option|Alt) \+ ↓/);
    const ignored = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
      button.textContent?.includes('忽略 1')
    );
    act(() => ignored?.click());
    expect(document.body.textContent).toContain('已忽略差异');
    act(() => document.body.querySelector<HTMLButtonElement>('.ignored-diff-row-actions button')?.click());
    expect(events).toEqual(['locate:diff-2']);
  });

  it('does not render a separate figure count chip', () => {
    const { host } = renders.render(
      <DiffNavigator
        {...navigatorActions}
        documents={{ A: createEmptyDocument(), B: createEmptyDocument() }}
        summary={{
          ...summary(),
          images: { paired: 3, revised: 1, moved: 0, inserted: 1, deleted: 1, cosmetic: 0 }
        }}
        activeDiffCount={3}
        activeDiffIndex={1}
        ignoredDiffs={[]}
        canPrevious
        canNext
        onPrevious={() => undefined}
        onNext={() => undefined}
        onLocateIgnored={() => undefined}
        onRestoreIgnored={() => undefined}
        onRestoreAllIgnored={() => undefined}
      />
    );

    expect(host.querySelector('.summary-chip.images')).toBeNull();
  });

  it.each(['complete', 'object', 'warning'] as const)('qualifies zero differences for %s coverage', (coverage) => {
    const original = createEmptyDocument();
    if (coverage === 'object') original.graphics.nativeGraphics = 1;
    if (coverage === 'warning') original.warnings = ['Unsupported field'];
    const { host } = renders.render(
      <DiffNavigator
        {...navigatorActions}
        documents={{ A: original, B: createEmptyDocument() }}
        summary={{ ...summary(), total: 0, inserted: 0, deleted: 0, modified: 0, similarity: 1 }}
        activeDiffCount={0}
        activeDiffIndex={0}
        ignoredDiffs={[]}
        canPrevious={false}
        canNext={false}
        onPrevious={() => undefined}
        onNext={() => undefined}
        onLocateIgnored={() => undefined}
        onRestoreIgnored={() => undefined}
        onRestoreAllIgnored={() => undefined}
      />
    );
    const total = host.querySelector('.summary-chip.total')!;
    expect(total.textContent).toBe(coverage === 'complete' ? '无差异' : '已解析内容无差异');
    expect(total.classList.contains('clean')).toBe(coverage === 'complete');
    expect(total.classList.contains('limited')).toBe(coverage !== 'complete');
  });

  it('opens layout-noise details from its chip and restores all from the ignored modal', () => {
    const events: string[] = [];
    const noisySummary: DiffSummary = {
      ...summary(),
      layoutNoiseFiltered: 2,
      layoutNoiseItems: [{ side: 'original', reason: 'page-number', source: 'body', count: 2, text: '第 1 页' }]
    };
    const { host } = renders.render(
      <DiffNavigator
        {...navigatorActions}
        documents={{ A: createEmptyDocument(), B: createEmptyDocument() }}
        summary={noisySummary}
        activeDiffCount={2}
        activeDiffIndex={1}
        ignoredDiffs={[item('diff-2', 2)]}
        canPrevious
        canNext
        onPrevious={() => undefined}
        onNext={() => undefined}
        onLocateIgnored={() => undefined}
        onRestoreIgnored={() => undefined}
        onRestoreAllIgnored={() => events.push('restoreAll')}
      />
    );

    const layoutChip = host.querySelector<HTMLButtonElement>('.summary-chip.layout-noise')!;
    act(() => layoutChip.click());
    expect(layoutChip.getAttribute('aria-expanded')).toBe('true');
    expect(document.body.textContent).toContain('第 1 页');
    act(() => layoutChip.click());
    expect(layoutChip.getAttribute('aria-expanded')).toBe('false');
    act(() => layoutChip.click());
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(layoutChip.getAttribute('aria-expanded')).toBe('false');

    const ignoredChip = host.querySelector<HTMLButtonElement>('.summary-chip.ignored')!;
    act(() => ignoredChip.click());
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(ignoredChip.getAttribute('aria-expanded')).toBe('false');
    act(() => ignoredChip.click());
    act(() => document.body.querySelector<HTMLButtonElement>('.ignored-diff-restore-all')?.click());
    expect(events).toEqual(['restoreAll']);
    expect(ignoredChip.getAttribute('aria-expanded')).toBe('false');
  });

  it('shows the restore-all state when every difference is ignored', () => {
    const events: string[] = [];
    const { host } = renders.render(
      <DiffNavigator
        {...navigatorActions}
        documents={{ A: createEmptyDocument(), B: createEmptyDocument() }}
        summary={summary()}
        activeDiffCount={0}
        activeDiffIndex={0}
        ignoredDiffs={[item('diff-1', 1), item('diff-2', 2), item('diff-3', 3)]}
        canPrevious={false}
        canNext={false}
        onPrevious={() => undefined}
        onNext={() => undefined}
        onLocateIgnored={() => undefined}
        onRestoreIgnored={() => undefined}
        onRestoreAllIgnored={() => events.push('restoreAll')}
      />
    );
    expect(host.textContent).toContain('差异 0/3');
    expect(host.textContent).toContain('当前差异已全部忽略');
    expect(host.querySelector('.ignored-empty + .navigator-export')?.textContent).toBe('导出');
    const restore = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
      button.textContent?.includes('恢复全部')
    );
    act(() => restore?.click());
    expect(events).toEqual(['restoreAll']);
  });

  it('locks body scrolling, traps focus, closes, and restores focus', () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    const entry = item('diff-2', 2);
    const onClose = () => undefined;
    const view = renders.render(
      <IgnoredDiffModal
        open={false}
        items={[entry]}
        onClose={onClose}
        onLocate={() => undefined}
        onRestore={() => undefined}
        onRestoreAll={() => undefined}
      />
    );
    view.rerender(
      <IgnoredDiffModal
        open
        items={[entry]}
        onClose={onClose}
        onLocate={() => undefined}
        onRestore={() => undefined}
        onRestoreAll={() => undefined}
      />
    );
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.activeElement).toBe(document.body.querySelector('.ignored-diff-close'));
    view.rerender(
      <IgnoredDiffModal
        open={false}
        items={[entry]}
        onClose={onClose}
        onLocate={() => undefined}
        onRestore={() => undefined}
        onRestoreAll={() => undefined}
      />
    );
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('runs ignored-difference actions and closes from the backdrop and Escape', () => {
    const events: string[] = [];
    renders.render(
      <IgnoredDiffModal
        open
        items={[item('diff-2', 2)]}
        onClose={() => events.push('close')}
        onLocate={(id) => events.push(`locate:${id}`)}
        onRestore={(id) => events.push(`restore:${id}`)}
        onRestoreAll={() => events.push('restoreAll')}
      />
    );

    act(() => document.body.querySelector<HTMLButtonElement>('.ignored-diff-row-actions button')?.click());
    act(() => document.body.querySelector<HTMLButtonElement>('.ignored-diff-row-actions .restore')?.click());
    act(() => document.body.querySelector<HTMLButtonElement>('.ignored-diff-restore-all')?.click());
    act(() => document.body.querySelector<HTMLElement>('.ignored-diff-overlay')?.click());
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });

    expect(document.body.textContent).toContain('旧条款');
    expect(events).toEqual(['locate:diff-2', 'restore:diff-2', 'restoreAll', 'close', 'close']);
  });

  it('renders layout-noise metadata and closes from every supported control', () => {
    const closes: string[] = [];
    renders.render(
      <LayoutNoiseModal
        open
        total={3}
        items={[{ side: 'original', reason: 'hint', source: 'native', count: 3, text: '内部资料' }]}
        onClose={() => closes.push('close')}
      />
    );

    expect(document.body.textContent).toContain('内部资料');
    expect(document.body.textContent).toContain('x3');
    expect(document.body.querySelector('.layout-noise-source')).toBeTruthy();

    act(() => document.body.querySelector<HTMLButtonElement>('.layout-noise-panel__close')?.click());
    act(() => document.body.querySelector<HTMLElement>('.layout-noise-overlay')?.click());
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(closes).toEqual(['close', 'close', 'close']);
  });

  it('toggles individual similar selections before submitting the batch', () => {
    const ignored: string[][] = [];
    renders.render(
      <SimilarDiffModal
        open
        current={item('diff-1', 1)}
        items={[
          { ...item('diff-2', 2), similarity: 0.9 },
          { ...item('diff-3', 3), similarity: 0.8 }
        ]}
        onClose={() => undefined}
        onLocate={() => undefined}
        onIgnore={(ids) => ignored.push(ids)}
      />
    );

    const currentBox = document.body.querySelector<HTMLInputElement>('.similar-diff-current input')!;
    const itemBoxes = document.body.querySelectorAll<HTMLInputElement>('.similar-diff-list input');
    expect(document.body.textContent).toContain('已选 3/3');
    act(() => currentBox.click());
    expect(document.body.textContent).toContain('已选 2/3');
    act(() => itemBoxes[1]?.click());
    expect(document.body.textContent).toContain('已选 1/3');
    act(() => itemBoxes[1]?.click());
    expect(document.body.textContent).toContain('已选 2/3');

    act(() => document.body.querySelector<HTMLButtonElement>('.similar-diff-footer .primary')?.click());
    expect(ignored).toEqual([['diff-2', 'diff-3']]);
  });

  it('labels blank preview sides with the empty placeholder', () => {
    renders.render(
      <IgnoredDiffModal
        open
        items={[{ id: 'diff-9', index: 9, kind: 'deleted', originalPreview: '', revisedPreview: '' }]}
        onClose={() => undefined}
        onLocate={() => undefined}
        onRestore={() => undefined}
        onRestoreAll={() => undefined}
      />
    );

    const previews = document.body.querySelectorAll('.ignored-diff-preview strong');
    expect(previews[0]?.textContent).toBe('无内容');
    expect(previews[1]?.textContent).toBe('无内容');
  });

  it('omits the source and count badges for a single body item', () => {
    renders.render(
      <LayoutNoiseModal
        open
        total={1}
        items={[{ side: 'revised', reason: 'page-number', source: 'body', count: 1, text: '第 2 页' }]}
        onClose={() => undefined}
      />
    );

    expect(document.body.querySelector('.layout-noise-source')).toBeNull();
    expect(document.body.querySelector('.layout-noise-count')).toBeNull();
    expect(document.body.textContent).toContain('修订文档');
    expect(document.body.textContent).toContain('页码');
  });

  it('selects, clears, locates, and submits a similar-difference batch', () => {
    const ignored: string[][] = [];
    const events: string[] = [];
    renders.render(
      <SimilarDiffModal
        open
        current={item('diff-1', 1)}
        items={[{ ...item('diff-2', 2), similarity: 0.9 }]}
        onClose={() => events.push('close')}
        onLocate={(id) => events.push(`locate:${id}`)}
        onIgnore={(ids) => ignored.push(ids)}
      />
    );

    const toggleAll = document.body.querySelector<HTMLButtonElement>('.similar-diff-footer .secondary');
    const submit = document.body.querySelector<HTMLButtonElement>('.similar-diff-footer .primary');
    act(() => toggleAll?.click());
    expect(submit?.disabled).toBe(true);
    act(() => toggleAll?.click());
    act(() => document.body.querySelector<HTMLButtonElement>('.similar-diff-locate')?.click());
    act(() => document.body.querySelector<HTMLButtonElement>('.similar-diff-footer .primary')?.click());
    expect(ignored).toEqual([['diff-1', 'diff-2']]);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(events).toEqual(['locate:diff-2', 'close']);
  });

  it('confirms or cancels from the confirmation dialog', () => {
    const events: string[] = [];
    renders.render(
      <ConfirmModal
        open
        title="开始新的比对"
        message="清空两份文档并开始新的比对吗？"
        confirmLabel="清空文档"
        cancelLabel="取消"
        onConfirm={() => events.push('confirm')}
        onCancel={() => events.push('cancel')}
      />
    );
    expect(document.body.querySelector('[role="alertdialog"]')).not.toBeNull();
    act(() => document.body.querySelector<HTMLButtonElement>('.confirm-dialog-confirm')?.click());
    act(() => document.body.querySelector<HTMLButtonElement>('.confirm-dialog-cancel')?.click());
    act(() => document.body.querySelector<HTMLButtonElement>('.confirm-dialog-close')?.click());
    act(() => document.body.querySelector<HTMLElement>('.confirm-dialog-overlay')?.click());
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(events).toEqual(['confirm', 'cancel', 'cancel', 'cancel', 'cancel']);
  });
});

function item(id: string, index: number) {
  return { id, index, kind: 'modified' as const, originalPreview: '旧条款', revisedPreview: '新条款' };
}

function summary(): DiffSummary {
  return {
    total: 3,
    inserted: 1,
    deleted: 1,
    modified: 1,
    similarity: 0.82,
    images: createEmptyImageComparisonSummary(),
    layoutNoiseFiltered: 0,
    layoutNoiseItems: []
  };
}
