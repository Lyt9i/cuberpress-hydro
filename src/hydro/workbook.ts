import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

// Flat value-only workbooks. Never evaluate formulas or follow external links.
type Cell = string | number;
const xml = (s: string) =>
  s
    // biome-ignore lint/suspicious/noControlCharactersInRegex: XML 1.0 disallows these characters
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
const base = 'http://schemas.openxmlformats.org/';
const rel = `${base}officeDocument/2006/relationships`;
const main = `${base}spreadsheetml/2006/main`;
const relation = (type: string, target: string) =>
  strToU8(
    `<Relationships xmlns="${base}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`,
  );
export function workbook(rows: Cell[][]) {
  const head = rows[0] ?? [];
  const cols = head
    .map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="${i < 2 ? 32 : 22}" customWidth="1"/>`)
    .join('');
  const body = rows
    .map(
      (row, j) =>
        `<row r="${j + 1}">${row
          .map((v, i) => {
            const ref = String.fromCharCode(65 + i) + (j + 1);
            return typeof v === 'number'
              ? `<c r="${ref}"><v>${v}</v></c>`
              : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
          })
          .join('')}</row>`,
    )
    .join('');
  return zipSync({
    '[Content_Types].xml': strToU8(
      `<Types xmlns="${base}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    ),
    '_rels/.rels': relation('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml': strToU8(
      `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Hydro" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': relation('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml': strToU8(
      `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`,
    ),
  }).slice().buffer;
}

export function sheet(data: Uint8Array) {
  let remaining = 12000000;
  const files = unzipSync(data, {
    filter: (f) => {
      if (!['xl/worksheets/sheet1.xml', 'xl/sharedStrings.xml'].includes(f.name)) return false;
      remaining -= f.originalSize;
      if (remaining < 0) throw Error('Слишком большая таблица.');
      return true;
    },
  });
  function elements(path: string, name: string) {
    const bytes = files[path];
    if (!bytes) return [];
    const str = strFromU8(bytes);
    if (/<!DOCTYPE/i.test(str)) throw Error('Неверная таблица.');
    const doc = new DOMParser().parseFromString(str, 'application/xml');
    if (doc.querySelector('parsererror')) throw Error('Ошибка чтения Excel.');
    return Array.from(doc.getElementsByTagNameNS(main, name));
  }
  const strings = elements('xl/sharedStrings.xml', 'si').map((s) => s.textContent ?? '');
  return elements('xl/worksheets/sheet1.xml', 'row')
    .map((row) => {
      const values: string[] = [];
      for (const cell of row.getElementsByTagNameNS(main, 'c')) {
        const ref = cell.getAttribute('r') ?? '';
        if (!/^[A-Z]\d+$/.test(ref)) continue;
        if (cell.getElementsByTagNameNS(main, 'f').length) throw Error('Замените формулы значениями перед импортом.');
        const value = cell.textContent?.trim() ?? '';
        const shared = cell.getAttribute('t') === 's';
        if (shared && (!/^\d+$/.test(value) || strings[Number(value)] === undefined))
          throw Error('Не удалось прочитать строку Excel.');
        values[ref.charCodeAt(0) - 65] = shared ? (strings[Number(value)] ?? '') : value;
      }
      return values;
    })
    .filter((row) => row.some(Boolean));
}
