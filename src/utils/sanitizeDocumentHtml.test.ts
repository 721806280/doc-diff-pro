import { describe, expect, it, vi } from 'vitest';
import { isAllowedStyleDeclaration, sanitizeDocumentHtml } from './sanitizeDocumentHtml';

describe('sanitizeDocumentHtml', () => {
  it('removes stylesheets and image-valued declarations while retaining list and border formatting', async () => {
    const sanitized = await sanitizeDocumentHtml(
      '<p>hi</p><style>.app-header { display: none; }</style>' +
        '<math><style>.math-hide { display: none; }</style><mi>a</mi></math>' +
        '<p style=\'border: 1px solid red; border-image-outset: 1px; border-image-source: url("https://tracker.example/a"); ' +
        'list-style-image: url("https://tracker.example/b"); list-style-type: square; ' +
        "list-style-position: inside'>item</p>"
    );
    const body = new DOMParser().parseFromString(sanitized, 'text/html').body;
    const style = body.querySelectorAll('p')[1]!.style;
    expect(body.querySelector('style')).toBeNull();
    expect(sanitized).not.toContain('.app-header');
    expect(sanitized).not.toContain('.math-hide');
    expect(sanitized).not.toContain('tracker.example');
    expect(style.getPropertyValue('border-top')).toBe('1px solid red');
    expect(style.getPropertyValue('border-right')).toBe('1px solid red');
    expect(style.getPropertyValue('border-bottom')).toBe('1px solid red');
    expect(style.getPropertyValue('border-left')).toBe('1px solid red');
    expect(style.getPropertyValue('border-image-outset')).toBe('');
    expect(style.getPropertyValue('border-image-source')).toBe('');
    expect(style.getPropertyValue('list-style-image')).toBe('');
    expect(style.listStyleType).toBe('square');
    expect(style.listStylePosition).toBe('inside');
  });

  it('rejects border-image, list-style-image, and CSS Images 4 URL functions directly', () => {
    expect(isAllowedStyleDeclaration('border-image-source', 'image-set("https://tracker.example/a" 1x)')).toBe(false);
    expect(isAllowedStyleDeclaration('border-image', 'linear-gradient(red, blue) 1')).toBe(false);
    expect(isAllowedStyleDeclaration('list-style-image', 'image-set("https://tracker.example/b" 1x)')).toBe(false);
    expect(isAllowedStyleDeclaration('list-style', 'square')).toBe(false);
    expect(isAllowedStyleDeclaration('color', 'image-set("https://tracker.example/c" 1x)')).toBe(false);
    expect(isAllowedStyleDeclaration('color', '-webkit-image-set("https://tracker.example/d" 1x)')).toBe(false);
    expect(isAllowedStyleDeclaration('color', 'image("https://tracker.example/e")')).toBe(false);
    expect(isAllowedStyleDeclaration('color', 'src("https://tracker.example/f")')).toBe(false);
    expect(isAllowedStyleDeclaration('border-top-width', '1px')).toBe(true);
    expect(isAllowedStyleDeclaration('list-style-type', 'square')).toBe(true);
    expect(isAllowedStyleDeclaration('list-style-position', 'inside')).toBe(true);
  });

  it('keeps safe MathML while removing executable markup and inline SVG', async () => {
    const body = new DOMParser().parseFromString(
      await sanitizeDocumentHtml(
        '<math onclick="alert(1)"><msup><mi href="javascript:alert(1)">x</mi><mn>2</mn></msup>' +
          '<script>alert(1)</script></math><svg onload="alert(1)"><circle/></svg>'
      ),
      'text/html'
    ).body;

    expect(body.querySelector('msup')?.namespaceURI).toBe('http://www.w3.org/1998/Math/MathML');
    expect(body.querySelector('math')?.textContent).toBe('x2');
    expect(body.querySelector('script, svg, [onclick], [onload], [href]')).toBeNull();
  });

  it('preserves equation argument slots and safe alignment styles', async () => {
    const body = new DOMParser().parseFromString(
      await sanitizeDocumentHtml(
        '<p style="text-align: center"><math display="block" style="text-align: right; position: fixed; background: url(https://tracker.example)">' +
          '<mfrac><mrow></mrow><mn>2</mn></mfrac></math></p>'
      ),
      'text/html'
    ).body;

    expect(body.querySelector('mfrac')?.children).toHaveLength(2);
    expect(body.querySelector('p')?.style.textAlign).toBe('center');
    expect(body.querySelector('math')?.getAttribute('style')).toContain('text-align: right');
    expect(body.querySelector('math')?.getAttribute('style')).not.toMatch(/position|url\(/);
  });

  it('removes executable markup and unsafe URLs', async () => {
    const sanitized = await sanitizeDocumentHtml(
      '<p onclick="alert(1)">正文<script>alert(1)</script></p>' +
        '<a href="javascript:alert(1)">链接</a>' +
        '<img src="https://tracker.example/pixel.png" onerror="alert(1)">'
    );
    const body = new DOMParser().parseFromString(sanitized, 'text/html').body;

    expect(body.querySelector('script')).toBeNull();
    expect(body.querySelector('p')?.hasAttribute('onclick')).toBe(false);
    expect(body.querySelector('a')?.hasAttribute('href')).toBe(false);
    expect(body.querySelector('a')?.rel).toBe('noopener noreferrer');
    expect(body.querySelector('img')?.hasAttribute('src')).toBe(false);
    expect(body.querySelector('img')?.hasAttribute('onerror')).toBe(false);
  });

  it('keeps document structure and embedded raster images', async () => {
    const imageSource = 'data:image/png;base64,iVBORw0KGgo=';
    const sanitized = await sanitizeDocumentHtml(
      `<h2>标题</h2><table><tbody><tr><td>内容</td></tr></tbody></table><img src="${imageSource}" alt="图">`
    );
    const body = new DOMParser().parseFromString(sanitized, 'text/html').body;

    expect(body.querySelector('h2')?.textContent).toBe('标题');
    expect(body.querySelector('td')?.textContent).toBe('内容');
    expect(body.querySelector('img')?.getAttribute('src')).toBe(imageSource);
  });

  it('keeps a metafile figure for comparison while marking it undrawable', async () => {
    // Word stores OLE previews and equations as EMF, which no browser renders.
    // Stripping the payload here would mean the figure could never be compared
    // either, and an unreported change to a figure is worse than one that cannot
    // be shown. The parse takes the bytes and removes the source right after.
    const emf = 'data:image/x-emf;base64,AQAAAGwAAAA=';
    const body = new DOMParser().parseFromString(
      await sanitizeDocumentHtml(`<p><img src="${emf}" alt="公式"></p>`),
      'text/html'
    ).body;
    const image = body.querySelector('img');

    expect(image?.getAttribute('src')).toBe(emf);
    expect(image?.hasAttribute('data-ddv-unrenderable')).toBe(true);
  });

  it('keeps an SVG image source so OLE object icons remain visible', async () => {
    // The converter renders embedded-object icons (an inserted spreadsheet,
    // for example) as `data:image/svg+xml`. Browsers draw image-context SVG
    // without running any script it might carry, so it is safe to keep and
    // stripping it would erase every embedded file's icon.
    const svg = 'data:image/svg+xml;base64,PHN2Zy8+';
    const body = new DOMParser().parseFromString(
      await sanitizeDocumentHtml(`<p><img src="${svg}" alt="矢量"></p>`),
      'text/html'
    ).body;
    const image = body.querySelector('img');

    expect(image?.getAttribute('src')).toBe(svg);
    expect(image?.hasAttribute('data-ddv-unrenderable')).toBe(false);
  });

  it('still strips an image whose type is neither drawable nor comparable', async () => {
    const body = new DOMParser().parseFromString(
      await sanitizeDocumentHtml('<p><img src="data:image/x-unknown;base64,AAAA" alt="未知"></p>'),
      'text/html'
    ).body;
    const image = body.querySelector('img');

    expect(image?.hasAttribute('src')).toBe(false);
    expect(image?.hasAttribute('data-ddv-unrenderable')).toBe(false);
  });

  it('keeps document formatting styles but drops overlay and network-capable ones', async () => {
    const sanitized = await sanitizeDocumentHtml(
      '<p style="color: rgb(255, 0, 0); font-weight: 700; position: fixed; z-index: 9999">正文</p>' +
        '<p style="background-image: url(https://tracker.example/pixel.png)">追踪</p>' +
        '<table><tbody><tr><td style="text-align: center; border-top-width: 1px">单元格</td></tr></tbody></table>'
    );
    const body = new DOMParser().parseFromString(sanitized, 'text/html').body;
    const [formatted, tracked] = Array.from(body.querySelectorAll('p'));

    expect(formatted?.style.getPropertyValue('color')).not.toBe('');
    expect(formatted?.style.getPropertyValue('font-weight')).toBe('700');
    expect(formatted?.style.getPropertyValue('position')).toBe('');
    expect(formatted?.style.getPropertyValue('z-index')).toBe('');
    // Nothing survived, so the attribute goes with it.
    expect(tracked?.hasAttribute('style')).toBe(false);
    expect(body.querySelector('td')?.style.getPropertyValue('text-align')).toBe('center');
  });

  it('keeps safe links and MathML but removes inline SVG', async () => {
    const sanitized = await sanitizeDocumentHtml(
      '<a href="https://example.com/report">报告</a>' +
        '<svg><a href="javascript:alert(1)"><text>x</text></a></svg>' +
        '<math><mtext>formula</mtext></math>'
    );
    const body = new DOMParser().parseFromString(sanitized, 'text/html').body;

    expect(body.querySelector('a')?.getAttribute('href')).toBe('https://example.com/report');
    expect(body.querySelector('a')?.rel).toBe('noopener noreferrer');
    expect(body.querySelector('svg')).toBeNull();
    expect(body.querySelector('math')?.textContent).toBe('formula');
  });

  it('retries dompurify loading after a transient initialization failure', async () => {
    vi.resetModules();
    const real = await import('dompurify');
    let fail = true;
    vi.doMock('dompurify', () => ({
      default: (root: typeof window) => {
        if (fail) {
          fail = false;
          throw new Error('DOMPurify init failed');
        }
        return real.default(root);
      }
    }));
    try {
      const fresh = await import('./sanitizeDocumentHtml');
      await expect(fresh.sanitizeDocumentHtml('<p>first</p>')).rejects.toThrow('DOMPurify init failed');
      await expect(fresh.sanitizeDocumentHtml('<p>second<script>alert(1)</script></p>')).resolves.toBe('<p>second</p>');
    } finally {
      vi.doUnmock('dompurify');
      vi.resetModules();
    }
  });
});
