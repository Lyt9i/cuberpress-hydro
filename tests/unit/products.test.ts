import { expect, test } from 'vitest';
import { readText, writeCircuit } from '../../src/files/pstn.ts';
import { documentPages } from '../../src/hydro/documents.ts';
import { kitSchema, parsePrice, productSchema, samples, snapshot, specification } from '../../src/hydro/products.ts';
import { printSpecs, readSpecs, validateProducts } from '../../src/hydro/stock.ts';
import { templates } from '../../src/hydro/templates.ts';

const [press, station] = templates;
const [pump] = samples;
if (!press || !station || !pump || !press.parts[0]) throw Error('Нет демо');
const part = press.parts[0];
test('Демонстрационные изделия отделены от пользовательских записей', () => {
  for (const item of samples) expect(productSchema.safeParse(item).success).toBe(true);
  expect(() => validateProducts(samples)).toThrow();
  expect(productSchema.safeParse({ ...pump, symbol: 'oil.unknown' }).success).toBe(false);
  expect(productSchema.safeParse({ ...pump, photo: 'https://example.com/a.jpg' }).success).toBe(false);
  expect(new Set(samples.map((x) => x.id)).size).toBe(samples.length);
});
test('Снимок в схеме не изменяется при редактировании каталога', () => {
  const source = { ...pump, photo: 'data:image/jpeg;base64,AA==', specs: [{ key: 'Подача', value: '32' }] };
  const copy = snapshot(source);
  source.name = 'Другая модель';
  for (const spec of source.specs) spec.value = '100';
  expect(copy.name).toBe(pump.name);
  expect(copy.specs[0]?.value).toBe('32');
  expect(copy).not.toHaveProperty('photo');
});
test('Шаблон пресса и закупка без повторного подсчёта бака', () => {
  const bill = specification(press.parts);
  expect(bill.list).toHaveLength(10);
  expect(bill.total).toBe(10419800);
  expect(bill.unassigned).toEqual([]);
  expect(bill.list.find((r) => r.item.model === 'Б-100')?.count).toBe(1);
  expect(bill.list.find((r) => r.item.model === 'М6×40')?.count).toBe(4);
  const cells = documentPages(press, true, false)[0]?.items.filter((x) => x.kind === 'text') ?? [];
  const bolt = cells.find((x) => x.text.includes('М6×40'));
  expect(cells.some((x) => x.y === bolt?.y && x.text === '4' && x.x === 178)).toBe(true);
  expect(specification(station.parts).unassigned).toHaveLength(station.parts.length);
});
test('Объединение одинаковых позиций, изменение цены, исключения', () => {
  const i = snapshot(pump);
  const parts = [
    i,
    { ...i, qty: 3 },
    { ...i, cents: null },
    snapshot(pump, 'Аналог'),
    snapshot(pump, 'В комплекте'),
  ].map((x, n) => ({ ...part, id: String(n), kit: [x] }));
  const bill = specification(parts);
  expect(bill.list).toHaveLength(2);
  expect(bill.missing).toBe(1);
  expect(bill.list[0]?.count).toBe(4);
  expect(bill.total).toBe(7400000);
  expect(bill.unassigned).toHaveLength(2);
});
test('Цены в копейках, границы количества и некорректный ввод', () => {
  expect(parsePrice('')).toBeNull();
  expect(parsePrice('0')).toBe(0);
  expect(parsePrice('0,05')).toBe(5);
  expect(parsePrice('999999999.99')).toBe(99999999999);
  for (const v of ['-2', '0.001', 'NaN', '1e3', '1 0', '1000000000']) expect(() => parsePrice(v)).toThrow();
  const row = snapshot(pump);
  for (const qty of [0, 1.5, 10000, -1]) expect(kitSchema.safeParse([{ ...row, qty }]).success).toBe(false);
  expect(kitSchema.safeParse([{ ...row, qty: 9999 }]).success).toBe(true);
  expect(kitSchema.safeParse([row, row]).success).toBe(false);
  expect(kitSchema.safeParse([row, { ...row, id: 'different' }]).success).toBe(false);
});
test('Открытие старой схемы, перенос состава и отказ от повреждённого файла', () => {
  for (const c of [press, station]) {
    const read = readText(writeCircuit(c));
    expect(read.ok && read.circuits[0]?.parts).toEqual(c.parts);
  }
  expect(readText(writeCircuit({ ...press, parts: [{ ...part, kit: [{ ...snapshot(pump), qty: 0 }] }] })).ok).toBe(
    false,
  );
});

test('Параметры в таблице Excel сохраняют единицы и значения', () => {
  const specs = [
    { key: 'Давление, МПа', value: '25' },
    { key: 'Посадка', value: 'D=12' },
  ];
  expect(readSpecs(printSpecs(specs))).toEqual(specs);
  expect(readSpecs(printSpecs([{ key: 'x=y', value: '5' }]))).toEqual([{ key: 'x=y', value: '5' }]);
  expect(() => readSpecs('ошибка')).toThrow();
});
