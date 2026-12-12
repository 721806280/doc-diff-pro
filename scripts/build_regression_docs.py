"""Deterministic OOXML fixtures, generated with Python's standard library.

These exercise known package structures; they are not Office-exported samples.
Run from any directory with: python3 scripts/build_regression_docs.py
"""

from pathlib import Path
from base64 import b64encode
from struct import pack
from xml.sax.saxutils import escape, quoteattr
import xml.etree.ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import zlib

ROOT = Path(__file__).resolve().parents[1]
W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
A = "http://schemas.openxmlformats.org/drawingml/2006/main"
C = "http://schemas.openxmlformats.org/drawingml/2006/chart"
WP = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
PIC = "http://schemas.openxmlformats.org/drawingml/2006/picture"


def paragraph(text):
    return f'<w:p><w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>'


def picture(index, relationship):
    return f'''<w:p><w:r><w:drawing><wp:inline>
      <wp:extent cx="2438400" cy="2438400"/><wp:docPr id="{index}" name="Payment chart {index}"/>
      <a:graphic><a:graphicData uri="{PIC}"><pic:pic>
        <pic:nvPicPr><pic:cNvPr id="{index}" name="Payment chart {index}"/><pic:cNvPicPr/></pic:nvPicPr>
        <pic:blipFill><a:blip r:embed="{relationship}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
        <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="2438400" cy="2438400"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
      </pic:pic></a:graphicData></a:graphic>
    </wp:inline></w:drawing></w:r></w:p>'''


def png_chunk(kind, data):
    return pack('!I', len(data)) + kind + data + pack('!I', zlib.crc32(kind + data))


def png_chart(heights=(0.3, 0.55, 0.4, 0.7, 0.5), compression=6):
    size = 256
    pixels = bytearray()
    for y in range(size):
        pixels.append(0)  # No PNG row filter.
        for x in range(size):
            ink = size - 16 <= y < size - 8 or any(
                16 + i * 48 <= x < 48 + i * 48 and size - 16 - round(h * size) <= y < size - 16
                for i, h in enumerate(heights)
            )
            pixels.extend((31, 41, 55) if ink else (255, 255, 255))

    return (b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', pack('!2I5B', size, size, 8, 2, 0, 0, 0))
            + png_chunk(b'IDAT', zlib.compress(bytes(pixels), compression)) + png_chunk(b'IEND', b''))


def png_hash_collision(revised):
    """Valid red/blue PNGs: 293 bytes each, both FNV-1a 0x4693c6ec.

    The fixed text annotations reproduce a collision in the former image hash
    fallback while the decoded pixels visibly differ. SHA-256 distinguishes them.
    """
    size = 8
    color = bytes((0, 0, 255) if revised else (255, 0, 0))
    pixels = (b'\0' + color * size) * size
    nonce = 70575 if revised else 32376
    return (b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', pack('!2I5B', size, size, 8, 2, 0, 0, 0))
            + png_chunk(b'IDAT', zlib.compress(pixels, 0))
            + png_chunk(b'tEXt', b'Case\0' + f'{nonce:08x}'.encode('ascii')) + png_chunk(b'IEND', b''))


def png_side_bar(revised):
    """Same-sized figures with disjoint dark strokes for image pairing tests."""
    size = 128
    start = 80 if revised else 16
    pixels = bytearray()
    for y in range(size):
        pixels.append(0)
        for x in range(size):
            shade = 0 if start <= x < start + 32 and 16 <= y < 112 else 255
            pixels.extend((shade, shade, shade))
    return (b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', pack('!2I5B', size, size, 8, 2, 0, 0, 0))
            + png_chunk(b'IDAT', zlib.compress(bytes(pixels), 6)) + png_chunk(b'IEND', b''))


def write_docx(path, body, images=None, chart=None, word_prefix='w', header=None, hyperlinks=None, image_extension='png', numbering=None):
    if image_extension not in ('png', 'svg'):
        raise ValueError('Regression images must be PNG or SVG.')
    images = images or {}
    relationships = [f'<Relationship Id="{key}" Type="{R}/image" Target="media/{key}.{image_extension}"/>' for key in images]
    content_types = [f'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>']
    if image_extension == 'svg':
        content_types.append('<Default Extension="svg" ContentType="image/svg+xml"/>')
    parts = {f'word/media/{key}.{image_extension}': value for key, value in images.items()}
    section = ''
    if header is not None:
        relationships.append(f'<Relationship Id="header" Type="{R}/header" Target="header1.xml"/>')
        content_types.append('<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>')
        parts['word/header1.xml'] = f'<w:hdr xmlns:w="{W}">{header}</w:hdr>'
        section = '<w:headerReference w:type="default" r:id="header"/>'
    for key, destination in (hyperlinks or {}).items():
        relationships.append(f'<Relationship Id="{key}" Type="{R}/hyperlink" Target={quoteattr(destination)} TargetMode="External"/>')
    if chart:
        relationships.append(f'<Relationship Id="chart" Type="{R}/chart" Target="charts/chart1.xml"/>')
        content_types.append('<Override PartName="/word/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>')
        parts['word/charts/chart1.xml'] = chart
    if numbering is not None:
        relationships.append(f'<Relationship Id="numbering" Type="{R}/numbering" Target="numbering.xml"/>')
        content_types.append('<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>')
        parts['word/numbering.xml'] = numbering
    parts.update({
        '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
            + ''.join(content_types) + '</Types>',
        '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            f'<Relationship Id="document" Type="{R}/officeDocument" Target="word/document.xml"/></Relationships>',
        'word/_rels/document.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            + ''.join(relationships) + '</Relationships>',
        'word/document.xml': f'<w:document xmlns:w="{W}" xmlns:r="{R}" xmlns:a="{A}" xmlns:wp="{WP}" xmlns:pic="{PIC}" xmlns:c="{C}">'
            f'<w:body>{body}<w:sectPr>{section}<w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>'
    })
    if word_prefix != 'w':
        for prefix, namespace in ((word_prefix, W), ('r', R), ('a', A), ('wp', WP), ('pic', PIC), ('c', C)):
            ET.register_namespace(prefix, namespace)
        parts['word/document.xml'] = ET.tostring(ET.fromstring(parts['word/document.xml']), encoding='unicode')
    path.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(path, 'w') as archive:
        for name, value in sorted(parts.items()):
            entry = ZipInfo(name, date_time=(2026, 9, 10, 0, 0, 0))
            entry.compress_type = ZIP_DEFLATED
            entry.create_system = 3
            entry.external_attr = 0o644 << 16
            archive.writestr(entry, value)


def merged_table(amount):
    def cell(text, properties=''):
        return f'<w:tc><w:tcPr>{properties}</w:tcPr>{paragraph(text)}</w:tc>'

    return ('<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="2200"/>'
            '<w:gridCol w:w="2200"/><w:gridCol w:w="2200"/></w:tblGrid><w:tr>'
            + cell('预算汇总', '<w:gridSpan w:val="2"/>') + cell('执行说明') + '</w:tr><w:tr>'
            + cell('服务费', '<w:vMerge w:val="restart"/>') + cell(amount) + cell('分期付款') + '</w:tr><w:tr>'
            + cell('', '<w:vMerge/>') + cell('20000.00') + cell('验收付款') + '</w:tr></w:tbl>')


def table(rows):
    return ('<w:tbl><w:tblPr/><w:tblGrid>' + '<w:gridCol w:w="2200"/>' * len(rows[0])
            + '</w:tblGrid>' + ''.join('<w:tr>' + ''.join('<w:tc><w:tcPr/>' + paragraph(value)
            + '</w:tc>' for value in row) + '</w:tr>' for row in rows) + '</w:tbl>')


def oversized_png():
    """Valid, compact 1-bit PNG declaring 41 million pixels; never decode it in tests."""
    width, height = 10000, 4100
    row = b'\0' + b'\xff' * ((width + 7) // 8)
    return (b'\x89PNG\r\n\x1a\n' + png_chunk(b'IHDR', pack('!2I5B', width, height, 1, 0, 0, 0, 0))
            + png_chunk(b'IDAT', zlib.compress(row * height, 6)) + png_chunk(b'IEND', b''))


def build_regressions():
    target = ROOT / 'e2e/fixtures'
    for revised in (False, True):
        suffix = 'revised' if revised else 'original'
        clauses = [
            '服务合同关键条款',
            '付款金额：120000.00元。' if revised else '付款金额：100000.00元。',
            '交付日期：2026年10月10日。' if revised else '交付日期：2026年9月10日。',
            '每日违约金比例：0.08%。' if revised else '每日违约金比例：0.05%。',
            '乙方可以转包服务。' if revised else '乙方不得转包服务。',
            '双方应妥善保存履约记录。',
            '通知送达期限：7日。' if revised else '通知送达期限：3日。',
            '双方应妥善保存履约记录。'
        ]
        write_docx(target / f'clauses-{suffix}.docx', ''.join(map(paragraph, clauses)))

        unicode_text = [
            'Unicode 正文与符号',
            '状态：😁正常。' if revised else '状态：😀正常。',
            '开发👩\u200d💻团队保持不变。',
            '字符：𠀀。' if revised else '字符：𐀀。',
            'میروم' if revised else 'می\u200cروم'
        ]
        write_docx(target / f'unicode-{suffix}.docx', ''.join(map(paragraph, unicode_text)))

        images = {
            'first': png_chart(),
            'second': png_chart(compression=1 if revised else 6),
            'third': png_chart((0.3, 0.55, 0.4, 0.25, 0.5)) if revised else png_chart()
        }
        body = paragraph('预算与付款计划') + merged_table('120000.00' if revised else '100000.00')
        for index, key in enumerate(images, start=1):
            body += paragraph(f'付款计划附图 {index}') + picture(index, key)
        write_docx(target / f'structure-images-{suffix}.docx', body, images)

        tracked = ('<w:p><w:del w:id="1" w:author="Fixture" w:date="2026-09-10T00:00:00Z">'
                   '<w:r><w:delText>交付期限为30日。</w:delText></w:r></w:del>'
                   '<w:ins w:id="2" w:author="Fixture" w:date="2026-09-10T00:00:00Z">'
                   '<w:r><w:t>交付期限为15日。</w:t></w:r></w:ins></w:p>')
        write_docx(target / f'tracked-{suffix}.docx', tracked if revised else paragraph('交付期限为15日。'))
        write_docx(target / f'tracked-aliased-{suffix}.docx',
                   tracked if revised else paragraph('交付期限为15日。'), word_prefix='word')

        chart_body = (paragraph('附图：年度付款预算。') + '<w:p><w:r><w:drawing><wp:inline>'
                      '<wp:extent cx="2438400" cy="2438400"/><wp:docPr id="1" name="Native chart"/>'
                      f'<a:graphic><a:graphicData uri="{C}"><c:chart r:id="chart"/></a:graphicData>'
                      '</a:graphic></wp:inline></w:drawing></w:r></w:p>')
        chart = (f'<c:chartSpace xmlns:c="{C}"><c:chart><c:plotArea><c:barChart><c:barDir val="col"/>'
                 '<c:ser><c:idx val="0"/><c:order val="0"/><c:val><c:numLit><c:formatCode>General</c:formatCode>'
                 '<c:ptCount val="1"/><c:pt idx="0"><c:v>' + ('120000' if revised else '100000')
                 + '</c:v></c:pt></c:numLit></c:val></c:ser></c:barChart></c:plotArea></c:chart></c:chartSpace>')
        write_docx(target / f'native-chart-{suffix}.docx', chart_body, chart=chart)
        write_docx(target / f'native-chart-aliased-{suffix}.docx', chart_body, chart=chart, word_prefix='word')

        write_docx(target / f'hash-collision-{suffix}.docx', paragraph('图片身份校验') + picture(1, 'figure'),
                   images={'figure': png_hash_collision(revised)})

        write_docx(target / f'table-boundary-{suffix}.docx', paragraph('采购清单') + table([
            ['项目', '数量', '单价'], ['项目 A', '12' if revised else '1', '3' if revised else '23']
        ]))
        clause = '双方承担保密义务，期限为3年。' if revised else '双方承担保密义务，期限为1年。'
        write_docx(target / f'confidential-{suffix}.docx', paragraph('合同正文') + paragraph(clause) * 2)
        destination = 'https://revised.example.com/pay' if revised else 'https://original.example.com/pay'
        write_docx(target / f'link-{suffix}.docx',
                   '<w:p><w:hyperlink r:id="link"><w:r><w:t>付款入口</w:t></w:r></w:hyperlink></w:p>',
                   hyperlinks={'link': destination})
        prefix = '正文' * 1100
        label = '付款入口说明' * 10
        long_cell = ('<w:p><w:r><w:t>' + prefix + ('新' if revised else '旧') + '</w:t></w:r>'
                     '<w:hyperlink r:id="link"><w:r><w:t>' + label + '</w:t></w:r></w:hyperlink>'
                     '<w:r><w:t>' + ('尾' if revised else '末') + '</w:t></w:r></w:p>')
        long_table = table([['条款', '长条款']]).replace(paragraph('长条款'), long_cell)
        write_docx(target / f'long-table-semantic-{suffix}.docx', long_table, hyperlinks={'link': destination})
        properties = '<w:rPr><w:vertAlign w:val="superscript"/></w:rPr>' if revised else ''
        write_docx(target / f'superscript-{suffix}.docx', '<w:p><w:r><w:t>面积：m</w:t></w:r><w:r>'
                   + properties + '<w:t>2</w:t></w:r></w:p>')
        write_docx(target / f'line-break-{suffix}.docx', '<w:p><w:r><w:t>A</w:t>'
                   + ('' if revised else '<w:br/>') + '<w:t>B</w:t></w:r></w:p>')
        list_body = ('<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>'
                     '<w:r><w:t>付款条款</w:t></w:r></w:p>')
        numbering = (f'<w:numbering xmlns:w="{W}"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0">'
                     f'<w:start w:val="{1 if revised else 0}"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/>'
                     '</w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>')
        write_docx(target / f'list-start-{suffix}.docx', list_body, numbering=numbering)
        image_table = table([['图示', 'figure']]).replace(paragraph('figure'), picture(1, 'figure'))
        write_docx(target / f'unrelated-table-image-{suffix}.docx', image_table,
                   images={'figure': png_side_bar(revised)})
        inline_images = ''.join(picture(index, key).removeprefix('<w:p>').removesuffix('</w:p>')
                                for index, key in enumerate(('first', 'second'), start=1))
        inline_body = '<w:p><w:r><w:t>' + ('新' if revised else '旧') + '</w:t></w:r>' + inline_images + '</w:p>'
        inline_picture = png_chart((0.3, 0.55, 0.4, 0.25, 0.5)) if revised else png_chart()
        write_docx(target / f'inline-image-order-{suffix}.docx', inline_body,
                   images={'first': inline_picture, 'second': inline_picture})
        first = paragraph('第1条：乙方须按期履约。')
        second = paragraph('第2条：甲方须按期付款。')
        write_docx(target / f'image-moved-{suffix}.docx',
                   first + second + picture(1, 'figure') if revised else first + picture(1, 'figure') + second,
                   images={'figure': png_chart()})
        write_docx(target / f'empty-body-{suffix}.docx', paragraph('乙方须于30日内交付。') if revised else '<w:p/>',
                   header=paragraph('公司文件'))
        write_docx(target / f'layout-only-{suffix}.docx', paragraph('第2页/共2页' if revised else '第1页/共2页'))

    write_docx(target / 'header-only.docx', '<w:p/>', header=paragraph('公司文件'))
    write_docx(target / 'blank.docx', '<w:p/>')
    large_image = oversized_png()
    image_body = paragraph('大图预览') + picture(1, 'large')
    write_docx(target / 'large-image.docx', image_body, images={'large': large_image})
    raster = 'data:image/png;base64,' + b64encode(large_image).decode('ascii')
    svg_contents = {
        'filter': f'<defs><filter id="preview"><feImage href="{raster}"/></filter></defs><rect width="128" height="58" filter="url(#preview)"/>',
        'html': f'<foreignObject width="128" height="58"><img xmlns="http://www.w3.org/1999/xhtml" src="{raster}"/></foreignObject>'
    }
    for kind, content in svg_contents.items():
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="128" height="58">{content}</svg>'.encode('utf-8')
        write_docx(target / f'large-image-svg-{kind}.docx', image_body, images={'large': svg}, image_extension='svg')


if __name__ == '__main__':
    build_regressions()
