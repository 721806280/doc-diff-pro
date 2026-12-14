import { describe, expect, it } from 'vitest';
import type { DiffTuple } from '@/types/diff';
import { buildTextMapping, collapseWhitespace } from './documentText';
import { applyDiffMarkup } from './diffMarkup';

function bodyFromHtml(html: string): HTMLElement {
  return new DOMParser().parseFromString(html, 'text/html').body;
}

function diff(operation: -1 | 0 | 1, text: string, groupId?: string): DiffTuple {
  const item = [operation, text] as DiffTuple;
  item.groupId = groupId;
  return item;
}

describe('applyDiffMarkup', () => {
  it('merges and removes empty inline ancestors within a detached root', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p><span>ab</span><em>cd</em></p>';
    applyDiffMarkup(root, buildTextMapping(root).mapping, [diff(-1, 'abcd', 'diff-1'), diff(0, '\n')], -1, 'del');
    expect(root.innerHTML).toBe('<p><del data-diff-id="diff-1"><span>ab</span><em>cd</em></del></p>');
  });

  it('preserves an inline ancestor that still holds a textless MathML element after merging', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p><span><math><mspace width="1em"></mspace></math>ab</span><em>cd</em></p>';
    applyDiffMarkup(root, buildTextMapping(root).mapping, [diff(-1, 'abcd', 'diff-1'), diff(0, '\n')], -1, 'del');
    expect(root.querySelector('math mspace')).not.toBeNull();
    expect(root.querySelector('del')?.textContent).toBe('abcd');
  });

  it('merges one diff group across inline text-node boundaries', () => {
    const dom = bodyFromHtml('<p>hello <strong>world</strong></p>');
    const mapping = buildTextMapping(dom).mapping;
    const diffs = [diff(0, 'hel'), diff(-1, 'lo wor', 'diff-1'), diff(0, 'ld\n')];

    applyDiffMarkup(dom, mapping, diffs, -1, 'del');

    expect(dom.innerHTML).toBe('<p>hel<del data-diff-id="diff-1">lo <strong>wor</strong></del><strong>ld</strong></p>');
  });

  it('keeps adjacent diff groups separate within one text node', () => {
    const dom = bodyFromHtml('<p>abcdef</p>');
    const mapping = buildTextMapping(dom).mapping;
    const diffs = [diff(0, 'a'), diff(-1, 'bc', 'diff-1'), diff(-1, 'de', 'diff-2'), diff(0, 'f\n')];

    applyDiffMarkup(dom, mapping, diffs, -1, 'del');

    expect(dom.innerHTML).toBe('<p>a<del data-diff-id="diff-1">bc</del><del data-diff-id="diff-2">de</del>f</p>');
  });

  it('merges same-group fragments separated by a short bridge', () => {
    const dom = bodyFromHtml('<p><span>1.2. </span>Alpha</p>');
    const mapping = collapseWhitespace(buildTextMapping(dom)).mapping;
    const diffs = [diff(-1, '1.2.Al', 'diff-1'), diff(0, 'pha\n')];

    applyDiffMarkup(dom, mapping, diffs, -1, 'del');

    expect(dom.innerHTML).toBe('<p><del data-diff-id="diff-1"><span>1.2. </span>Al</del>pha</p>');
  });

  it('keeps same-group fragments separate when the bridge is meaningful text', () => {
    const dom = bodyFromHtml('<p>ab middle cd</p>');
    const mapping = buildTextMapping(dom).mapping;
    const diffs = [diff(-1, 'ab', 'diff-1'), diff(0, ' middle '), diff(-1, 'cd', 'diff-1'), diff(0, '\n')];

    applyDiffMarkup(dom, mapping, diffs, -1, 'del');

    expect(dom.innerHTML).toBe('<p><del data-diff-id="diff-1">ab</del> middle <del data-diff-id="diff-1">cd</del></p>');
  });

  it('keeps same-group fragments separate across a block boundary', () => {
    const dom = bodyFromHtml('<div>ab<p>x</p>cd</div>');
    const mapping = buildTextMapping(dom).mapping;
    const diffs = [diff(-1, 'ab', 'diff-1'), diff(0, '\nx\n'), diff(-1, 'cd', 'diff-1'), diff(0, '\n')];

    applyDiffMarkup(dom, mapping, diffs, -1, 'del');

    expect(dom.innerHTML).toBe(
      '<div><del data-diff-id="diff-1">ab</del><p>x</p><del data-diff-id="diff-1">cd</del></div>'
    );
  });

  it('merges into a fragment nested one inline level deeper', () => {
    const dom = bodyFromHtml('<p>ab<em>-cd</em></p>');
    const mapping = buildTextMapping(dom).mapping;
    const diffs = [diff(-1, 'ab', 'diff-1'), diff(0, '-'), diff(-1, 'cd', 'diff-1'), diff(0, '\n')];

    applyDiffMarkup(dom, mapping, diffs, -1, 'del');

    expect(dom.innerHTML).toBe('<p><del data-diff-id="diff-1">ab<em>-cd</em></del></p>');
  });

  it('collapses a run of same-group fragments in one pass', () => {
    const dom = bodyFromHtml('<p>abXcdYef</p>');
    const mapping = buildTextMapping(dom).mapping;
    const diffs = [
      diff(-1, 'ab', 'diff-1'),
      diff(0, 'X'),
      diff(-1, 'cd', 'diff-1'),
      diff(0, 'Y'),
      diff(-1, 'ef', 'diff-1'),
      diff(0, '\n')
    ];

    applyDiffMarkup(dom, mapping, diffs, -1, 'del');

    expect(dom.innerHTML).toBe('<p><del data-diff-id="diff-1">abXcdYef</del></p>');
  });

  it('merges siblings of a list wrapper, which is not itself a merge container', () => {
    const dom = bodyFromHtml('<ul>ab-cd</ul>');
    const mapping = buildTextMapping(dom).mapping;
    const diffs = [diff(-1, 'ab', 'diff-1'), diff(0, '-'), diff(-1, 'cd', 'diff-1')];

    applyDiffMarkup(dom, mapping, diffs, -1, 'del');

    expect(dom.innerHTML).toBe('<ul><del data-diff-id="diff-1">ab-cd</del></ul>');
  });
});
