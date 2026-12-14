import { describe, expect, it } from 'vitest';
import {
  compareDocuments,
  createEmptyLayoutNoiseBySide,
  type LayoutNoiseBySide,
  type CompareOptions
} from './diffEngine';
import type { LayoutNoiseHints } from '@/utils/layoutNoise';
import { DEFAULT_SEMANTIC_LABELS } from '@/utils/semanticDiff';

const DEFAULT_OPTIONS: CompareOptions = {
  granularity: 'char',
  ignoreSpaces: true,
  ignoreFullHalfWidth: true,
  filterLayoutNoise: false,
  layoutNoise: createEmptyLayoutNoiseBySide()
};

describe('compareDocuments', () => {
  it.each([true, false])(
    'retains one list marker per repaired table item with ignoreSpaces=%s',
    async (ignoreSpaces) => {
      const cell = (start: number, text: string) =>
        `<table><tr><td>条款</td><td><ol start="${start}"><li>${text}</li></ol></td></tr></table>`;
      const result = await compareDocuments(cell(1, 'Alpha'), cell(2, 'Gamma'), {
        ...DEFAULT_OPTIONS,
        granularity: 'word',
        ignoreSpaces
      });
      const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
      const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;
      expect(original.querySelector('li')?.textContent).toBe('1. Alpha');
      expect(revised.querySelector('li')?.textContent).toBe('2. Gamma');
      for (const root of [original, revised]) {
        expect(root.querySelectorAll('[data-ddv-synthetic-list-number]')).toHaveLength(1);
        expect(root.querySelector('del del, ins ins')).toBeNull();
      }
      expect(result.summary).toMatchObject({ total: 2, modified: 2 });
    }
  );

  it('detects a list start changing from zero to one with identical item text', async () => {
    const result = await compareDocuments(
      '<ol start="0"><li>付款条款</li></ol>',
      '<ol start="1"><li>付款条款</li></ol>',
      DEFAULT_OPTIONS
    );
    expect(result.summary).toMatchObject({ total: 1, modified: 1 });
    expect(result.originalHtml).toContain('>0<');
    expect(result.revisedHtml).toContain('>1<');
  });

  it.each([
    [
      'link target',
      '<a href="https://old.example">入口</a>',
      '<a href="https://new.example">入口</a>',
      'Link: https://old.example',
      'Link: https://new.example'
    ],
    ['link removal', '<a href="#definition">入口</a>', '入口', 'Link: #definition', 'Link: No link'],
    ['link addition', '入口', '<a href="#definition">入口</a>', 'Link: No link', 'Link: #definition'],
    ['superscript', 'm2', 'm<sup>2</sup>', 'Normal text', 'Superscript'],
    ['subscript', 'H2O', 'H<sub>2</sub>O', 'Normal text', 'Subscript'],
    ['script type', 'm<sup>2</sup>', 'm<sub>2</sub>', 'Superscript', 'Subscript']
  ])('compares %s while retaining text-only similarity', async (_name, left, right, leftLabel, rightLabel) => {
    for (const wrap of [
      (html: string) => `<p>${html}</p>`,
      (html: string) => `<table><tr><td>值</td><td>${html}</td></tr></table>`
    ]) {
      const result = await compareDocuments(wrap(left), wrap(right), DEFAULT_OPTIONS);
      const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
      const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;
      expect(result.summary).toMatchObject({ total: 1, modified: 1, similarity: 1 });
      expect(original.querySelector('del[data-diff-semantic]')?.getAttribute('data-diff-semantic')).toBe(leftLabel);
      expect(revised.querySelector('ins[data-diff-semantic]')?.getAttribute('data-diff-semantic')).toBe(rightLabel);
      expect(original.querySelector('del')?.dataset.diffId).toBe(revised.querySelector('ins')?.dataset.diffId);
    }
  });

  it.each(['char', 'word', 'semantic'] as const)(
    'retains semantic differences beside repaired table text (%s)',
    async (granularity) => {
      const result = await compareDocuments(
        '<table><tr><td>条款</td><td><a href="https://old.example">入口</a>旧内容</td></tr></table>',
        '<table><tr><td>条款</td><td><a href="https://new.example">入口</a>新内容补充</td></tr></table>',
        { ...DEFAULT_OPTIONS, granularity }
      );
      const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
      const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;
      expect(original.querySelector('a > del[data-diff-semantic]')?.textContent).toBe('入口');
      expect(revised.querySelector('a > ins[data-diff-semantic]')?.textContent).toBe('入口');
      expect(original.textContent).toBe('条款入口旧内容');
      expect(revised.textContent).toBe('条款入口新内容补充');
      expect(original.querySelector('del del')).toBeNull();
      expect(revised.querySelector('ins ins')).toBeNull();
    }
  );

  it('keeps semantic markers separate from coarse text repair in a long table cell', async () => {
    const prefix = '正文'.repeat(1100);
    const label = '付款入口说明'.repeat(10);
    const cell = (href: string, first: string, last: string) =>
      `<table><tr><td>条款</td><td>${prefix}${first}<a href="${href}">${label}</a>${last}</td></tr></table>`;
    const result = await compareDocuments(
      cell('https://old.example', '旧', '末'),
      cell('https://new.example', '新', '尾'),
      DEFAULT_OPTIONS
    );
    const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
    const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;
    expect(original.querySelector('a > del[data-diff-semantic]')?.textContent).toBe(label);
    expect(revised.querySelector('a > ins[data-diff-semantic]')?.textContent).toBe(label);
    expect(original.querySelector('del del')).toBeNull();
    expect(revised.querySelector('ins ins')).toBeNull();
    expect(original.textContent).toBe(`条款${prefix}旧${label}末`);
    expect(revised.textContent).toBe(`条款${prefix}新${label}尾`);
  });

  it.each([true, false])('marks an explicit English line break with ignoreSpaces=%s', async (ignoreSpaces) => {
    for (const wrap of [
      (html: string) => `<p>${html}</p>`,
      (html: string) => `<table><tr><td>${html}</td></tr></table>`
    ]) {
      const result = await compareDocuments(wrap('A<br>B'), wrap('AB'), {
        ...DEFAULT_OPTIONS,
        ignoreSpaces,
        semanticLabels: { ...DEFAULT_SEMANTIC_LABELS, lineBreak: '换行' }
      });
      const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
      expect(result.summary).toMatchObject({ total: 1, deleted: 1 });
      expect(original.querySelectorAll('del[data-diff-line-break] > br')).toHaveLength(1);
      expect(original.querySelector('[data-diff-line-break]')?.getAttribute('aria-label')).toBe('换行');
      expect(original.textContent).toBe('AB');
      expect(result.summary.similarity).toBeCloseTo(ignoreSpaces ? 2 / 3 : 3 / 4);
    }
  });

  it('respects ignored CJK layout breaks and preserves them when whitespace is significant', async () => {
    const left = '<p>甲<br>乙</p>';
    const right = '<p>甲乙</p>';
    expect((await compareDocuments(left, right, DEFAULT_OPTIONS)).summary.total).toBe(0);
    const result = await compareDocuments(left, right, { ...DEFAULT_OPTIONS, ignoreSpaces: false });
    expect(result.summary.total).toBe(1);
    expect(result.originalHtml).toContain('data-diff-line-break');
  });

  it.each([
    ['<p>A<br></p>', '<p>A</p>'],
    ['<p>A</p>', '<p>A<br></p>']
  ])('distinguishes a trailing explicit break from a synthetic paragraph separator', async (left, right) => {
    const result = await compareDocuments(left, right, { ...DEFAULT_OPTIONS, ignoreSpaces: false });
    expect(result.summary.total).toBe(1);
    expect(result.originalHtml + result.revisedHtml).toContain('data-diff-line-break');
    expect((await compareDocuments(left, right, DEFAULT_OPTIONS)).summary.total).toBe(0);
  });

  it('does not treat styling or a stable link as a semantic change', async () => {
    const result = await compareDocuments(
      '<p><a href="https://same.example"><strong>付款入口</strong></a></p>',
      '<p><a href="https://same.example" title="提示"><em>付款</em>入口</a></p>',
      DEFAULT_OPTIONS
    );
    expect(result.summary.total).toBe(0);
  });

  it('keeps a unique image moved across distant clauses as one review item', async () => {
    const image = '<p><img data-ddv-image-id="a" src="blob:a"></p>';
    const clauses = Array.from({ length: 8 }, (_, index) => `<p>第${index + 1}条：合同义务。</p>`).join('');
    const descriptor = { hash: 'same', width: 10, height: 10, byteLength: 100 };
    const result = await compareDocuments(image + clauses, clauses + image, {
      ...DEFAULT_OPTIONS,
      images: { original: new Map([['a', descriptor]]), revised: new Map([['a', descriptor]]) },
      imageLabel: '图片'
    });
    expect(result.summary).toMatchObject({ total: 1, modified: 1, similarity: 1, images: { moved: 1, paired: 1 } });
    const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
    const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;
    expect(original.querySelector('del')?.dataset.diffId).toBe(revised.querySelector('ins')?.dataset.diffId);
    expect(original.querySelector('img')?.getAttribute('data-ddv-image-change')).toBe('moved');
  });

  it.each([
    ['paragraph', (text: string) => `<p>${text}</p>`],
    ['table cell', (text: string) => `<table><tr><td>标签</td><td>${text}</td></tr></table>`]
  ])('preserves and compares joining characters in a %s', async (_name, wrap) => {
    const result = await compareDocuments(wrap('می\u200cروم'), wrap('میروم'), DEFAULT_OPTIONS);
    const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
    const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;

    expect(result.summary.total).toBe(1);
    expect(original.textContent).toContain('می\u200cروم');
    expect(revised.textContent).toContain('میروم');
    expect(original.querySelector('del')?.textContent).toContain('\u200c');
  });

  it('highlights complete emoji without inserting broken surrogate text nodes', async () => {
    const result = await compareDocuments('<p>状态😀正常</p>', '<p>状态😁正常</p>', DEFAULT_OPTIONS);
    const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
    const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;

    expect(original.querySelector('del')?.textContent).toBe('😀');
    expect(revised.querySelector('ins')?.textContent).toBe('😁');
    for (const root of [original, revised]) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) expect(node.textContent?.isWellFormed()).toBe(true);
    }
  });

  it('keeps a joined emoji intact when the same document is compared', async () => {
    const text = '开发👩\u200d💻团队';
    const result = await compareDocuments(`<p>${text}</p>`, `<p>${text}</p>`, DEFAULT_OPTIONS);

    expect(result.summary.total).toBe(0);
    expect(new DOMParser().parseFromString(result.originalHtml, 'text/html').body.textContent).toBe(text);
    expect(new DOMParser().parseFromString(result.revisedHtml, 'text/html').body.textContent).toBe(text);
  });

  it('compares equation structure even when the text is unchanged', async () => {
    const result = await compareDocuments(
      '<p><math><msup><mi>x</mi><mn>2</mn></msup></math></p>',
      '<p><math><msub><mi>x</mi><mn>2</mn></msub></math></p>',
      DEFAULT_OPTIONS
    );
    const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
    const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;

    expect(result.summary).toMatchObject({ total: 1, modified: 1, inserted: 0, deleted: 0 });
    expect(original.querySelector('del > math > msup')).not.toBeNull();
    expect(revised.querySelector('ins > math > msub')).not.toBeNull();
    expect(original.querySelector('math ins, math del')).toBeNull();
    expect(revised.querySelector('math ins, math del')).toBeNull();
    expect(revised.querySelector('msub')?.namespaceURI).toBe('http://www.w3.org/1998/Math/MathML');
  });

  it.each(['insert', 'delete'])('aligns an equation %s without changing the following equations', async (operation) => {
    const equation = (text: string) => `<p><math><mi>${text}</mi></math></p>`;
    const original = equation('x') + equation('y');
    const revised = equation('z') + original;
    const inserting = operation === 'insert';
    const result = await compareDocuments(
      inserting ? original : revised,
      inserting ? revised : original,
      DEFAULT_OPTIONS
    );
    const changed = new DOMParser().parseFromString(
      inserting ? result.revisedHtml : result.originalHtml,
      'text/html'
    ).body;

    expect(result.summary).toMatchObject({
      total: 1,
      inserted: inserting ? 1 : 0,
      modified: 0,
      deleted: inserting ? 0 : 1
    });
    expect(changed.querySelectorAll('ins, del')).toHaveLength(1);
    expect(changed.querySelector('ins math, del math')?.textContent).toBe('z');
  });

  it('does not include an unchanged equation in surrounding text edits', async () => {
    const math = '<math><mfrac><mi>x</mi><mn>2</mn></mfrac></math>';
    const result = await compareDocuments(`<p>旧${math}旧</p>`, `<p>新${math}新</p>`, DEFAULT_OPTIONS);
    const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;

    expect(result.summary.total).toBeGreaterThan(0);
    expect(revised.querySelector('math')?.closest('ins, del')).toBeNull();
    expect(revised.querySelector('math')?.outerHTML).toBe(math);
  });

  it('preserves equation differences when a table cell is repaired', async () => {
    const result = await compareDocuments(
      '<table><tr><td>值</td><td><math><mi>x</mi></math></td></tr></table>',
      '<table><tr><td>值</td><td><math><mi>y</mi></math>说明</td></tr></table>',
      DEFAULT_OPTIONS
    );
    const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
    const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;

    expect(original.querySelector('del > math')?.textContent).toBe('x');
    expect(revised.querySelector('ins > math')?.textContent).toBe('y');
    expect(revised.querySelector('math ins, math del')).toBeNull();
  });

  it('ignores equation alignment, attribute order and formatting whitespace', async () => {
    const result = await compareDocuments(
      '<p><math style="text-align: center" display="block"><mfrac><mi>x</mi><mn>2</mn></mfrac></math></p>',
      '<p><math display="inline" style="text-align: left">\n<mfrac><mi>x</mi><mn>2</mn></mfrac>\n</math></p>',
      DEFAULT_OPTIONS
    );

    expect(result.summary.total).toBe(0);
    expect(result.revisedHtml).not.toContain('<ins');
  });

  // Phases hand the main thread back between them, which is also where a
  // superseded run gets to stop instead of finishing work nobody will read.
  it('stops instead of comparing when the run has already been superseded', async () => {
    const compare = new AbortController();
    compare.abort();

    await expect(
      compareDocuments('<p>abc</p>', '<p>axc</p>', { ...DEFAULT_OPTIONS, signal: compare.signal })
    ).rejects.toThrow('Comparison superseded');
  });

  it('summarizes a replacement and reports normalized similarity', async () => {
    const phases: string[] = [];
    const result = await compareDocuments('<p>abc</p>', '<p>axc</p>', {
      ...DEFAULT_OPTIONS,
      onProgress: (phase) => phases.push(phase)
    });
    expect(phases).toEqual(['preparing', 'text', 'images', 'finalizing']);

    expect(result.summary).toMatchObject({
      total: 1,
      inserted: 0,
      deleted: 0,
      modified: 1
    });
    expect(result.summary.similarity).toBeCloseTo(2 / 3, 5);
    expect(result.originalHtml).toContain('<del data-diff-id="diff-1">b</del>');
    expect(result.revisedHtml).toContain('<ins data-diff-id="diff-1">x</ins>');
  });

  it('preserves insertion and deletion as one-sided review differences', async () => {
    const deleted = await compareDocuments('<p>before</p>', '<p></p>', DEFAULT_OPTIONS);
    const inserted = await compareDocuments('<p></p>', '<p>after</p>', DEFAULT_OPTIONS);

    expect(deleted.summary).toMatchObject({ total: 1, deleted: 1, inserted: 0, modified: 0 });
    expect(deleted.originalHtml).toContain('<del data-diff-id="diff-1">before</del>');
    expect(deleted.revisedHtml).not.toMatch(/<(?:ins|del)\b/);
    expect(inserted.summary).toMatchObject({ total: 1, deleted: 0, inserted: 1, modified: 0 });
    expect(inserted.revisedHtml).toContain('<ins data-diff-id="diff-1">after</ins>');
    expect(inserted.originalHtml).not.toMatch(/<(?:ins|del)\b/);
  });

  it('keeps table and body changes as separate review differences', async () => {
    const result = await compareDocuments(
      '<table><tr><td>旧表</td></tr></table><p>旧文</p>',
      '<table><tr><td>新表</td></tr></table><p>新文</p>',
      DEFAULT_OPTIONS
    );

    expect(result.summary).toMatchObject({
      total: 2,
      inserted: 0,
      deleted: 0,
      modified: 2
    });

    const originalIds = [...result.originalHtml.matchAll(/<del data-diff-id="(diff-\d+)">/g)].map((match) => match[1]);
    const revisedIds = [...result.revisedHtml.matchAll(/<ins data-diff-id="(diff-\d+)">/g)].map((match) => match[1]);

    expect(originalIds).toHaveLength(2);
    expect(revisedIds).toEqual(originalIds);
    expect(new Set(originalIds).size).toBe(2);
  });

  it('pairs a label moved by a table row split while keeping new cell text separate', async () => {
    const result = await compareDocuments(
      '<table><tr><td>行标签</td><td>值A</td></tr><tr><td>说明</td></tr></table>',
      '<table><tr><td></td><td>值A</td></tr><tr><td>行标签</td></tr><tr><td>说明新增内容</td></tr></table>',
      DEFAULT_OPTIONS
    );

    expect(result.summary).toMatchObject({
      total: 2,
      inserted: 1,
      deleted: 0,
      modified: 1
    });

    const originalMovedId = result.originalHtml.match(/<del data-diff-id="(diff-\d+)">行标签<\/del>/)?.[1];
    const revisedMovedId = result.revisedHtml.match(/<ins data-diff-id="(diff-\d+)">行标签<\/ins>/)?.[1];
    const insertedId = result.revisedHtml.match(/<ins data-diff-id="(diff-\d+)">新增内容<\/ins>/)?.[1];

    expect(originalMovedId).toBe(revisedMovedId);
    expect(insertedId).not.toBe(originalMovedId);
  });

  it.each([
    ['paragraphs', '<p>甲旧</p><p>乙旧</p>', '<p>甲新</p><p>乙新</p>'],
    ['list items', '<ol><li>甲旧</li><li>乙旧</li></ol>', '<ol><li>甲新</li><li>乙新</li></ol>'],
    ['headings', '<h2>甲旧</h2><h2>乙旧</h2>', '<h2>甲新</h2><h2>乙新</h2>'],
    ['direct divs', '<div>甲旧</div><div>乙旧</div>', '<div>甲新</div><div>乙新</div>']
  ])('keeps adjacent %s as separate review differences', async (_name, original, revised) => {
    const result = await compareDocuments(original, revised, DEFAULT_OPTIONS);

    expect(result.summary).toMatchObject({
      total: 2,
      inserted: 0,
      deleted: 0,
      modified: 2
    });
  });

  it('uses table rows as review boundaries while keeping cells in one row together', async () => {
    const separateRows = await compareDocuments(
      '<table><tr><td>甲旧</td></tr><tr><td>乙旧</td></tr></table>',
      '<table><tr><td>甲新</td></tr><tr><td>乙新</td></tr></table>',
      DEFAULT_OPTIONS
    );
    const sameRow = await compareDocuments(
      '<table><tr><td>甲旧</td><td>乙旧</td></tr></table>',
      '<table><tr><td>甲新</td><td>乙新</td></tr></table>',
      DEFAULT_OPTIONS
    );

    expect(separateRows.summary.total).toBe(2);
    expect(sameRow.summary.total).toBe(1);
  });

  it.each([true, false])('detects number changes across cell boundaries (ignoreSpaces: %s)', async (ignoreSpaces) => {
    const result = await compareDocuments(
      '<table><tr><td>项目 A</td><td>1</td><td>23</td></tr></table>',
      '<table><tr><td>项目 A</td><td>12</td><td>3</td></tr></table>',
      { ...DEFAULT_OPTIONS, ignoreSpaces }
    );
    expect(result.summary).toMatchObject({ total: 1, modified: 1 });
    expect(result.summary.similarity).toBeLessThan(1);
    const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
    const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;
    expect(original.querySelector('td:nth-child(3) del')?.textContent).toBe('2');
    expect(revised.querySelector('td:nth-child(2) ins')?.textContent).toBe('2');
  });

  it('detects moved cell boundaries without a stable label, including after an inserted row', async () => {
    const result = await compareDocuments(
      '<table><tr><td>1</td><td>23</td></tr></table>',
      '<table><tr><td>新行</td><td>新增值</td></tr><tr><td>12</td><td>3</td></tr></table>',
      DEFAULT_OPTIONS
    );
    const original = new DOMParser().parseFromString(result.originalHtml, 'text/html').body;
    const revised = new DOMParser().parseFromString(result.revisedHtml, 'text/html').body;
    expect(original.querySelector('td:nth-child(2) del')?.textContent).toBe('2');
    expect(revised.querySelector('tr:nth-child(2) td:first-child ins')?.textContent).toBe('2');
    expect(result.summary.modified).toBeGreaterThan(0);
    expect(result.summary.inserted).toBeGreaterThan(0);
  });

  it('keeps ordinary word spaces significant while repairing cells with repeated labels', async () => {
    const result = await compareDocuments(
      '<table><tr><td>名称</td><td>ExampleCorp</td></tr><tr><td>名称</td><td>Keep</td></tr></table>',
      '<table><tr><td>名称</td><td>Example Corp</td></tr><tr><td>名称</td><td>Keep</td></tr></table>',
      DEFAULT_OPTIONS
    );
    expect(result.summary.total).toBe(1);
    expect(result.revisedHtml).toContain('<ins data-diff-id="diff-1"> </ins>');
  });

  it('does not report textless table layout changes as differences', async () => {
    const emptyRow = await compareDocuments(
      '<table><tr><td>内容A</td></tr></table>',
      '<table><tr><td>内容A</td></tr><tr><td></td></tr></table>',
      DEFAULT_OPTIONS
    );
    const mergedCells = await compareDocuments(
      '<table><tr><td>内容A</td><td>内容B</td></tr></table>',
      '<table><tr><td colspan="2">内容A内容B</td></tr></table>',
      DEFAULT_OPTIONS
    );
    const changedRowSpan = await compareDocuments(
      '<table><tr><td rowspan="2">内容A</td><td>内容B</td></tr><tr><td>内容C</td></tr></table>',
      '<table><tr><td>内容A</td><td>内容B</td></tr><tr><td>内容C</td></tr></table>',
      DEFAULT_OPTIONS
    );

    expect(emptyRow.summary.total).toBe(0);
    expect(mergedCells.summary.total).toBe(0);
    expect(changedRowSpan.summary.total).toBe(0);
    expect(emptyRow.revisedHtml).not.toMatch(/<(?:ins|del)\b/);
    expect(mergedCells.originalHtml).not.toMatch(/<(?:ins|del)\b/);
    expect(mergedCells.revisedHtml).not.toMatch(/<(?:ins|del)\b/);
  });

  it('does not report empty block insertion as a difference', async () => {
    const emptyParagraph = await compareDocuments('<p>内容A</p>', '<p>内容A</p><p></p>', DEFAULT_OPTIONS);
    const emptyTable = await compareDocuments('<p>内容A</p>', '<p>内容A</p><table></table>', DEFAULT_OPTIONS);

    expect(emptyParagraph.summary.total).toBe(0);
    expect(emptyTable.summary.total).toBe(0);
    expect(emptyParagraph.revisedHtml).not.toMatch(/<(?:ins|del)\b/);
    expect(emptyTable.revisedHtml).not.toMatch(/<(?:ins|del)\b/);
  });

  it('suppresses broad table-grid normalization when row text is stable', async () => {
    const originalRows = Array.from(
      { length: 5 },
      (_, index) => `<tr><td colspan="2">行${index}</td><td>值${index}</td></tr>`
    ).join('');
    const revisedRows = Array.from(
      { length: 5 },
      (_, index) => `<tr><td>行${index}</td><td colspan="2">值${index}</td></tr>`
    ).join('');

    const result = await compareDocuments(
      `<table>${originalRows}</table>`,
      `<table>${revisedRows}</table>`,
      DEFAULT_OPTIONS
    );

    expect(result.summary.total).toBe(0);
    expect(result.originalHtml).not.toMatch(/<(?:ins|del)\b/);
    expect(result.revisedHtml).not.toMatch(/<(?:ins|del)\b/);
  });

  it('treats one table split into multiple tables as layout normalization', async () => {
    const result = await compareDocuments(
      '<table><tr><td>行A</td></tr><tr><td>行B</td></tr><tr><td>行C</td></tr><tr><td>行D</td></tr></table>',
      '<table><tr><td>行A</td></tr><tr><td>行B</td></tr></table><table><tr><td>行C</td></tr><tr><td>行D</td></tr></table>',
      DEFAULT_OPTIONS
    );

    expect(result.summary.total).toBe(0);
    expect(result.originalHtml).not.toMatch(/<(?:ins|del)\b/);
    expect(result.revisedHtml).not.toMatch(/<(?:ins|del)\b/);
  });

  it('keeps an existing table aligned when another table is inserted before it', async () => {
    const result = await compareDocuments(
      '<table><tr><td>内容旧</td></tr></table>',
      '<table><tr><td>新增表</td></tr></table><table><tr><td>内容新</td></tr></table>',
      DEFAULT_OPTIONS
    );

    expect(result.summary).toMatchObject({
      total: 2,
      inserted: 1,
      deleted: 0,
      modified: 1
    });
    expect([...result.revisedHtml.matchAll(/data-diff-id="(diff-\d+)"/g)].map((match) => match[1])).toEqual([
      'diff-1',
      'diff-2'
    ]);
  });

  it('uses full-width normalization but keeps case differences', async () => {
    const sameWidth = await compareDocuments('<p>１２３</p>', '<p>123</p>', DEFAULT_OPTIONS);
    const differentCase = await compareDocuments('<p>ABC</p>', '<p>abc</p>', DEFAULT_OPTIONS);

    expect(sameWidth.summary.total).toBe(0);
    expect(sameWidth.summary.similarity).toBe(1);
    expect(differentCase.summary.total).toBe(1);
  });

  it('filters converted footer text when it matches layout hints', async () => {
    const result = await compareDocuments('<p>正文内容</p>', '<p>正文内容</p><p>示例公司保密页脚</p>', {
      ...DEFAULT_OPTIONS,
      filterLayoutNoise: true,
      layoutNoise: createLayoutNoiseWithHints({ exact: ['示例公司保密页脚'], fragments: [] })
    });

    expect(result.summary.total).toBe(0);
    expect(result.summary.layoutNoiseFiltered).toBe(1);
    expect(result.summary.layoutNoiseItems).toEqual([
      {
        side: 'revised',
        reason: 'hint',
        source: 'body',
        text: '示例公司保密页脚',
        count: 1
      }
    ]);
    expect(result.revisedHtml).not.toContain('公司保密页脚');
  });

  it('retains native header and footer hints from both documents in filter details', async () => {
    const layoutNoise = createEmptyLayoutNoiseBySide();
    layoutNoise.original.nativeItems = [
      { reason: 'hint', text: '基准保密页眉' },
      { reason: 'hint', text: '基准保密页眉' },
      { reason: 'hint', text: '第 1 页' }
    ];
    layoutNoise.revised.nativeItems = [{ reason: 'hint', text: '修订保密页脚' }];

    const result = await compareDocuments('<p>正文内容</p>', '<p>正文内容</p>', {
      ...DEFAULT_OPTIONS,
      filterLayoutNoise: true,
      layoutNoise
    });

    expect(result.summary.total).toBe(0);
    expect(result.summary.layoutNoiseFiltered).toBe(4);
    expect(result.summary.layoutNoiseItems).toEqual([
      { side: 'original', reason: 'hint', source: 'native', text: '基准保密页眉', count: 2 },
      { side: 'original', reason: 'hint', source: 'native', text: '第 1 页', count: 1 },
      { side: 'revised', reason: 'hint', source: 'native', text: '修订保密页脚', count: 1 }
    ]);
  });

  it('keeps native header and footer details in the summary when layout filtering is disabled', async () => {
    const layoutNoise = createEmptyLayoutNoiseBySide();
    layoutNoise.original.nativeItems = [{ reason: 'hint', text: '基准保密页眉' }];
    layoutNoise.revised.nativeItems = [{ reason: 'hint', text: '修订保密页脚' }];

    const result = await compareDocuments('<p>正文内容</p>', '<p>正文内容</p>', {
      ...DEFAULT_OPTIONS,
      layoutNoise
    });

    expect(result.summary.total).toBe(0);
    expect(result.summary.layoutNoiseFiltered).toBe(2);
    expect(result.summary.layoutNoiseItems).toEqual([
      { side: 'original', reason: 'hint', source: 'native', text: '基准保密页眉', count: 1 },
      { side: 'revised', reason: 'hint', source: 'native', text: '修订保密页脚', count: 1 }
    ]);
  });

  it('compares repeated confidentiality obligations when layout filtering is enabled', async () => {
    const clauses = (years: number) => `<p>双方承担保密义务，期限为${years}年。</p>`.repeat(2);
    const result = await compareDocuments(clauses(1), clauses(3), { ...DEFAULT_OPTIONS, filterLayoutNoise: true });
    expect(result.summary).toMatchObject({ total: 2, modified: 2, layoutNoiseFiltered: 0 });
    expect(result.originalHtml).toContain('保密义务');
    expect(result.revisedHtml).toContain('保密义务');
  });

  it('filters converted footer lines by stable hint fragments', async () => {
    const result = await compareDocuments(
      '<p>正文内容</p>',
      '<p>正文内容</p><p>第4/5页示例联系人:张三；联系电话:13800000000；邮箱:review@examp1e.com</p>',
      {
        ...DEFAULT_OPTIONS,
        filterLayoutNoise: true,
        layoutNoise: createLayoutNoiseWithHints({
          exact: ['第3/5页示例联系人：张三；联系电话：13800000000；邮箱：review@example.com'],
          fragments: ['示例联系人：张三', '联系电话：13800000000', '邮箱：review@example.com']
        })
      }
    );

    expect(result.summary.total).toBe(0);
    expect(result.summary.layoutNoiseFiltered).toBe(1);
    expect(result.summary.layoutNoiseItems[0]).toMatchObject({
      side: 'revised',
      reason: 'hint',
      source: 'body'
    });
  });

  it('keeps body contact lines that only share footer fragments', async () => {
    const bodyContact = '供应商:示例科技有限公司地址:示例市示例路1号联系人:张三邮箱:review@example.com电话:13800000000';
    const result = await compareDocuments(`<p>${bodyContact}</p>`, `<p>${bodyContact}</p>`, {
      ...DEFAULT_OPTIONS,
      filterLayoutNoise: true,
      layoutNoise: createLayoutNoiseWithHints({
        exact: ['第3/5页示例联系人：张三；联系电话：13800000000；邮箱：review@example.com'],
        fragments: ['示例联系人：张三', '联系电话：13800000000', '邮箱：review@example.com']
      })
    });

    expect(result.summary.total).toBe(0);
    expect(result.summary.layoutNoiseFiltered).toBe(0);
    expect(result.originalHtml).toContain('示例科技有限公司');
  });

  it('does not filter converted footer lines when layout filtering is disabled', async () => {
    const result = await compareDocuments(
      '<p>正文内容</p>',
      '<p>正文内容</p><p>第4/5页示例联系人:张三；联系电话:13800000000；邮箱:review@examp1e.com</p>',
      {
        ...DEFAULT_OPTIONS,
        layoutNoise: createLayoutNoiseWithHints({
          exact: ['第3/5页示例联系人：张三；联系电话：13800000000；邮箱：review@example.com'],
          fragments: ['示例联系人：张三', '联系电话：13800000000', '邮箱：review@example.com']
        })
      }
    );

    expect(result.summary.total).toBe(1);
    expect(result.summary.layoutNoiseFiltered).toBe(0);
  });

  it('filters repeated layout text when layout filtering is enabled', async () => {
    const result = await compareDocuments(
      '<p>第一段</p><p>第二段</p>',
      '<p>第一段</p><p>内部资料</p><p>第二段</p><p>内部资料</p>',
      {
        ...DEFAULT_OPTIONS,
        filterLayoutNoise: true
      }
    );

    expect(result.summary.total).toBe(0);
    expect(result.summary.layoutNoiseFiltered).toBe(2);
    expect(result.summary.layoutNoiseItems).toEqual([
      { side: 'revised', reason: 'repeated-layout-text', source: 'body', text: '内部资料', count: 2 }
    ]);
  });
});

/**
 * Images reach the comparison as fingerprints because the markup only carries
 * object URLs by then. These check that they come out the far end as ordinary
 * differences — numbered, scoped and counted alongside the text ones.
 */
describe('compareDocuments with image fingerprints', () => {
  const figure = (id: string) => `<p><img data-ddv-image-id="${id}" src="${id}" alt="figure"></p>`;

  function descriptors(original: Record<string, string>, revised: Record<string, string>): CompareOptions['images'] {
    const table = (entries: Record<string, string>) =>
      new Map(Object.entries(entries).map(([src, hash]) => [src, { hash, width: 400, height: 300, byteLength: 2048 }]));

    return { original: table(original), revised: table(revised) };
  }

  const undrawable = (id: string) => `<p><img data-ddv-image-id="${id}" data-ddv-unrenderable="" alt="公式"></p>`;

  /**
   * What a metafile really produces: a hash and nothing else. `readImageHeader`
   * does not parse EMF, so there are no dimensions and never a visual descriptor.
   */
  function undrawableDescriptors(original: string, revised: string): CompareOptions['images'] {
    const metafile = (id: string, hash: string) => new Map([[id, { hash, width: 0, height: 0, byteLength: 10256 }]]);

    return { original: metafile('a', original), revised: metafile('b', revised) };
  }

  it('reports nothing for an image whose bytes did not change', async () => {
    // Different object URLs on the two sides, as always: only the fingerprint
    // can say it is the same image.
    const result = await compareDocuments(figure('blob:a'), figure('blob:b'), {
      ...DEFAULT_OPTIONS,
      images: descriptors({ 'blob:a': 'same' }, { 'blob:b': 'same' })
    });

    expect(result.summary.total).toBe(0);
    expect(result.summary.images).toMatchObject({ paired: 1, revised: 0 });
  });

  it('reports a replaced figure as one difference on both sides', async () => {
    const result = await compareDocuments(figure('blob:a'), figure('blob:b'), {
      ...DEFAULT_OPTIONS,
      images: descriptors({ 'blob:a': 'before' }, { 'blob:b': 'after' }),
      imageLabel: '图片'
    });

    expect(result.summary).toMatchObject({ total: 1, modified: 1 });
    expect(result.summary.images).toMatchObject({ paired: 1, revised: 1 });
    // Renumbered into the text diff's own sequence, which is what lets the
    // reader step through both kinds of difference without knowing the
    // difference.
    expect(result.originalHtml).toContain('<del data-diff-id="diff-1" data-diff-image="图片 400×300">');
    expect(result.revisedHtml).toContain('<ins data-diff-id="diff-1" data-diff-image="图片 400×300">');
  });

  it('reports an added figure on the revised side alone', async () => {
    const result = await compareDocuments(figure('blob:a'), figure('blob:a2') + figure('blob:new'), {
      ...DEFAULT_OPTIONS,
      images: descriptors({ 'blob:a': 'kept' }, { 'blob:a2': 'kept', 'blob:new': 'added' })
    });

    expect(result.summary).toMatchObject({ total: 1, inserted: 1 });
    expect(result.summary.images).toMatchObject({ inserted: 1, revised: 0 });
    expect(result.originalHtml).not.toContain('<del');
  });

  it('numbers an image difference in document order among the text ones', async () => {
    const result = await compareDocuments(
      `<p>前言甲</p>${figure('blob:a')}<p>结语</p>`,
      `<p>前言乙</p>${figure('blob:b')}<p>结语</p>`,
      { ...DEFAULT_OPTIONS, images: descriptors({ 'blob:a': 'before' }, { 'blob:b': 'after' }) }
    );

    expect(result.summary.total).toBe(2);
    expect(result.originalHtml.indexOf('diff-1')).toBeLessThan(result.originalHtml.indexOf('diff-2'));
    expect(result.originalHtml).toContain('data-diff-id="diff-2" data-diff-image');
  });

  it('keeps a figure difference out of an adjacent text difference', async () => {
    // The merge pass bridges nearby edits across short gaps. An image
    // contributes no characters, so without `img` blocking the bridge the two
    // edits either side of this figure would swallow it into one difference.
    const result = await compareDocuments(`<p>甲${figure('blob:a')}乙</p>`, `<p>丙${figure('blob:b')}丁</p>`, {
      ...DEFAULT_OPTIONS,
      images: descriptors({ 'blob:a': 'before' }, { 'blob:b': 'after' })
    });

    expect(result.summary.images).toMatchObject({ revised: 1 });
    expect(result.originalHtml).toContain('data-diff-image');
  });

  it('leaves images alone when no fingerprints were taken', async () => {
    const result = await compareDocuments(figure('blob:a'), figure('blob:b'), DEFAULT_OPTIONS);

    expect(result.summary.total).toBe(0);
    expect(result.summary.images).toMatchObject({ paired: 0, revised: 0 });
  });

  it('reports a changed figure that cannot be drawn, and says so', async () => {
    // An EMF equation keeps its fingerprint and loses its source, so the bytes
    // still answer the only question that matters. Before this it changed in
    // silence: no element, no marker, nothing.
    const result = await compareDocuments(undrawable('a'), undrawable('b'), {
      ...DEFAULT_OPTIONS,
      images: undrawableDescriptors('before', 'after'),
      imageLabel: '图片',
      unrenderableImageLabel: '（无法预览）'
    });

    expect(result.summary).toMatchObject({ total: 1, modified: 1 });
    expect(result.summary.images).toMatchObject({ paired: 1, revised: 1 });
    // No dimensions to report — a metafile header is not one this reader parses —
    // so the label has to carry the reason instead.
    expect(result.originalHtml).toContain('data-diff-image="图片 （无法预览）"');
  });

  it('reports nothing for an undrawable figure whose bytes are unchanged', async () => {
    const result = await compareDocuments(undrawable('a'), undrawable('b'), {
      ...DEFAULT_OPTIONS,
      images: undrawableDescriptors('same', 'same')
    });

    expect(result.summary.total).toBe(0);
    expect(result.summary.images).toMatchObject({ paired: 1, revised: 0 });
  });
});

function createLayoutNoiseWithHints(hints: LayoutNoiseHints): LayoutNoiseBySide {
  const layoutNoise = createEmptyLayoutNoiseBySide();
  layoutNoise.original.hints = hints;

  return layoutNoise;
}
