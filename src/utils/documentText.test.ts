import { describe, expect, it } from 'vitest';
import { buildTextMapping, collapseWhitespace, normalizeText } from './documentText';

function bodyFromHtml(html: string): HTMLElement {
  return new DOMParser().parseFromString(html, 'text/html').body;
}

describe('documentText utilities', () => {
  it('maps explicit breaks independently from synthetic block boundaries', () => {
    const root = bodyFromHtml('<p>A<br>B<br><br>C</p>');
    const track = buildTextMapping(root);
    expect(track.text).toBe('A\nB\n\nC\n');
    expect([...track.mapping.breaks!.keys()]).toEqual([1, 3, 4]);
    expect([...track.mapping.breaks!.values()]).toEqual([...root.querySelectorAll('br')]);
    const collapsed = collapseWhitespace(track);
    expect(collapsed.text).toBe('A B C');
    expect([...collapsed.mapping.breaks!.keys()]).toEqual([1, 3]);
  });

  it('remaps image positions through collapsed and trailing whitespace', () => {
    const root = bodyFromHtml('<p>甲  <img>乙<img>   </p><img>');
    const track = collapseWhitespace(buildTextMapping(root));
    expect(track.text).toBe('甲乙');
    expect([...track.imageOffsets!.values()]).toEqual([1, 2, 2]);
    expect([...track.imageOffsets!.keys()]).toEqual([...root.querySelectorAll('img')]);
  });

  it('keeps image positions in documents without text', () => {
    const root = bodyFromHtml('<img><br>');
    const track = collapseWhitespace(buildTextMapping(root));
    expect(track.text).toBe('');
    expect([...track.imageOffsets!.values()]).toEqual([0]);
    expect(track.mapping.breaks!.size).toBe(0);
  });

  it.each(['👩\u200d💻', 'می\u200cروم', 'क्\u200dष'])(
    'preserves joining characters in %s and its DOM mapping',
    (text) => {
      const root = bodyFromHtml(`<p>${text}</p>`);
      const track = buildTextMapping(root);

      expect(root.textContent).toBe(text);
      expect(track.text).toBe(`${text}\n`);
      expect([...track.mapping.offsets.subarray(0, text.length)]).toEqual(
        Array.from({ length: text.length }, (_, index) => index)
      );
    }
  );

  it('collapses layout whitespace without removing ordinary English word spaces', () => {
    const track = buildTextMapping(bodyFromHtml('<p>邮箱： name@example. com</p><p>Example Corp Ltd</p>'));
    const collapsed = collapseWhitespace(track);

    expect(collapsed.text).toContain('邮箱：name@example.com');
    expect(collapsed.text).toContain('Example Corp Ltd');
  });

  it('keeps the space after a complete email so adjacent tokens stay separate', () => {
    const track = buildTextMapping(bodyFromHtml('<p>a@b.com c@d.com</p>'));
    const collapsed = collapseWhitespace(track);

    expect(collapsed.text).toContain('a@b.com c@d.com');
  });

  it('handles a long whitespace run without rescanning it for every character', () => {
    const track = buildTextMapping(bodyFromHtml(`<p>甲${' '.repeat(30_000)}乙</p>`));
    const started = performance.now();
    const collapsed = collapseWhitespace(track);

    expect(collapsed.text).toBe('甲乙');
    expect([...collapsed.mapping.offsets]).toEqual([0, 30_001]);
    expect(performance.now() - started).toBeLessThan(1_500);
  });

  it('preserves spaces throughout a long paragraph and recognizes its final structural marker', () => {
    const paragraph = 'alpha beta gamma '.repeat(5_000);
    const track = buildTextMapping(bodyFromHtml(`<p>${paragraph}说明1.2.3. Delta</p>`));
    expect(collapseWhitespace(track).text === `${paragraph.trimEnd()}说明1.2.3.Delta`).toBe(true);
  });

  it('normalizes full-width characters and punctuation while preserving case', () => {
    expect(normalizeText('ＡＢＣ“Test”—１２３', true)).toBe('ABC"Test"-123');
  });

  it('normalizes single-quote and low-quote variants to their ASCII forms', () => {
    expect(normalizeText('‚x‛ ‘y’ „z‟', true)).toBe(`'x' 'y' "z"`);
    expect(normalizeText('‚x‛', false)).toBe('‚x‛');
  });

  it('numbers ordered list items that the converter left unmarked', () => {
    const { text } = buildTextMapping(
      bodyFromHtml('<ol><li>First</li><li>Second</li></ol><ol start="9"><li>Ninth</li><li value="12">Twelfth</li></ol>')
    );

    expect(text).toContain('1. First');
    expect(text).toContain('2. Second');
    expect(text).toContain('9. Ninth');
    expect(text).toContain('12. Twelfth');
  });

  it('recognizes a marker inside diff markup without borrowing a nested list marker', () => {
    const body = bodyFromHtml(
      '<ol start="2"><li><del data-diff-id="diff-1"><span data-ddv-synthetic-list-number="true">2. </span>Gamma</del></li>' +
        '<li>Outer<ol><li><span data-mammoth-list-number="true">1. </span>Nested</li></ol></li></ol>'
    );
    const first = buildTextMapping(body).text;
    expect(buildTextMapping(body).text).toBe(first);
    expect(first).toBe('2. Gamma\n3. Outer\n1. Nested\n');
    expect(body.querySelectorAll('[data-ddv-synthetic-list-number]')).toHaveLength(2);
  });

  it('formats alphabetic and roman ordered list markers', () => {
    const { text } = buildTextMapping(
      bodyFromHtml(
        '<ol type="A" start="27"><li>Wide</li></ol>' +
          '<ol type="a"><li>Narrow</li></ol>' +
          '<ol type="I" start="49"><li>Late</li></ol>' +
          '<ol type="i" start="2"><li>Early</li></ol>'
      )
    );

    expect(text).toContain('AA. Wide');
    expect(text).toContain('a. Narrow');
    expect(text).toContain('XLIX. Late');
    expect(text).toContain('ii. Early');
  });

  it('keeps zero and negative list ordinals, including an explicit item reset', () => {
    const { text } = buildTextMapping(
      bodyFromHtml('<ol start="-1"><li>Minus</li><li>Zero</li><li value="0">Reset</li><li>Next</li></ol>')
    );
    expect(text).toBe('-1. Minus\n0. Zero\n0. Reset\n1. Next\n');
  });

  it('counts reversed lists using only their direct items and respects an explicit start', () => {
    const { text } = buildTextMapping(
      bodyFromHtml(
        '<ol reversed><li>Outer<ol><li>Nested</li></ol></li><li>Last</li></ol>' +
          '<ol reversed start="0"><li>Zero</li><li>Minus</li></ol>'
      )
    );
    expect(text).toContain('2. Outer\n1. Nested\n1. Last\n');
    expect(text).toContain('0. Zero\n-1. Minus\n');
  });

  it.each(['A', 'a', 'I', 'i'])('uses decimal fallback for non-positive %s markers', (type) => {
    const { text } = buildTextMapping(bodyFromHtml(`<ol type="${type}" start="0"><li>Zero</li></ol>`));
    expect(text).toBe('0. Zero\n');
  });

  it('uses decimal fallback for roman numbers above the supported range', () => {
    const { text } = buildTextMapping(bodyFromHtml('<ol type="I" start="4000"><li>Large</li></ol>'));
    expect(text).toBe('4000. Large\n');
  });

  it('starts a block at a row that follows a cell, where a separator already stands', () => {
    // A `<tr>` opening straight after a `</td>` finds the cell's own newline
    // already there. Skipping the boundary along with the newline meant no table
    // row ever started a block, so a whole table — and whatever followed it —
    // ran together into one, and an untouched footnote marker came out reported
    // as deleted on one side and inserted on the other.
    const { boundaries, text } = buildTextMapping(
      bodyFromHtml('<table><tr><td>甲</td><td>乙</td></tr><tr><td>丙</td></tr></table><p>丁</p>')
    );
    const blocks: string[] = [];
    let start = 0;
    for (const boundary of boundaries) {
      blocks.push(text.slice(start, boundary));
      start = boundary;
    }
    blocks.push(text.slice(start));

    // Cells stay together, rows do not, and the paragraph after the table is its
    // own block rather than part of the last row. The empties are the boundaries
    // that fall at the very start and end of the text.
    expect(blocks.map((block) => block.replace(/\n/g, '').trim()).filter(Boolean)).toEqual(['甲乙', '丙', '丁']);
  });

  it('keeps a list item whole, including the paragraph a converter wrapped it in', () => {
    // `resolveBodyBlock` picks the closest `li` ahead of any paragraph, so the
    // comparison has to cut at the same place: the item is the review unit, and
    // the number injected in front of it belongs to the item rather than to a
    // block of its own.
    const { boundaries, text } = buildTextMapping(
      bodyFromHtml('<ol><li><p>第一项</p></li><li><p>第二项</p></li></ol>')
    );
    const blocks: string[] = [];
    let start = 0;
    for (const boundary of boundaries) {
      blocks.push(text.slice(start, boundary));
      start = boundary;
    }
    blocks.push(text.slice(start));

    expect(blocks.map((block) => block.replace(/\n/g, '').trim()).filter(Boolean)).toEqual(['1. 第一项', '2. 第二项']);
  });

  it('leaves list items alone when a converted marker is already present', () => {
    const body = bodyFromHtml('<ol><li><span data-mammoth-list-number="true">1.</span> Kept</li></ol>');
    const { text } = buildTextMapping(body);

    expect(text).toContain('1. Kept');
    expect(body.querySelectorAll('.mammoth-list-number')).toHaveLength(0);
  });

  it('separates h6 headings and blockquotes with block boundaries', () => {
    const { boundaries, text } = buildTextMapping(
      bodyFromHtml('<h6>Subheading</h6><blockquote>Quoted clause</blockquote><p>After</p>')
    );
    const blocks: string[] = [];
    let start = 0;
    for (const boundary of boundaries) {
      blocks.push(text.slice(start, boundary));
      start = boundary;
    }
    blocks.push(text.slice(start));

    expect(blocks.map((block) => block.replace(/\n/g, '').trim()).filter(Boolean)).toEqual([
      'Subheading',
      'Quoted clause',
      'After'
    ]);
  });
});
