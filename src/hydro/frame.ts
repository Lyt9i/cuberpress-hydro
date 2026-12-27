import { type DrawItem, moveItem, text } from '../circuit/shapes.ts';
import type { Circuit, Sheet, Stamp } from '../circuit/types.ts';
import { widths } from './gostWidths.ts';

export const ESKD = 'eskd';
export const eskdLabel = 'ЕСКД · ГОСТ Р 2.104-2023';
const fields = {
  code: 'Обозначение изделия',
  company: 'Организация',
  designer: 'Разработал',
  designed: 'Дата разработки',
  reviewer: 'Проверил',
  reviewed: 'Дата проверки',
  technical: 'Техконтроль',
  technicalDate: 'Дата техконтроля',
  control: 'Нормоконтроль',
  controlDate: 'Дата нормоконтроля',
  approved: 'Утвердил',
  approvedDate: 'Дата утверждения',
  letter: 'Литера',
  revision: 'Версия',
};
export function eskdStamp(values: Record<string, string> = {}): Stamp {
  return {
    visible: true,
    rows: Object.entries(fields).map(([id, label]) => ({
      id: `${ESKD}-${id}`,
      cells: [{ id, label, value: values[id] ?? (id === 'company' ? 'Cuberpress' : '') }],
    })),
  };
}
export const isEskd = (stamp: Stamp) => stamp.rows[0]?.id === 'eskd-code';
export function properties(stamp: Stamp) {
  const values = Object.fromEntries(stamp.rows.flatMap((r) => r.cells.map((c) => [c.id, c.value.trim()])));
  return isEskd(stamp) ? values : { designer: values.designer ?? '', company: 'Cuberpress', code: '' };
}
export function fitsFrame(sheet: Sheet) {
  return sheet.widthMm >= 210 && sheet.heightMm >= 210;
}
export function drawingCode(c: Circuit, kind: 'drawing' | 'spec' | 'list') {
  const id = properties(c.stamp).code?.trim();
  if (!id) return '';
  const suffix = c.domain === 'hydraulic' ? 'Г3' : c.domain === 'pneumatic' ? 'П3' : 'Э3';
  return id + (kind === 'spec' ? '' : (kind === 'list' ? ' П' : ' ') + suffix);
}

const clean = (value: string) => value.replaceAll('\u00ad', '').replaceAll('Ø', '⌀').replace(/\s+/g, ' ').trim();
const measure = (s: string) => Array.from(s).reduce((a, c) => a + (widths.get(c) ?? 1100), 0) / 1000;
export function wrapCell(value: string, width: number, height = 2.5) {
  const rows: string[] = [];
  let line = '';
  for (const word of clean(value).split(' ')) {
    if (line && measure(`${line} ${word}`) * height > width) {
      rows.push(line);
      line = '';
    }
    if (line) line += ' ';
    for (const ch of word) {
      if (line && (measure(line) + measure(ch)) * height > width) {
        rows.push(line);
        line = '';
      }
      line += ch;
    }
  }
  rows.push(line);
  return rows;
}

// All coordinates are millimetres. OpenGost Type B has 1000 cap units per 1700 em.
export class Pen {
  items: DrawItem[] = [];
  path(d: string, thin = false) {
    this.items.push({ kind: 'path', d, width: thin ? 0.25 : 0.6, stroke: '#000000', fill: '' });
  }
  rule(x: number, y: number, x2: number, y2: number, thin = false) {
    this.path(`M${x} ${y}L${x2} ${y2}`, thin);
  }
  box(x: number, y: number, w: number, h: number) {
    this.path(`M${x} ${y}h${w}v${h}h${-w}z`);
  }
  label(
    x: number,
    y: number,
    width: number,
    value: string | undefined,
    h = 2.5,
    angle = 0,
    left = false,
    underline = false,
  ) {
    if (!value) return;
    const s = clean(value);
    if (!s) return;
    const cap = Math.min(h, width / Math.max(1, measure(s)));
    const fallback = Array.from(s).some((ch) => !widths.has(ch));
    const a = (angle * Math.PI) / 180;
    const baseline = cap * 0.49;
    this.items.push({
      ...text(
        x - Math.sin(a) * baseline,
        y + Math.cos(a) * baseline,
        s,
        cap * (fallback ? 1.32 : 1.7),
        false,
        left ? 'start' : 'middle',
        '#000000',
      ),
      font: fallback ? 'onest' : 'gost',
      angle,
      underline,
    });
  }
}

// ГОСТ Р 2.104-2023, приложение Б. Coordinates relative to the upper left of the title block.
function block(c: Circuit, kind: 'drawing' | 'spec' | 'list', number: number, total: number) {
  const p = new Pen();
  const first = number === 1;
  const graph = kind === 'drawing';
  const h = first ? (graph ? 55 : 40) : 15;
  const f = properties(c.stamp);
  const code = drawingCode(c, kind);
  const changes = first && graph ? 25 : 15;
  p.box(0, 0, 185, h);
  for (const x of [7, 17, 40, 55, 65]) p.rule(x, 0, x, x === 7 ? changes : h);
  for (let y = 5; y < h; y += 5) p.rule(0, y, 65, y, y !== changes && y !== changes - 5);
  for (const [x, w, s] of [
    [0, 7, 'Изм.'],
    [7, 10, 'Лист'],
    [17, 23, '№ докум.'],
    [40, 15, 'Подп.'],
    [55, 10, 'Дата'],
  ] as const)
    p.label(x + w / 2, changes - 2.5, w - 1, s);
  const version = first ? 175 : 165;
  p.rule(version, 0, version, 15);
  p.rule(version, 5, 185, 5);
  p.label(version + 5, 2.5, 9, 'Вер.');
  p.label(version + 5, 10, 9, f.revision);
  p.label((65 + version) / 2, 7.5, version - 69, code, 5);
  if (!first) {
    p.rule(175, 0, 175, 15);
    p.label(180, 2.5, 9, 'Лист');
    p.label(180, 10, 9, String(number), 3.5);
    return { items: p.items, h };
  }
  const names = [
    ['Разраб.', f.designer, f.designed],
    ['Пров.', f.reviewer, f.reviewed],
    ...(graph ? [['Т. контр.', f.technical, f.technicalDate]] : []),
    ['', '', ''],
    ['Н. контр.', f.control, f.controlDate],
    ['Утв.', f.approved, f.approvedDate],
  ];
  names.forEach(([label, name, date], i) => {
    const y = changes + 2.5 + 5 * i;
    p.label(1, y, 15, label, 2.5, 0, true);
    p.label(18, y, 21, name, 2.5, 0, true);
    p.label(60, y, 9, date);
  });
  p.rule(65, 15, 185, 15);
  p.rule(135, 15, 135, h);
  p.rule(135, 20, 185, 20);
  p.rule(135, h - 15, 185, h - 15);
  p.rule(150, 15, 150, h - 15 - (graph ? 5 : 0));
  for (const x of [140, 145]) p.rule(x, 20, x, h - 15 - (graph ? 5 : 0), true);
  p.label(142.5, 17.5, 14, 'Лит.');
  Array.from(f.letter ?? '')
    .slice(0, 3)
    .forEach((ch, i) => void p.label(137.5 + i * 5, graph ? 27.5 : 22.5, 4, ch));
  if (graph) {
    p.rule(65, 40, 135, 40);
    p.rule(167, 15, 167, 35);
    p.rule(135, 35, 185, 35);
    p.rule(155, 35, 155, 40);
    p.label(158.5, 17.5, 15, 'Масса');
    p.label(176, 17.5, 17, 'Масштаб');
    p.label(145, 37.5, 18, `Лист ${number}`);
    p.label(170, 37.5, 28, `Листов ${total}`);
  } else {
    p.rule(165, 15, 165, 25);
    p.label(157.5, 17.5, 14, 'Лист');
    p.label(175, 17.5, 19, 'Листов');
    p.label(157.5, 22.5, 14, String(number));
    p.label(175, 22.5, 19, String(total));
  }
  const doc = graph
    ? c.domain === 'hydraulic'
      ? 'Схема гидравлическая'
      : c.domain === 'pneumatic'
        ? 'Схема пневматическая'
        : 'Схема электрическая'
    : '';
  const lines = graph ? [doc, 'принципиальная'] : [kind === 'spec' ? 'Спецификация' : 'Перечень элементов'];
  const name = wrapCell(c.name, 66, 3.5);
  const limit = graph ? 2 : 3;
  const title = name.length <= limit ? name : [name.slice(0, limit - 1).join(' '), name.slice(limit - 1).join(' ')];
  const all = [...title, ...lines];
  all.forEach(
    (v, i) => void p.label(100, 27.5 + (i - (all.length - 1) / 2) * 5.5, 66, v, i < title.length ? 3.5 : 2.5),
  );
  p.label(160, h - 7.5, 46, f.company, 3.5);
  return { items: p.items, h };
}

export function frame(
  c: Circuit,
  sheet: Sheet,
  number: number,
  total: number,
  kind: 'drawing' | 'spec' | 'list',
  left = 0,
) {
  const { widthMm: w, heightMm: h } = sheet;
  const p = new Pen();
  const right = w - 5,
    bottom = h - 5;
  p.box(20, 5, w - 25, h - 10);
  const title = block(c, kind, number, total);
  p.items.push(...title.items.map((i) => moveItem(i, right - 185, bottom - title.h)));
  // Inventory strip and the rotated document designation, figures Б.1–Б.3 and В.1–В.2.
  let y = bottom;
  const strip: [number, string][] = [
    [25, 'Инв. № подл.'],
    [35, 'Подп. и дата'],
    [25, 'Взам. инв. №'],
    [25, 'Инв. № дубл.'],
    [35, 'Подп. и дата'],
  ];
  if (number === 1 && h >= 275) strip.push([60, 'Справ. №'], [60, 'Перв. примен.']);
  for (const [length, s] of strip) {
    p.box(8, y - length, 12, length);
    p.rule(13, y - length, 13, y);
    p.label(10.5, y - length / 2, length - 1, s, 2.5, -90);
    y -= length;
  }
  if (kind === 'drawing') {
    const code = drawingCode(c, kind);
    if (w < h && sheet.format !== 'A4') {
      p.box(right - 14, 5, 14, 70);
      p.label(right - 7, 40, 66, code, 5, 90);
    } else {
      p.box(20, 5, 70, 14);
      p.label(55, 12, 66, code, 5, 180);
    }
  }
  p.label(right - 90, h - 2.5, 52, 'Копировал');
  p.label(right - 26, h - 2.5, 44, `Формат ${sheet.format === 'custom' ? `${w}×${h}` : sheet.format}`);
  return left ? p.items.map((i) => moveItem(i, left, 0)) : p.items;
}
