import { openDB } from 'idb';
import { z } from 'zod';
import { allParts } from '../catalog/index.ts';
import { download } from '../files/download.ts';
import { type Product, parsePrice, productSchema } from './products.ts';
import { sheet, workbook } from './workbook.ts';

const records = z
  .array(productSchema)
  .max(5000)
  .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length);
const backup = z.object({ format: z.literal('cuberpress-products'), version: z.literal(1), products: records });
const open = () =>
  openDB('cuberpress-products', 1, {
    upgrade(db) {
      db.createObjectStore('catalog');
    },
  });
export type Stock = { revision: number; products: Product[] };
export async function loadStock(): Promise<Stock> {
  const db = await open();
  try {
    const saved = await db.get('catalog', 'current');
    return saved
      ? { revision: saved.revision, products: records.parse(saved.products) }
      : { revision: 0, products: [] };
  } finally {
    db.close();
  }
}

export async function writeStock(stock: Stock, products: Product[]) {
  const next = { revision: stock.revision + 1, products: records.parse(products) };
  const db = await open();
  try {
    const tx = db.transaction('catalog', 'readwrite');
    const old = await tx.store.get('current');
    if ((old?.revision ?? 0) !== stock.revision) throw Error('Каталог изменён в другой вкладке. Откройте его заново.');
    await tx.store.put(next, 'current');
    await tx.done;
    return next;
  } finally {
    db.close();
  }
}

export const symbols = allParts
  .filter((p) => p.id.startsWith('oil.'))
  .toSorted((a, b) => a.names.ru.localeCompare(b.names.ru, 'ru'));
const symbolNames = new Map<string, string>();
for (const s of symbols) {
  const name = s.names.ru.replaceAll('\u00ad', '');
  symbolNames.set(name, symbolNames.has(name) ? '' : s.id);
}
function displaySymbol(id: string) {
  const name = symbols.find((x) => x.id === id)?.names.ru.replaceAll('\u00ad', '');
  return name && symbolNames.get(name) === id ? name : id;
}

export function printSpecs(specs: Product['specs']) {
  if (specs.some((x) => x.key.startsWith('[') || /[=\n]/.test(x.key) || /[\n]/.test(x.value)))
    return JSON.stringify(specs);
  return specs.map((x) => `${x.key} = ${x.value}`).join('\n');
}
export function readSpecs(cell: string) {
  if (!cell) return [];
  if (cell.startsWith('[')) return JSON.parse(cell);
  return cell.split(/\r?\n/).map((line) => {
    const cut = line.indexOf('=');
    if (cut < 1) throw Error('Не указано название характеристики.');
    return { key: line.slice(0, cut).trim(), value: line.slice(cut + 1).trim() };
  });
}
const header = [
  'Наименование',
  'Категория',
  'Модель',
  'Производитель',
  'Цена, ₽',
  'Поставщик',
  'Символ',
  'Характеристики',
  'ID',
];
export function saveExcel(rows: (string | number)[][], name: string) {
  download(workbook(rows), `${name}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
export function exportStock(products: Product[], excel: boolean) {
  if (!excel)
    return download(
      JSON.stringify({ format: 'cuberpress-products', version: 1, products }),
      'Hydro — каталог.json',
      'application/json',
    );
  saveExcel(
    [
      header,
      ...products.map((p) => [
        p.name,
        p.category,
        p.model,
        p.maker,
        p.cents === null ? '' : p.cents / 100,
        p.supplier,
        displaySymbol(p.symbol),
        printSpecs(p.specs),
        p.id,
      ]),
    ],
    'Hydro — каталог',
  );
}
export async function importStock(file: File, current: Product[]) {
  const excel = /\.xlsx$/i.test(file.name);
  if (excel && file.size > 10000000) throw Error('Размер таблицы Excel должен быть до 10 МБ.');
  if (!excel) return backup.parse(JSON.parse(await file.text())).products;
  const [columns, ...data] = sheet(new Uint8Array(await file.arrayBuffer()));
  if (!columns || !header.every((h, i) => h === columns[i]))
    throw Error('Проверьте заголовки таблицы. Используйте выгрузку Excel из каталога как шаблон.');
  const products = data.map((row, i) => {
    const [name, category, model = '', maker = '', price = '', supplier = '', symbol = '', spec = '', id = ''] = row;
    try {
      return productSchema.parse({
        name,
        category,
        model,
        maker,
        supplier,
        symbol: symbolNames.get(symbol) || symbol,
        cents: parsePrice(price),
        specs: readSpecs(spec),
        id: id || crypto.randomUUID(),
        photo: current.find((p) => p.id === id)?.photo ?? '',
        demo: false,
      });
    } catch {
      throw Error(`Проверьте данные в строке ${i + 2} таблицы Excel.`);
    }
  });
  return records.parse(products);
}
export function validateProducts(imported: Product[]) {
  if (!imported.length || imported.some((p) => p.demo || p.id.startsWith('demo-')))
    throw Error('Нужны пользовательские изделия. Демо хранится отдельно.');
}
export async function photoOf(file: File) {
  if (file.size > 15000000 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('Выберите PNG, JPEG или WebP до 15 МБ.');
  const bitmap = await createImageBitmap(file);
  try {
    const k = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * k));
    canvas.height = Math.max(1, Math.round(bitmap.height * k));
    const context = canvas.getContext('2d');
    if (!context) throw Error('Фото недоступно.');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.84);
  } finally {
    bitmap.close();
  }
}
