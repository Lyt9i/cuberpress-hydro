import { useState } from 'react';
import { isWireMark } from '../catalog/links.ts';
import { formatNumber, valueText } from '../circuit/labels.ts';
import { partTitle } from '../circuit/title.ts';
import { download } from '../files/download.ts';
import { Dialog } from '../ui/common/Dialog.tsx';
import { goToPart } from '../ui/sheet/jump.ts';
import { setDialog, useEditor } from '../ui/state/editor.ts';
import { usePrefs } from '../ui/state/prefs.ts';
import { money, primary, specification } from './products.ts';
import { saveExcel } from './stock.ts';

const headings = ['Поз.', 'Наименование', 'Производитель', 'Артикул', 'Параметры', 'Комплектация'];
const close = () => setDialog(null);

export const ListWindow = () => {
  const circuit = useEditor((s) => s.circuit);
  const unit = usePrefs((s) => s.pressureUnit);
  const [spec, toggle] = useState(false);
  const [prices, showPrices] = useState(true);
  const rows = circuit.parts
    .filter((p) => !isWireMark(p.type))
    .toSorted((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true }))
    .map((p) => ({
      part: p,
      cells: [
        p.name,
        partTitle(p, 'ru'),
        p.manufacturer || primary(p)?.maker || '',
        p.article || primary(p)?.model || '',
        [
          valueText(p, 'ru', unit),
          ...(
            [
              ['pistonMm', 'Поршень', 'мм'],
              ['rodMm', 'Шток', 'мм'],
              ['strokeMm', 'Ход', 'мм'],
              ['flowLpm', 'Подача', 'л/мин'],
              ['volumeL', 'Объём', 'л'],
            ] as const
          ).flatMap(([key, label, dimension]) => {
            const value = p.fields[key];
            return value === undefined ? [] : [`${label} ${formatNumber(value, 'ru')} ${dimension}`];
          }),
        ]
          .filter(Boolean)
          .join(', '),
        primary(p)?.name ?? p.accounted ?? '—',
      ],
    }));
  const { list, total, missing, unassigned, demo } = specification(circuit.parts);
  const partial = missing > 0 || unassigned.length > 0;
  const title = spec ? 'Спецификация' : 'Перечень элементов';
  const columns = [
    'Поз.',
    'Наименование',
    'Модель',
    'Производитель',
    'Кол-во',
    ...(prices ? ['Цена, ₽', 'Сумма, ₽'] : []),
  ];
  const data = list.map(({ item, count, positions }) => [
    positions.map((p) => p.name || partTitle(p, 'ru')).join(', '),
    item.name + (item.demo ? ' (демо)' : ''),
    item.model,
    item.maker,
    count,
    ...(prices ? (item.cents === null ? ['', ''] : [item.cents / 100, (item.cents * count) / 100]) : []),
  ]);
  const summary = partial ? 'Частичная сумма' : 'Итого';
  const table = spec
    ? [
        columns,
        ...data,
        ...(prices ? [[summary, '', '', '', '', '', total / 100]] : []),
        ...(unassigned.length
          ? [['Без основного изделия', unassigned.map((p) => p.name || partTitle(p, 'ru')).join(', ')]]
          : []),
        ...(prices && missing ? [['Без цены', missing]] : []),
      ]
    : [headings, ...rows.map((r) => r.cells)];
  const save = () => {
    const csv = table
      .map((row) =>
        row
          .map((v) => {
            const cell = typeof v === 'number' ? String(v).replace('.', ',') : v;
            const text = /^\s*[=+@-]/.test(cell) ? `'${cell}` : cell;
            return `"${text.replaceAll('"', '""')}"`;
          })
          .join(';'),
      )
      .join('\r\n');
    download(`\uFEFF${csv}`, `${circuit.name || 'Схема'} — ${title}.csv`, 'text/csv;charset=utf-8');
  };
  return (
    <Dialog wide title={title} onClose={close}>
      <div className="bom-tools">
        <div className="switch">
          <button type="button" aria-pressed={!spec} onClick={() => toggle(false)}>
            Элементы
          </button>
          <button type="button" aria-pressed={spec} onClick={() => toggle(true)}>
            Спецификация
          </button>
        </div>
        {spec && (
          <>
            <label>
              <input type="checkbox" checked={prices} onChange={(e) => showPrices(e.target.checked)} /> С ценами
            </label>
            {prices && (
              <strong>
                {summary} · {money(total)}
              </strong>
            )}
          </>
        )}
      </div>
      {spec ? (
        <>
          {demo && <p className="bom-warn">Включены демонстрационные изделия. Данные и цены вымышлены.</p>}
          {partial && (
            <p className="bom-warn">
              Расчёт неполный. Без цены — {missing}. Без основного изделия — {unassigned.length}.{' '}
              {unassigned.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    close();
                    goToPart(p);
                  }}
                >
                  {p.name || partTitle(p, 'ru')} 
                </button>
              ))}
            </p>
          )}
          {list.length ? (
            <div className="hydro-list bom-grid">
              <table>
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.map((r, i) => (
                    <tr key={r.key}>
                      <td>
                        {r.positions.map((p) => (
                          <button
                            type="button"
                            key={p.id}
                            onClick={() => {
                              close();
                              goToPart(p);
                            }}
                          >
                            {p.name || partTitle(p, 'ru')} 
                          </button>
                        ))}
                      </td>
                      {data[i]?.slice(1).map((cell, j) => (
                        <td key={columns[j + 1]}>
                          {typeof cell === 'number' ? cell.toLocaleString('ru-RU') : cell || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>Выберите элемент на схеме и откройте «Комплектация», чтобы добавить изделия.</p>
          )}
          <small>
            Количество указано в штуках. Аналоги и изделия, входящие в комплект поставки, исключены из закупки.
          </small>
        </>
      ) : rows.length ? (
        <>
          <div className="hydro-list">
            <table>
              <thead>
                <tr>
                  {headings.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ part, cells }) => (
                  <tr key={part.id}>
                    <td>
                      <button
                        type="button"
                        onClick={() => {
                          close();
                          goToPart(part);
                        }}
                        title="Показать на схеме"
                      >
                        {part.name || 'Найти'}
                      </button>
                    </td>
                    {cells.slice(1).map((text, i) => (
                      <td key={headings[i + 1]}>{text || '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="faint">Нажмите на позицию, чтобы найти элемент на схеме.</p>
        </>
      ) : (
        <p>Добавьте на лист первый элемент из библиотеки.</p>
      )}
      <div className="dialog-end">
        <button type="button" className="plain" onClick={close}>
          Закрыть
        </button>
        <button
          type="button"
          className="plain"
          disabled={spec ? !list.length : !rows.length}
          onClick={() => saveExcel(table, `${circuit.name || 'Схема'} — ${title}`)}
        >
          Скачать Excel
        </button>
        <button type="button" className="main" disabled={spec ? !list.length : !rows.length} onClick={save}>
          Скачать CSV
        </button>
      </div>
    </Dialog>
  );
};
