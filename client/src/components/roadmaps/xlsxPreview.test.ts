import crc32 from 'crc-32';
import { describe, expect, it } from 'vitest';
import { parseXlsxWorkbook } from './xlsxPreview';

const encoder = new TextEncoder();

function buildStoredZip(files: Array<{ name: string; content: string }>): ArrayBuffer {
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const checksum = crc32.buf(dataBytes) >>> 0;

    const local = new Uint8Array(30 + nameBytes.length + dataBytes.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(8, 0, true); // stored
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, dataBytes.length, true);
    localView.setUint32(22, dataBytes.length, true);
    localView.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(dataBytes, 30 + nameBytes.length);
    localParts.push(local);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cdView = new DataView(cd.buffer);
    cdView.setUint32(0, 0x02014b50, true);
    cdView.setUint16(4, 20, true);
    cdView.setUint16(6, 20, true);
    cdView.setUint16(10, 0, true);
    cdView.setUint32(16, checksum, true);
    cdView.setUint32(20, dataBytes.length, true);
    cdView.setUint32(24, dataBytes.length, true);
    cdView.setUint16(28, nameBytes.length, true);
    cdView.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    cdParts.push(cd);

    offset += local.length;
  }

  const cdSize = cdParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(8, files.length, true);
  eocdView.setUint16(10, files.length, true);
  eocdView.setUint32(12, cdSize, true);
  eocdView.setUint32(16, offset, true);

  const total = offset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of [...localParts, ...cdParts, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out.buffer;
}

describe('parseXlsxWorkbook hyperlinks', () => {
  it('resolves sheet <hyperlinks>, HYPERLINK() formulas, and blocks unsafe URLs', async () => {
    const buffer = buildStoredZip([
      {
        name: 'xl/workbook.xml',
        content:
          '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Links" sheetId="1" r:id="rId1"/></sheets></workbook>',
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        content:
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      },
      {
        name: 'xl/sharedStrings.xml',
        content:
          '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Watch Video</t></si><si><t>Unsafe</t></si></sst>',
      },
      {
        name: 'xl/worksheets/sheet1.xml',
        content: `
          <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
            <sheetData>
              <row r="1">
                <c r="A1" t="s"><v>0</v></c>
                <c r="B1"><f>HYPERLINK("https://leetcode.com/problems/two-sum/", "Two Sum")</f></c>
              </row>
              <row r="2">
                <c r="A2" t="s"><v>1</v></c>
                <c r="B2" t="inlineStr"><is><t>https://github.com/openai</t></is></c>
              </row>
            </sheetData>
            <hyperlinks>
              <hyperlink ref="A1" r:id="rIdLink1"/>
              <hyperlink ref="A2" r:id="rIdBad"/>
            </hyperlinks>
          </worksheet>
        `,
      },
      {
        name: 'xl/worksheets/_rels/sheet1.xml.rels',
        content: `
          <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
            <Relationship Id="rIdLink1" Target="https://youtube.com/watch?v=123" TargetMode="External"/>
            <Relationship Id="rIdBad" Target="javascript:alert(1)" TargetMode="External"/>
          </Relationships>
        `,
      },
    ]);

    const sheets = await parseXlsxWorkbook(buffer);
    expect(sheets).toHaveLength(1);
    expect(sheets[0].name).toBe('Links');
    expect(sheets[0].rows[0][0]).toEqual({
      value: 'Watch Video',
      href: 'https://youtube.com/watch?v=123',
    });
    expect(sheets[0].rows[0][1]).toEqual({
      value: 'Two Sum',
      href: 'https://leetcode.com/problems/two-sum/',
    });
    expect(sheets[0].rows[1][0]).toEqual({
      value: 'Unsafe',
      href: undefined,
    });
    expect(sheets[0].rows[1][1]).toEqual({
      value: 'https://github.com/openai',
      href: undefined,
    });
  });
});
