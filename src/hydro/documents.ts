import { isWireMark } from '../catalog/links.ts';
import type { DrawItem } from '../circuit/shapes.ts';
import { sheetOf, sheetsOf } from '../circuit/sheet.ts';
import { partTitle } from '../circuit/title.ts';
import type { Circuit, PlacedPart } from '../circuit/types.ts';
import { drawingCode, frame, Pen, wrapCell } from './frame.ts';
import { primary, specification } from './products.ts';

type Kind = 'spec' | 'list';
export type DocumentPage = { kind: Kind; number: number; total: number; items: DrawItem[] };
type RecordRow = { cells: string[]; heading?: boolean };
const specWidths = [6, 6, 8, 70, 63, 10, 22];
const listWidths = [20, 110, 10, 45];
const compare = (a: string, b: string) => a.localeCompare(b, 'ru', { numeric: true });
const title = (p: PlacedPart) => p.name || partTitle(p, 'ru');
const join = (items: (string | undefined)[]) => items.filter(Boolean).join(' ');
const section = (s: string): RecordRow => ({ cells: ['', '', '', '', s, '', ''], heading: true });
const docName = (c: Circuit) =>
  `Схема ${c.domain === 'hydraulic' ? 'гидравлическая' : c.domain === 'pneumatic' ? 'пневматическая' : 'электрическая'} принципиальная`;

// ГОСТ Р 2.106-2019, 4.2.3, 4.2.7 and 4.2.17. Catalogue items use the name column, not the drawing code column.
function specificationRows(c: Circuit, withList: boolean) {
  const formats = [
    ...new Set(sheetsOf(c).map((s) => (s.format === 'custom' ? `${s.widthMm}×${s.heightMm}` : s.format))),
  ]
    .sort()
    .reverse();
  const many = formats.length > 1;
  const result: RecordRow[] = [
    section('Документация'),
    {
      cells: [
        many ? '*)' : (formats[0] ?? ''),
        '',
        '',
        drawingCode(c, 'drawing'),
        docName(c),
        '',
        many ? `*) ${formats.join(', ')}` : '',
      ],
    },
  ];
  if (withList) result.push({ cells: ['A4', '', '', drawingCode(c, 'list'), 'Перечень элементов', '', ''] });
  const { list, unassigned } = specification(c.parts);
  const products = list.map(({ item, count, positions }) => ({
    category: item.category,
    name: join([item.name, item.model]),
    count,
    note: [...new Set(positions.map(title))].sort(compare).join(', '),
    maker: item.demo ? 'Демо' : item.maker,
  }));
  // An unassigned symbol must remain visible in a draft. It is not a confirmed purchase.
  for (const p of unassigned)
    products.push({
      category: partTitle(p, 'ru'),
      name: join([partTitle(p, 'ru'), p.article]),
      maker: p.manufacturer ?? '',
      count: 1,
      note: join([p.name, 'Подбор']),
    });
  products.sort((a, b) => compare(a.category, b.category) || compare(a.name, b.name));
  if (products.length) result.push({ cells: [] }, section('Прочие изделия'));
  for (const [i, p] of products.entries()) {
    result.push({
      cells: ['', '', String(i + 1), '', p.name, String(p.count), [p.note, p.maker].filter(Boolean).join(' · ')],
    });
  }
  return result;
}

// ГОСТ 2.701-2008, 5.7 and figure 4. Keep positions distinct from the numerical specification positions.
function listRows(c: Circuit): RecordRow[] {
  return c.parts
    .filter((p) => !isWireMark(p.type))
    .toSorted((a, b) => compare(a.name, b.name))
    .map((p) => {
      const product = primary(p);
      return {
        cells: [
          p.name,
          join([product?.name || partTitle(p, 'ru'), p.article || product?.model, p.manufacturer || product?.maker]),
          '1',
          p.accounted || '',
        ],
      };
    });
}
export function paginate(rows: RecordRow[], kind: Kind) {
  const widths = kind === 'spec' ? specWidths : listWidths;
  const pages: RecordRow[][] = [[]];
  let page = pages[0] as RecordRow[];
  let capacity = 29;
  function next() {
    page = [];
    pages.push(page);
    capacity = 32;
  }
  for (const row of rows) {
    // Never split a quantity or a position number into two independent numbers.
    const columns = row.cells.map((value, i) =>
      (kind === 'spec' ? [0, 2, 5] : [2]).includes(i) ? [value] : wrapCell(value, (widths[i] ?? 10) - 2),
    );
    const count = Math.max(1, ...columns.map((lines) => lines.length));
    if (!row.cells.length && page.length >= capacity - 2) continue;
    if (page.length && page.length + count + (row.heading ? 1 : 0) > capacity) next();
    for (let i = 0; i < count; i++) {
      if (page.length === capacity) next();
      page.push({ ...row, cells: columns.map((lines) => lines[i] ?? '') });
    }
  }
  return pages;
}
function table(c: Circuit, kind: Kind, rows: RecordRow[], number: number, total: number): DocumentPage {
  const p = new Pen();
  const spec = kind === 'spec';
  const widths = spec ? specWidths : listWidths;
  const headers = spec
    ? ['Формат', 'Зона', 'Поз.', 'Обозначение', 'Наименование', 'Кол.', 'Примечание']
    : ['Поз. обозначение', 'Наименование', 'Кол.', 'Примечание'];
  const count = number === 1 ? 29 : 32;
  const bottom = number === 1 ? 252 : 277;
  const pitch = (bottom - 20) / count;
  const nameIndex = spec ? 4 : 1;
  p.rule(20, 20, 205, 20);
  for (let i = 1; i < count; i++) p.rule(20, 20 + pitch * i, 205, 20 + pitch * i, true);
  let x = 20;
  widths.forEach((width, i) => {
    if (i) p.rule(x, 5, x, bottom);
    const middle = x + width / 2;
    if (!spec && i === 0) {
      p.label(middle, 10, 18, 'Поз.');
      p.label(middle, 15, 18, 'обозначение');
    } else if (!spec && i === 2) p.label(middle, 12.5, 9, headers[i]);
    else if (spec && (i < 3 || i === 5)) p.label(middle, 12.5, 13, headers[i], 2.5, -90);
    else p.label(middle, 12.5, width - 2, headers[i], 3.5);
    rows.forEach((row, j) => {
      const left = (i === nameIndex && !row.heading) || (spec && i === 3);
      p.label(
        left ? x + 1 : middle,
        20 + pitch * (j + 0.5),
        width - 2,
        row.cells[i],
        row.heading ? 3.5 : 2.5,
        0,
        left,
        !!row.heading,
      );
    });
    x += width;
  });
  return { kind, number, total, items: [...frame(c, sheetOf('A4', false), number, total, kind), ...p.items] };
}
export function documentPages(c: Circuit, spec: boolean, list: boolean) {
  const pages: DocumentPage[] = [];
  function append(kind: Kind, rows: RecordRow[]) {
    const sheets = paginate(rows, kind);
    sheets.forEach((lines, i) => void pages.push(table(c, kind, lines, i + 1, sheets.length)));
  }
  if (spec) append('spec', specificationRows(c, list));
  if (list) append('list', listRows(c));
  return pages;
}
