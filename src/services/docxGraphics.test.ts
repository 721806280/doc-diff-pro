import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { createEmptyGraphicsReport, graphicsReportTotal, scanDocxParts } from './docxGraphics';

/**
 * Builds a zip by hand so the parser is exercised against bytes rather than a
 * library's idea of them, and so both the stored and deflated paths are covered.
 */
function zip(files: Record<string, string>, options: { deflate?: boolean } = {}): ArrayBuffer {
  const encoder = new TextEncoder();
  const local: number[] = [];
  const central: number[] = [];
  let offset = 0;

  const uint16 = (value: number) => [value & 0xff, (value >>> 8) & 0xff];
  const uint32 = (value: number) => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];

  for (const [name, content] of Object.entries(files)) {
    const raw = encoder.encode(content);
    const stored = options.deflate ? new Uint8Array(deflateRawSync(raw)) : raw;
    const method = options.deflate ? 8 : 0;
    const nameBytes = Array.from(encoder.encode(name));

    const header = [
      ...uint32(0x04034b50),
      ...uint16(20),
      ...uint16(0),
      ...uint16(method),
      ...uint16(0),
      ...uint16(0),
      ...uint32(0),
      ...uint32(stored.length),
      ...uint32(raw.length),
      ...uint16(nameBytes.length),
      ...uint16(0),
      ...nameBytes,
      ...stored
    ];

    central.push(
      ...uint32(0x02014b50),
      ...uint16(20),
      ...uint16(20),
      ...uint16(0),
      ...uint16(method),
      ...uint16(0),
      ...uint16(0),
      ...uint32(0),
      ...uint32(stored.length),
      ...uint32(raw.length),
      ...uint16(nameBytes.length),
      ...uint16(0),
      ...uint16(0),
      ...uint16(0),
      ...uint16(0),
      ...uint32(0),
      ...uint32(offset),
      ...nameBytes
    );

    local.push(...header);
    offset += header.length;
  }

  const end = [
    ...uint32(0x06054b50),
    ...uint16(0),
    ...uint16(0),
    ...uint16(Object.keys(files).length),
    ...uint16(Object.keys(files).length),
    ...uint32(central.length),
    ...uint32(offset),
    ...uint16(0)
  ];

  return new Uint8Array([...local, ...central, ...end]).buffer;
}

const CHART_DRAWING =
  '<w:drawing><wp:inline><a:graphic><a:graphicData uri="...chart"><c:chart r:id="rId9"/>' +
  '</a:graphicData></a:graphic></wp:inline></w:drawing>';
const PICTURE_DRAWING =
  '<w:drawing><wp:inline><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="rId8"/>' +
  '</pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>';

function bodyPartXml(body: string, root = 'document'): string {
  return `<w:${root}
      xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
      xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
      xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
      xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
      xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"
      xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"
      xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
      xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
      xmlns:v="urn:schemas-microsoft-com:vml"
      xmlns:o="urn:schemas-microsoft-com:office:office"
    >${root === 'document' ? `<w:body>${body}</w:body>` : body}</w:${root}>`;
}

function documentWith(body: string): Record<string, string> {
  return {
    '[Content_Types].xml': '<Types/>',
    'word/document.xml': bodyPartXml(body)
  };
}

describe('scanDocxParts', () => {
  it('retains earlier entries when the final central-directory filename is truncated', async () => {
    const archive = zip({
      'word/document.xml': bodyPartXml(CHART_DRAWING),
      'word/header1.xml': bodyPartXml(CHART_DRAWING, 'hdr')
    });
    const view = new DataView(archive);
    const directory = view.getUint32(archive.byteLength - 6, true);
    const second = directory + 46 + 'word/document.xml'.length;
    view.setUint16(second + 28, 0xffff, true);
    expect((await scanDocxParts(archive)).graphics.nativeGraphics).toBe(1);
  });

  it('skips an entry that declares oversized XML while retaining the other body parts', async () => {
    const archive = zip({
      'word/document.xml': bodyPartXml(CHART_DRAWING),
      'word/header1.xml': bodyPartXml(CHART_DRAWING, 'hdr')
    });
    const view = new DataView(archive);
    const directory = view.getUint32(archive.byteLength - 6, true);
    view.setUint32(directory + 24, 16 * 1024 * 1024 + 1, true);
    expect((await scanDocxParts(archive)).graphics.nativeGraphics).toBe(1);
  });

  it('cancels oversized inflation even when the directory understates the XML size', async () => {
    const archive = zip(
      {
        'word/document.xml': bodyPartXml(CHART_DRAWING + ' '.repeat(16 * 1024 * 1024)),
        'word/header1.xml': bodyPartXml(CHART_DRAWING, 'hdr')
      },
      { deflate: true }
    );
    const view = new DataView(archive);
    const directory = view.getUint32(archive.byteLength - 6, true);
    view.setUint32(directory + 24, 1, true);
    expect(archive.byteLength).toBeLessThan(100_000);
    expect((await scanDocxParts(archive)).graphics.nativeGraphics).toBe(1);
  });

  it('counts a drawing Word rendered itself, which the converter drops in silence', async () => {
    // The case that motivates the whole module: mammoth collects the `pic:pic`
    // descendants of a drawing, so a chart yields neither an element nor a
    // warning, and would otherwise be invisible.
    const report = (await scanDocxParts(zip(documentWith(CHART_DRAWING)))).graphics;

    expect(report.nativeGraphics).toBe(1);
    expect(graphicsReportTotal(report)).toBe(1);
  });

  it('leaves ordinary pictures alone, since those are already compared', async () => {
    const report = (await scanDocxParts(zip(documentWith(PICTURE_DRAWING)))).graphics;

    expect(report).toEqual(createEmptyGraphicsReport());
  });

  it('separates pictures from native graphics in one document', async () => {
    const report = (await scanDocxParts(zip(documentWith(PICTURE_DRAWING + CHART_DRAWING + PICTURE_DRAWING)))).graphics;

    expect(report.nativeGraphics).toBe(1);
  });

  it.each(['transitional', 'strict'])('recognizes renamed namespace prefixes in %s OOXML', async (format) => {
    const files = documentWith(
      CHART_DRAWING +
        PICTURE_DRAWING +
        '<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath>' +
        '<w:object><v:shape><v:imagedata r:id="rId4" o:title="Sheet1"/></v:shape>' +
        '<o:OLEObject ProgID="Excel.Sheet.12"/></w:object>' +
        '<w:ins w:id="1"/><w:del w:id="2">' +
        CHART_DRAWING +
        '</w:del><mc:AlternateContent><mc:Choice Requires="wps">' +
        CHART_DRAWING +
        '<w:ins w:id="3"/></mc:Choice><mc:Fallback>' +
        PICTURE_DRAWING +
        '</mc:Fallback></mc:AlternateContent>'
    );
    let xml = files['word/document.xml']!;
    if (format === 'strict') {
      xml = xml
        .replaceAll(
          'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
          'http://purl.oclc.org/ooxml/wordprocessingml/main'
        )
        .replaceAll(
          'http://schemas.openxmlformats.org/officeDocument/2006/',
          'http://purl.oclc.org/ooxml/officeDocument/'
        )
        .replaceAll('http://schemas.openxmlformats.org/drawingml/2006/', 'http://purl.oclc.org/ooxml/drawingml/');
    }
    files['word/document.xml'] = xml
      .replace(/xmlns:(w|r|wp|a|pic|c|m|mc|v|o)=/g, 'xmlns:$1alias=')
      .replace(/\b(w|r|wp|a|pic|c|m|mc|v|o):/g, '$1alias:');

    expect(await scanDocxParts(zip(files))).toEqual({
      graphics: {
        nativeGraphics: 1,
        embeddedObjects: 1,
        formulas: 1,
        embeddedObjectKinds: [{ progId: 'Excel.Sheet.12', title: 'Sheet1' }]
      },
      revisions: { insertions: 1, deletions: 1 }
    });
  });

  it('recognizes the default namespace and ignores familiar prefixes bound to other namespaces', async () => {
    const files = documentWith(CHART_DRAWING + PICTURE_DRAWING + '<w:ins w:id="1"/>');
    // Word attributes still need their own prefix: default namespaces apply to
    // element names only.
    files['word/document.xml'] = files['word/document.xml']!.replace(/(<\/?)w:/g, '$1')
      .replace('xmlns:w=', 'xmlns="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w=')
      .replace('</body>', '<foreign xmlns:w="urn:other"><w:drawing/><w:ins/><w:del/></foreign></body>');

    expect(await scanDocxParts(zip(files))).toEqual({
      graphics: { ...createEmptyGraphicsReport(), nativeGraphics: 1 },
      revisions: { insertions: 1, deletions: 0 }
    });
  });

  it('scans the converted fallback without counting unused graphics or revisions', async () => {
    const report = await scanDocxParts(
      zip(
        documentWith(
          `<mc:AlternateContent><mc:Choice Requires="wps">${CHART_DRAWING}<w:del w:id="1"/>` +
            '</mc:Choice><mc:Fallback><w:ins w:id="2">' +
            PICTURE_DRAWING +
            '</w:ins></mc:Fallback></mc:AlternateContent>'
        )
      )
    );

    expect(report.graphics).toEqual(createEmptyGraphicsReport());
    expect(report.revisions).toEqual({ insertions: 1, deletions: 0 });
  });

  it('selects alternate-content fallbacks in the default namespace', async () => {
    const report = await scanDocxParts(
      zip(
        documentWith(
          '<AlternateContent xmlns="http://schemas.openxmlformats.org/markup-compatibility/2006">' +
            `<Choice Requires="wps">${CHART_DRAWING}<w:del w:id="1"/></Choice>` +
            `<Fallback><w:ins w:id="2">${PICTURE_DRAWING}</w:ins></Fallback></AlternateContent>`
        )
      )
    );

    expect(report.graphics).toEqual(createEmptyGraphicsReport());
    expect(report.revisions).toEqual({ insertions: 1, deletions: 0 });
  });

  it('ignores XML-like text in comments and CDATA', async () => {
    const report = await scanDocxParts(
      zip(
        documentWith(
          `<!-- ${CHART_DRAWING}<w:ins w:id="1"/> -->` +
            `<w:p><w:r><w:t><![CDATA[${CHART_DRAWING}<w:del w:id="2"/>]]></w:t></w:r></w:p>`
        )
      )
    );

    expect(report).toEqual({ graphics: createEmptyGraphicsReport(), revisions: { insertions: 0, deletions: 0 } });
  });

  it('resolves nested alternatives and ignores additional choices', async () => {
    const formula = '<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath>';
    const report = await scanDocxParts(
      zip(
        documentWith(
          `<mc:AlternateContent><mc:Choice Requires="wps">${CHART_DRAWING}</mc:Choice>` +
            `<mc:Choice Requires="m">${formula}</mc:Choice><mc:Fallback>` +
            `<mc:AlternateContent><mc:Choice Requires="wps">${CHART_DRAWING}</mc:Choice>` +
            `<mc:Fallback>${formula}</mc:Fallback></mc:AlternateContent>` +
            '</mc:Fallback></mc:AlternateContent>' +
            PICTURE_DRAWING
        )
      )
    );

    expect(report.graphics).toEqual({ ...createEmptyGraphicsReport(), formulas: 1 });
  });

  it.each(['', '<mc:Fallback/>', '<mc:Fallback> \n </mc:Fallback>'])(
    'still reports one missing graphic when no usable fallback exists: %s',
    async (fallback) => {
      const report = await scanDocxParts(
        zip(
          documentWith(
            `<mc:AlternateContent><mc:Choice Requires="wps">${CHART_DRAWING}</mc:Choice>` +
              `<mc:Choice Requires="wpg">${CHART_DRAWING}</mc:Choice>` +
              `${fallback}</mc:AlternateContent>`
          )
        )
      );

      expect(report.graphics).toEqual({ ...createEmptyGraphicsReport(), nativeGraphics: 1 });
    }
  );

  it('fails softly if alternate-content XML cannot be parsed', async () => {
    const report = await scanDocxParts(zip(documentWith(`<mc:AlternateContent>${CHART_DRAWING}`)));

    expect(report.graphics).toEqual(createEmptyGraphicsReport());
  });

  it.each(['baseline', 'revised'])('counts the source equation in the saved %s sample', async (side) => {
    const file = readFileSync(`public/samples/${side}.docx`);
    const report = await scanDocxParts(new Uint8Array(file).buffer);

    expect(report.graphics).toEqual({ ...createEmptyGraphicsReport(), formulas: 1 });
  });

  it('counts an embedded object once, not once per element', async () => {
    // An OLE object stores its own preview, so a single embedded equation is a
    // `w:object` wrapping a `v:imagedata` that points at an EMF. Counting both
    // reported a real document's three equations as six.
    const report = (
      await scanDocxParts(zip(documentWith('<w:object><v:shape><v:imagedata r:id="rId4"/></v:shape></w:object>')))
    ).graphics;

    expect(report.embeddedObjects).toBe(1);
  });

  it('reads each embedded object ProgID and preview title', async () => {
    // The ProgID and the preview's `o:title` both sit on the `w:object` markup,
    // so the kind can be named without walking the package's relationship parts.
    const report = (
      await scanDocxParts(
        zip(
          documentWith(
            '<w:object><v:shape><v:imagedata r:id="rId4" o:title="Sheet1"/></v:shape>' +
              '<o:OLEObject Type="Embed" ProgID="Excel.Sheet.12" r:id="rId8"/></w:object>' +
              '<w:object><v:shape><v:imagedata r:id="rId5"/></v:shape>' +
              '<o:OLEObject Type="Embed" ProgID="Equation.3" r:id="rId9"/></w:object>'
          )
        )
      )
    ).graphics;

    expect(report.embeddedObjects).toBe(2);
    expect(report.embeddedObjectKinds).toEqual([
      { progId: 'Excel.Sheet.12', title: 'Sheet1' },
      { progId: 'Equation.3', title: '' }
    ]);
  });

  it('lists a bare VML image outside any object as a picture, not an OLE kind', async () => {
    const report = (
      await scanDocxParts(
        zip(
          documentWith(
            '<w:object><v:shape><v:imagedata r:id="rId4"/></v:shape></w:object>' +
              '<w:p><v:shape><v:imagedata r:id="rId5"/></v:shape></w:p>'
          )
        )
      )
    ).graphics;

    expect(report.embeddedObjects).toBe(2);
    expect(report.embeddedObjectKinds).toEqual([
      { progId: '', title: '' },
      { progId: 'vml-image', title: '' }
    ]);
  });

  it('decodes embedded-object captions and accepts either XML attribute quote', async () => {
    const report = await scanDocxParts(
      zip(
        documentWith(
          "<w:object><v:shape><v:imagedata r:id='rId4' o:title='Sheet &amp; &quot;Plan&quot;'/></v:shape>" +
            "<o:OLEObject ProgID='Excel.Sheet.12'/></w:object>"
        )
      )
    );

    expect(report.graphics.embeddedObjects).toBe(1);
    expect(report.graphics.embeddedObjectKinds).toEqual([{ progId: 'Excel.Sheet.12', title: 'Sheet & "Plan"' }]);
  });

  it('counts a VML image standing outside any object as its own figure', async () => {
    const report = (
      await scanDocxParts(
        zip(
          documentWith(
            '<w:object><v:shape><v:imagedata r:id="rId4"/></v:shape></w:object>' +
              '<w:p><v:shape><v:imagedata r:id="rId5"/></v:shape></w:p>'
          )
        )
      )
    ).graphics;

    expect(report.embeddedObjects).toBe(2);
  });

  it('does not invent images from empty VML markers in a readable text box', async () => {
    const report = await scanDocxParts(
      zip(
        documentWith(
          '<w:pict><v:shape><v:imagedata o:title=""/><v:imagedata r:id=""></v:imagedata>' +
            '<v:textbox><w:txbxContent><w:p><w:r><w:t>履约资料归档说明</w:t></w:r></w:p>' +
            '</w:txbxContent></v:textbox></v:shape></w:pict>'
        )
      )
    );

    expect(report.graphics).toEqual(createEmptyGraphicsReport());
  });

  it('counts display and inline formulas in the same units as the converted output', async () => {
    // A displayed formula is an `m:oMath` inside an `m:oMathPara`, and an inline
    // one is not, so both shapes have to count as exactly one formula.
    const report = (
      await scanDocxParts(
        zip(
          documentWith(
            '<m:oMathPara><m:oMath><m:r><m:t>x</m:t></m:r></m:oMath></m:oMathPara>' +
              '<w:p><m:oMath><m:r><m:t>y</m:t></m:r></m:oMath></w:p>'
          )
        )
      )
    ).graphics;

    expect(report.formulas).toBe(2);
  });

  it('counts a display group once even when it contains several equations', async () => {
    const formula = '<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath>';
    const report = await scanDocxParts(
      zip(documentWith(`<m:oMathPara/><m:oMathPara>${formula}${formula}</m:oMathPara><w:p>${formula}</w:p>`))
    );

    expect(report.graphics.formulas).toBe(3);
  });

  it('scans headers and footers, which are converted alongside the body', async () => {
    const report = (
      await scanDocxParts(
        zip({
          ...documentWith(''),
          'word/header1.xml': bodyPartXml(CHART_DRAWING, 'hdr'),
          'word/footer2.xml': bodyPartXml(CHART_DRAWING, 'ftr')
        })
      )
    ).graphics;

    expect(report.nativeGraphics).toBe(2);
  });

  it('ignores parts that are not body content', async () => {
    const report = (await scanDocxParts(zip({ ...documentWith(''), 'word/styles.xml': CHART_DRAWING }))).graphics;

    expect(report.nativeGraphics).toBe(0);
  });

  it('reads deflated parts as well as stored ones', async () => {
    const report = (await scanDocxParts(zip(documentWith(CHART_DRAWING + CHART_DRAWING), { deflate: true }))).graphics;

    expect(report.nativeGraphics).toBe(2);
  });

  it('ignores end-record signatures embedded in a ZIP comment', async () => {
    const original = zip(documentWith(CHART_DRAWING));
    const archive = new Uint8Array(original.byteLength + 30);
    archive.set(new Uint8Array(original));
    const view = new DataView(archive.buffer);
    view.setUint16(original.byteLength - 2, 30, true);
    // This is comment data, not another end record, despite its magic bytes.
    view.setUint32(original.byteLength, 0x06054b50, true);

    expect((await scanDocxParts(archive.buffer)).graphics.nativeGraphics).toBe(1);
  });

  it('skips a part stored with a compression method it does not implement', async () => {
    // Neither stored nor deflated. Legal in a zip, never produced by Word, and no
    // reason to fail a comparison over.
    const archive = zip({ 'word/document.xml': bodyPartXml(CHART_DRAWING) });
    expect((await scanDocxParts(archive)).graphics.nativeGraphics).toBe(1);
    const view = new DataView(archive);
    // The method appears twice: once in the local header, once in the central
    // directory the reader trusts.
    view.setUint16(8, 14, true);
    view.setUint16(archive.byteLength - 22 - 46 - 'word/document.xml'.length + 10, 14, true);

    expect((await scanDocxParts(archive)).graphics).toEqual(createEmptyGraphicsReport());
  });

  it('leaves out a figure that a tracked deletion took away', async () => {
    // The converter renders the accepted state, so a figure inside a `w:del` is
    // not in the text that was compared. Counting it reported a figure the reader
    // cannot find: three embedded equations in a real document, one of them
    // already deleted, came out as three rather than two.
    //
    // `w:moveFrom` is the same situation: the figure is at the destination, and
    // the source it left behind is not in the accepted document.
    const report = (
      await scanDocxParts(
        zip(
          documentWith(
            '<w:p><w:r><w:object><v:shape><v:imagedata r:id="rId4"/></v:shape></w:object></w:r></w:p>' +
              '<w:p><w:del w:id="1" w:author="a"><w:r>' +
              '<w:object><v:shape><v:imagedata r:id="rId5"/></v:shape></w:object>' +
              '</w:r></w:del></w:p>' +
              '<w:p><w:moveFrom w:id="2" w:author="a">' +
              `<w:r>${CHART_DRAWING}</w:r>` +
              '</w:moveFrom></w:p>'
          )
        )
      )
    ).graphics;

    expect(report.embeddedObjects).toBe(1);
    expect(report.nativeGraphics).toBe(0);
  });

  it('keeps a figure whose run merely carries a deletion mark', async () => {
    // `w:del` also appears self-closing in run properties. Treating that as the
    // opening of a deleted span would swallow content that is still there.
    const report = (
      await scanDocxParts(
        zip(
          documentWith(
            '<w:p><w:r><w:rPr><w:del w:id="2"/></w:rPr>' +
              '<w:object><v:shape><v:imagedata r:id="rId4"/></v:shape></w:object></w:r></w:p>'
          )
        )
      )
    ).graphics;

    expect(report.embeddedObjects).toBe(1);
  });

  it('counts the tracked changes a document still carries', async () => {
    // The comparison shows the accepted state. Saying so needs the numbers, and
    // they are marks rather than edits: one reworded sentence carries several.
    const { revisions } = await scanDocxParts(
      zip(
        documentWith(
          '<w:p><w:ins w:id="1"><w:r><w:t>新</w:t></w:r></w:ins>' +
            '<w:ins w:id="2"><w:r><w:t>增</w:t></w:r></w:ins>' +
            '<w:del w:id="3"><w:r><w:delText>旧</w:delText></w:r></w:del></w:p>'
        )
      )
    );

    expect(revisions).toEqual({ insertions: 2, deletions: 1 });
  });

  it('reports no revisions for a document that carries none', async () => {
    const { revisions } = await scanDocxParts(zip(documentWith('<w:p><w:r><w:t>正文</w:t></w:r></w:p>')));

    expect(revisions).toEqual({ insertions: 0, deletions: 0 });
  });

  it('reports nothing rather than failing on a package it cannot walk', async () => {
    // Runs beside a conversion that already succeeded, so an unreadable package
    // must not take down the comparison the reader is waiting for.
    expect((await scanDocxParts(new ArrayBuffer(0))).graphics).toEqual(createEmptyGraphicsReport());
    expect((await scanDocxParts(new Uint8Array([1, 2, 3, 4, 5]).buffer)).graphics).toEqual(createEmptyGraphicsReport());
  });

  it('skips an entry whose local header does not check out', async () => {
    // Only the scanned part, so the corrupted header is certainly the one the
    // central directory pointed the reader at.
    const archive = zip({ 'word/document.xml': bodyPartXml(CHART_DRAWING) });
    new DataView(archive).setUint32(0, 0x00000000, true);

    expect((await scanDocxParts(archive)).graphics).toEqual(createEmptyGraphicsReport());
  });

  it('keeps the counts from good parts when one body part is malformed', async () => {
    // A single unreadable part must not zero the whole report: a partial count
    // still tells the reader a figure is there, which is the point of the scan.
    const archive = zip({
      ...documentWith(CHART_DRAWING),
      'word/header1.xml': bodyPartXml('<mc:AlternateContent><w:drawing>', 'hdr')
    });

    const report = (await scanDocxParts(archive)).graphics;

    expect(report.nativeGraphics).toBe(1);
  });
});
