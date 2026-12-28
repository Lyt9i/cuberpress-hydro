import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PDFDocument } from '@cantoo/pdf-lib';
import { expect, type Page, test } from '@playwright/test';

type XY = readonly [number, number];

/** Turns millimetres of the sheet into pixels of the window */
const toScreen = async (page: Page, [x, y]: XY): Promise<XY> =>
  page.evaluate(
    ([mx, my]) => {
      const g = document.querySelector<SVGGElement>('.sheet > g');
      const m = g?.transform.baseVal.consolidate()?.matrix;
      const r = document.querySelector('.sheet')?.getBoundingClientRect();
      if (!m || !r) throw new Error('no sheet');
      return [r.x + m.e + mx * m.a, r.y + m.f + my * m.a] as const;
    },
    [x, y] as const,
  );

const drag = async (page: Page, from: XY, to: XY): Promise<void> => {
  await page.mouse.move(...(await toScreen(page, from)));
  await page.mouse.down();
  await page.mouse.move(...(await toScreen(page, to)), { steps: 8 });
  await page.mouse.up();
};

const place = async (page: Page, part: string, at: XY): Promise<void> => {
  const cell = page.locator(`[data-part="${part}"]`);
  await cell.scrollIntoViewIfNeeded();
  const box = await cell.boundingBox();
  if (!box) throw new Error(part);
  await page.mouse.move(box.x + box.width / 2, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(...(await toScreen(page, at)), { steps: 6 });
  await page.mouse.up();
};

const saved = async (page: Page, act: () => Promise<void>): Promise<{ name: string; path: string }> => {
  const [file] = await Promise.all([page.waitForEvent('download'), act()]);
  return { name: file.suggestedFilename(), path: await file.path() };
};

const saveCircuit = async (page: Page) => {
  const { path } = await saved(page, () => page.keyboard.press('Control+s'));
  return JSON.parse(await readFile(path, 'utf8'));
};

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(7500);
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(resolve('index.html')).href);
  await expect(page.getByRole('heading', { name: 'Гидравлические схемы' })).toBeVisible();
});
test('Новая схема, порты, отмена и повтор, перенос, импорт', async ({ page }) => {
  await page.locator('.create').click();
  await place(page, 'oil.double-acting-cylinder', [100, 40]);
  await place(page, 'oil.4-3-way-hand-lever-valve-tandem-centre', [100, 90]);
  await drag(page, [97.5, 82.5], [92.5, 45]);
  await drag(page, [102.5, 82.5], [110, 45]);
  const c = await saveCircuit(page);
  expect(c.parts.map((p: { name: string }) => p.name)).toEqual(['Ц1', 'Р1']);
  expect(c.lines).toHaveLength(2);
  await page.keyboard.press('Control+z');
  expect((await saveCircuit(page)).lines).toHaveLength(1);
  await page.keyboard.press('Control+y');
  await drag(page, [100, 40], [125, 50]);
  const file = await saved(page, () => page.keyboard.press('Control+s'));
  const buffer = await readFile(file.path);
  expect(JSON.parse(buffer.toString()).parts[0].x).toBe(125);
  await page.locator('.top .logo').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Открыть файл', exact: true }).click();
  await (await chooser).setFiles({ name: file.name, mimeType: 'application/json', buffer });
  await expect(page.locator('.sheet')).toBeVisible();
  expect((await saveCircuit(page)).lines).toEqual(JSON.parse(buffer.toString()).lines);
});
test('Карточка, перечень, локальное хранение, CSV, PDF и пуск', async ({ page }) => {
  await page.locator('.hydro-templates button').first().click();
  await page.locator('.hydro-row-list button').filter({ hasText: 'Ц1' }).click();
  await page.getByLabel('Производитель', { exact: true }).fill('Пример');
  await page.getByLabel('Артикул', { exact: true }).fill('Ц-0123');
  const c = await saveCircuit(page);
  expect(c.parts.find((p: { name: string }) => p.name === 'Ц1').article).toBe('Ц-0123');
  await page.locator('.top .logo').click();
  await expect(page.locator('.saved .picture').first()).toBeVisible();
  await page.reload();
  await page.locator('.saved .picture').first().click();
  await page.locator('.open-bom').click();
  const csv = await saved(page, () => page.getByText('Скачать CSV').click());
  expect(await readFile(csv.path, 'utf8')).toContain('"Пример";"Ц-0123"');
  await page.keyboard.press('Escape');
  await page.locator('.quick-files button').last().click();
  const pdf = await saved(page, () => page.locator('dialog .main').click());
  const bytes = await readFile(pdf.path);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(bytes.length).toBeGreaterThan(4000);
  await page.locator('button.run').click();
  await expect(page.locator('.run-panel')).toBeVisible();
  await page.locator('button.run').click();
  await expect(page.locator('.inspector')).toBeVisible();
});
test('Узкий экран и все шаблоны', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (let i = 0; i < 3; i++) {
    await page.locator('.hydro-templates button').nth(i).click();
    await expect(page.locator('.sheet')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.locator('.top .logo').click();
  }
});
test('Каталог, фото, Excel, JSON, размещение и снимок в схеме', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Каталог комплектующих').click();
  await button('Новое изделие').click();
  await page.getByLabel('Наименование', { exact: true }).fill('Насос & тест');
  await page.getByLabel('Категория', { exact: true }).fill('Насосы');
  await page.getByLabel('Модель / артикул').fill('00123');
  await page.getByLabel('Цена за штуку').fill('123,45');
  await page.getByLabel('Символ на схеме').selectOption('oil.fixed-displacement-pump');
  await button('+ Подача, л/мин').click();
  await page.getByLabel('Значение', { exact: true }).fill('60');
  await page.locator('.stock-photo input').setInputFiles('docs/editor.png');
  await expect(page.locator('.stock-photo img')).toBeVisible();
  await button('Сохранить изделие').click();
  await expect(page.locator('.stock-row')).toContainText('Насос & тест');
  await page.reload();
  await button('Каталог комплектующих').click();
  await expect(page.locator('.stock-detail img')).toBeVisible();
  const json = await saved(page, () => button('Копия JSON').click());
  const excel = await saved(page, () => button('Excel').click());
  const backup = JSON.parse(await readFile(json.path, 'utf8'));
  expect(backup.products[0].photo.startsWith('data:image/jpeg')).toBe(true);
  const upload = page.locator('.stock-upload input');
  await upload.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('.stock-row')).toHaveCount(1);
  await upload.setInputFiles({
    name: excel.name,
    mimeType: 'application/octet-stream',
    buffer: await readFile(excel.path),
  });
  await button('Применить импорт').click();
  await expect(page.locator('.stock-row')).toHaveCount(1);
  await expect(page.locator('.stock-detail img')).toBeVisible();
  await expect(page.locator('.stock-detail')).toContainText('00123');
  page.once('dialog', (d) => void d.accept());
  await button('Удалить изделие').click();
  await expect(page.locator('.stock-row')).toHaveCount(0);
  await upload.setInputFiles({ name: json.name, mimeType: 'application/json', buffer: await readFile(json.path) });
  await button('Применить импорт').click();
  await expect(page.locator('.stock-detail img')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.create').click();
  await page.locator('.library .stock-open').click();
  await button('Разместить на листе').click();
  await page.mouse.click(...(await toScreen(page, [105, 55])));
  await page.locator('.panel .stock-open').click();
  await button('Демо · 12').click();
  await page.getByLabel('Поиск по каталогу').fill('Винт');
  await button('+ Комплектующее').click();
  await page.getByLabel('Количество М6×40').fill('4');
  await button('Сохранить состав').click();
  await expect(page.locator('.panel .stock-open')).toContainText('2');
  const file = await saved(page, () => page.keyboard.press('Control+s'));
  const buffer = await readFile(file.path);
  const item = JSON.parse(buffer.toString()).parts[0].kit[0];
  expect(item.cents).toBe(12345);
  expect(item).not.toHaveProperty('photo');
  await page.keyboard.press('Control+z');
  expect((await saveCircuit(page)).parts[0].kit).toHaveLength(1);
  await page.keyboard.press('Control+y');
  await page.locator('.library .stock-open').click();
  await button('Изменить').click();
  await page.getByLabel('Цена за штуку').fill('999');
  await button('Сохранить изделие').click();
  await expect(page.locator('.stock-detail strong')).toContainText('999');
  await page.keyboard.press('Escape');
  await page.locator('.top .logo').click();
  const chooser = page.waitForEvent('filechooser');
  await button('Открыть файл').click();
  await (await chooser).setFiles({ name: file.name, mimeType: 'application/json', buffer });
  await page.locator('.open-bom').click();
  await button('Спецификация').click();
  await expect(page.locator('.bom-tools strong')).toContainText('171,45');
  const priced = await saved(page, () => button('Скачать CSV').click());
  expect(await readFile(priced.path, 'utf8')).toContain('123,45');
  await page.getByLabel('С ценами').uncheck();
  const noPrice = await saved(page, () => button('Скачать CSV').click());
  expect(await readFile(noPrice.path, 'utf8')).not.toContain('123,45');
  const spec = await saved(page, () => button('Скачать Excel').click());
  expect((await readFile(spec.path)).subarray(0, 2).toString()).toBe('PK');
});

test('Узкий экран, привязка без цены и сохранение в черновике', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.hydro-templates button').first().click();
  await page.locator('.open-bom').click();
  await page.locator('.hydro-list button').filter({ hasText: 'Р1' }).click();
  const kit = page.locator('.panel .stock-open');
  await kit.click();
  await expect(page.locator('.stock-detail')).toContainText('РГ-40');
  await page.getByLabel('Поиск по каталогу').fill('Кольцо');
  await page.getByText('+ Комплектующее', { exact: true }).click();
  await page.getByText('Сохранить состав', { exact: true }).click();
  await expect(kit).toContainText('4');
  await page.locator('.top .logo').click();
  await expect(page.locator('.saved .picture').first()).toBeVisible();
  await page.reload();
  await page.locator('.saved .picture').first().click();
  await page.locator('.open-bom').click();
  await page.getByRole('button', { name: 'Спецификация', exact: true }).click();
  await expect(page.locator('.bom-tools strong')).toContainText('Частичная сумма');
  await expect(page.getByText(/Расчёт неполный/)).toContainText('Без цены — 1');
});

test('Рамка, реквизиты, добавление листов и реальные форматы PDF', async ({ page }) => {
  await page.locator('.hydro-templates button').first().click();
  await page.mouse.dblclick(...(await toScreen(page, [300, 245])));
  await page.getByLabel('Обозначение изделия', { exact: true }).fill('АБВГ.001');
  await page.getByLabel('Разработал', { exact: true }).fill('Иванов');
  await page.locator('dialog .main').click();
  await expect(page.locator('.sheet')).toContainText('АБВГ.001 Г3');
  await page.locator('.spec-tab').click();
  await expect(page.locator('.pdf-page svg')).toHaveAttribute('viewBox', '0 0 210 297');
  await expect(page.locator('.pdf-page')).toContainText('Иванов');
  await expect(page.locator('.pdf-page')).toContainText('М6×40');
  const file = await saved(page, () => page.locator('dialog .main').click());
  const pdf = await PDFDocument.load(await readFile(file.path));
  const formats = pdf.getPages().map((p) => [p.getWidth(), p.getHeight()].map((n) => Math.round((n * 25.4) / 72)));
  expect(formats).toEqual([
    [420, 297],
    [210, 297],
  ]);
  await page.locator('.tab-add').click();
  await page.locator('.spec-tab').click();
  await expect(page.getByLabel('Лист документа')).toHaveValue('2');
  await page.getByLabel('Перечень элементов · А4').check();
  await page.getByLabel('Следующий лист').click();
  await expect(page.locator('.pdf-page')).toContainText('АБВГ.001 ПГ3');
  await page.keyboard.press('Escape');
  const c = await saveCircuit(page);
  expect(c.moreSheets).toHaveLength(1);
  expect(c.stamp.rows[0].cells[0].value).toBe('АБВГ.001');
});

test('Поиск и переключение темы на главной и в редакторе', async ({ page }) => {
  await page.getByRole('button', { name: 'Тёмная тема' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const search = page.getByLabel('Поиск по схемам');
  await search.fill('НАСОС');
  const cards = page.locator('.hydro-templates button');
  await expect(cards).toHaveCount(1);
  await expect(cards).toHaveText('Насосная станция');
  await search.clear();
  await expect(cards).toHaveCount(3);
  await cards.first().click();
  await expect(page.locator('.sheet .paper').first()).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await page.getByRole('button', { name: 'Вид', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Тёмная тема' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('.top .logo').click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('Мобильная навигация, библиотека и свойства', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Меню', exact: true }).click();
  await page.getByRole('button', { name: 'Каталог комплектующих' }).click();
  await expect(page.locator('.stock-head')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.hydro-templates button').first().click();
  await page.locator('.library-tabs button').last().click();
  await expect(page.locator('.panel')).toBeVisible();
  await page.keyboard.press('Control+f');
  await expect(page.locator('#find-part')).toBeFocused();
  await page.locator('.library-toggle').click();
  await expect(page.locator('.library')).toBeHidden();
  await page.locator('.library-toggle').click();
  await expect(page.locator('.library')).toBeVisible();
});
