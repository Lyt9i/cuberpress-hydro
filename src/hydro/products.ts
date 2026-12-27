import { z } from 'zod';
import { findPart } from '../catalog/index.ts';
import type { PlacedPart } from '../circuit/types.ts';

const core = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(180),
  maker: z.string().max(100),
  model: z.string().max(100),
  category: z.string().trim().min(1).max(80),
  cents: z.int().min(0).max(99999999999).nullable(),
  demo: z.boolean(),
  specs: z.array(z.object({ key: z.string().trim().min(1).max(80), value: z.string().max(160) })).max(32),
});
export const productSchema = core.extend({
  symbol: z.string().refine((s) => !s || (s.startsWith('oil.') && !!findPart(s))),
  photo: z
    .string()
    .max(1500000)
    .regex(/^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*)?$/),
  supplier: z.string().max(150),
});
export type Product = z.infer<typeof productSchema>;
export const lineSchema = core.extend({
  qty: z.int().min(1).max(9999),
  role: z.enum(['Основное', 'Комплектующее', 'Аналог', 'В комплекте']),
});
export type Item = z.infer<typeof lineSchema>;
export const kitSchema = z
  .array(lineSchema)
  .max(100)
  .refine(
    (rows) =>
      new Set(rows.map((r) => r.id)).size === rows.length && rows.filter((r) => r.role === 'Основное').length <= 1,
  );
export const snapshot = (p: Product, role: Item['role'] = 'Основное'): Item => ({ ...core.parse(p), qty: 1, role });
export const primary = (p: PlacedPart) => p.kit?.find((x) => x.role === 'Основное');
export const included = (i: Item) => i.role === 'Основное' || i.role === 'Комплектующее';
export const money = (cents: number | null) =>
  cents === null
    ? 'Без цены'
    : (cents / 100).toLocaleString('ru-RU', {
        style: 'currency',
        currency: 'RUB',
        minimumFractionDigits: cents % 100 ? 2 : 0,
      });
export function parsePrice(value: string) {
  const v = value.trim().replace(',', '.');
  if (!v) return null;
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(v)) throw Error('Введите цену от 0 до 999 999 999,99 ₽ с точностью до копейки.');
  return Math.round(Number(v) * 100);
}
export function specification(parts: readonly PlacedPart[]) {
  const rows = new Map<string, { key: string; item: Item; count: number; positions: PlacedPart[] }>();
  for (const part of parts)
    for (const item of part.kit ?? []) {
      if (!included(item)) continue;
      // Preserve separate revisions of a product, even with identical names.
      const key = JSON.stringify([
        item.id,
        item.name,
        item.maker,
        item.model,
        item.category,
        item.cents,
        item.demo,
        item.specs,
      ]);
      const row = rows.get(key) ?? { key, item, count: 0, positions: [] };
      row.count += item.qty;
      row.positions.push(part);
      rows.set(key, row);
    }
  const list = [...rows.values()];
  const total = list.reduce((sum, r) => sum + (r.item.cents ?? 0) * r.count, 0);
  const missing = list.filter((r) => r.item.cents === null).length;
  const unassigned = parts.filter((p) => p.type.startsWith('oil.') && !primary(p) && !p.accounted);
  const demo = list.some((r) => r.item.demo);
  return { list, total, missing, unassigned, demo };
}

export const categories: Record<string, string[]> = {
  Насосы: ['Подача, л/мин', 'Давление, МПа'],
  Гидроцилиндры: ['Поршень, мм', 'Шток, мм', 'Ход, мм'],
  Распределители: ['Расход, л/мин', 'Давление, МПа', 'Управление'],
  Клапаны: ['Давление, МПа', 'Расход, л/мин'],
  Фильтры: ['Тонкость фильтрации, мкм'],
  Манометры: ['Диапазон, МПа'],
  Баки: ['Объём, л'],
  Гидромоторы: ['Рабочий объём, см³'],
  Гидроаккумуляторы: ['Объём, л'],
  Комплектующие: [],
};
const demo = (
  category: string,
  name: string,
  model: string,
  symbol: string,
  cost: number | null,
  values: string[],
): Product => ({
  id: `demo-${model}`,
  category,
  name,
  model,
  symbol: symbol ? `oil.${symbol}` : '',
  maker: 'Демо',
  demo: true,
  photo: '',
  supplier: '',
  cents: cost === null ? null : cost * 100,
  specs: values.map((value, i) => ({ key: categories[category]?.[i] ?? 'Исполнение', value })),
});
export const samples = [
  demo('Насосы', 'Насос шестерённый', 'НШ-32', 'fixed-displacement-pump', 18500, ['32', '16']),
  demo('Распределители', 'Гидрораспределитель 4/3', 'РГ-40', '4-3-way-hand-lever-valve-tandem-centre', 12700, [
    '40',
    '25',
    'Рычаг',
  ]),
  demo('Гидроцилиндры', 'Гидроцилиндр пресса', 'ГЦ-80', 'double-acting-cylinder', 32000, ['80', '45', '250']),
  demo('Клапаны', 'Предохранительный клапан', 'КП-25', 'pressure-relief-valve', 4600, ['25', '60']),
  demo('Манометры', 'Манометр радиальный', 'МН-40', 'pressure-gauge', 850, ['0–40']),
  demo('Фильтры', 'Фильтр сливной', 'ФС-10', 'filter', 4200, ['10']),
  demo('Баки', 'Гидробак', 'Б-100', 'reservoir', 13600, ['100']),
  demo('Гидроаккумуляторы', 'Гидроаккумулятор', 'ГА-4', 'accumulator', 15300, ['4']),
  demo('Гидромоторы', 'Гидромотор реверсивный', 'ГМ-50', 'hydraulic-motor-reversible', 28800, ['50']),
  demo('Комплектующие', 'Винт крепления', 'М6×40', '', 12, []),
  demo('Комплектующие', 'Монтажная плита', 'ПЛ-06', '', 2400, []),
  demo('Комплектующие', 'Кольцо уплотнительное', 'К-12', '', null, []),
];
