import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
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
