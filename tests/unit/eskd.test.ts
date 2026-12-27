import { produce } from 'immer';
import { expect, test } from 'vitest';
import { frameItems } from '../../src/circuit/draw.ts';
import { prepareEskdSheets, sheetOf, sheetsOf, shortStamp, stampBox } from '../../src/circuit/sheet.ts';
import { readText, writeCircuit } from '../../src/files/pstn.ts';
import { documentPages, paginate } from '../../src/hydro/documents.ts';
import { eskdStamp, isEskd, wrapCell } from '../../src/hydro/frame.ts';
import { templates } from '../../src/hydro/templates.ts';

const [press] = templates;
if (!press?.parts[0]) throw Error('missing template');
const pump = press.parts[0];
test('ГОСТ Р 2.104 — размеры рамки и штампа на первом и последующих листах', () => {
  const c = { ...press, moreSheets: [{ ...sheetOf('A4', false), id: 's2', name: '', x: 6000 }] };
  const [, second] = sheetsOf(c);
  expect(stampBox(c)).toEqual({ x0: 230, x1: 415, y0: 237, y1: 292 });
  expect(stampBox(c, second)).toEqual({ x0: 6020, x1: 6205, y0: 277, y1: 292 });
  const paths = frameItems(c, new Date(), 'ru')
    .filter((x) => x.kind === 'path')
    .map((x) => x.d);
  expect(paths).toContain('M20 5h395v287h-395z');
  expect(paths).toContain('M0 0h185v55h-185z');
  const next = frameItems(c, new Date(), 'ru', second);
  expect(next.some((x) => x.kind === 'text' && x.text === '2' && x.x > 6000)).toBe(true);
  expect(next.some((x) => x.kind === 'path' && x.d === 'M0 0h185v15h-185z')).toBe(true);
});
test('Спецификация и перечень — отдельные документы без цен', () => {
  const doc = documentPages(press, true, true);
  expect(doc.map((p) => [p.kind, p.number, p.total])).toEqual([
    ['spec', 1, 1],
    ['list', 1, 1],
  ]);
  const labels = doc
    .flatMap((p) => p.items)
    .filter((x) => x.kind === 'text')
    .map((x) => x.text);
  expect(labels).toContain('ДЕМО.001 ПГ3');
  expect(labels).toContain('ДЕМО.001 Г3');
  expect(labels).toContain('ДЕМО.001');
  expect(labels.join(' ')).not.toMatch(/₽|18500|104198/);
  const grid = doc[0]?.items.filter((x) => x.kind === 'path').map((x) => x.d);
  for (const x of [26, 32, 40, 110, 173, 183]) expect(grid).toContain(`M${x} 5L${x} 252`);
  expect(documentPages(press, false, false)).toEqual([]);
});
test('29 строк на первом листе, 32 на продолжении, перенос целой записи', () => {
  const one = { cells: ['', '', '1', '', 'Насос', '100000', ''] };
  const rows = Array(61).fill(one);
  expect(paginate(rows, 'spec').map((p) => p.length)).toEqual([29, 32]);
  expect(paginate([...rows, one], 'spec').map((p) => p.length)).toEqual([29, 32, 1]);
  const word = 'Ш'.repeat(140);
  const lines = wrapCell(word, 61);
  expect(lines.join('')).toBe(word);
  const pages = paginate([...rows.slice(0, 28), { cells: ['', '', '2', '', word, '2', ''] }], 'spec');
  expect(pages.map((p) => p.length)).toEqual([28, lines.length]);
  expect(pages[1]?.[1]?.cells[5]).toBe('');
});
test('Продолжение без пропуска позиций, повторная шапка и итоговое число листов', () => {
  const parts = Array.from({ length: 72 }, (_, i) => ({ ...pump, id: String(i), name: `Н${i + 1}`, kit: [] }));
  const pages = documentPages({ ...press, parts }, true, false);
  expect(pages.length).toBeGreaterThan(2);
  const nums = pages.flatMap((p) =>
    p.items
      .filter((v) => v.kind === 'text' && v.x === 36 && v.y > 20 && v.y < 252 + (p.number > 1 ? 25 : 0))
      .map((v) => (v.kind === 'text' ? Number(v.text) : 0)),
  );
  expect(nums).toEqual(parts.map((_, i) => i + 1));
  pages.forEach((p, i) => {
    expect(p.total).toBe(pages.length);
    expect(p.number).toBe(i + 1);
    expect(p.items.some((x) => x.kind === 'text' && x.text === 'Наименование')).toBe(true);
  });
});
test('Старое оформление и ЕСКД сохраняются вместе с данными схемы', () => {
  for (const stamp of [shortStamp('ru'), eskdStamp({ designer: 'Иванов', code: 'АБВГ.001' })]) {
    const read = readText(writeCircuit({ ...press, stamp }));
    expect(read.ok && read.circuits[0]?.stamp).toEqual(stamp);
    expect(read.ok && read.circuits[0]?.parts).toEqual(press.parts);
  }
  expect(isEskd(shortStamp('ru'))).toBe(false);
});

test('Переход старой схемы на ЕСКД расширяет альбомные листы без смещения элементов', () => {
  const a4 = sheetOf('A4', true);
  const c = {
    ...press,
    sheet: a4,
    stamp: shortStamp('ru'),
    moreSheets: [
      { ...a4, id: 's2', name: '', x: 6000 },
      { ...sheetOf('A4', false), id: 's3', name: '', x: 12000 },
    ],
  };
  const next = produce(c, (d) => {
    prepareEskdSheets(d);
  });
  expect(sheetsOf(next).map((s) => [s.format, s.x])).toEqual([
    ['A3', 0],
    ['A3', 6000],
    ['A4', 12000],
  ]);
  expect(next.parts).toEqual(press.parts);
  expect(next.lines).toEqual(press.lines);
  expect(c.sheet.format).toBe('A4');
});
