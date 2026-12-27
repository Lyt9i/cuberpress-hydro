import { isWireMark } from '../catalog/links.ts';
import { formatNumber, valueText } from '../circuit/labels.ts';
import { partTitle } from '../circuit/title.ts';
import { download } from '../files/download.ts';
import { Dialog } from '../ui/common/Dialog.tsx';
import { goToPart } from '../ui/sheet/jump.ts';
import { setDialog, useEditor } from '../ui/state/editor.ts';
import { usePrefs } from '../ui/state/prefs.ts';

const headings = ['Поз.', 'Наименование', 'Производитель', 'Артикул', 'Параметры'];
const close = () => setDialog(null);

export const ListWindow = () => {
  const circuit = useEditor((s) => s.circuit);
  const unit = usePrefs((s) => s.pressureUnit);
  const rows = circuit.parts
    .filter((p) => !isWireMark(p.type))
    .toSorted((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true }))
    .map((p) => ({
      part: p,
      cells: [
        p.name,
        partTitle(p, 'ru'),
        p.manufacturer ?? '',
        p.article ?? '',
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
      ],
    }));
  const save = () => {
    const csv = [headings, ...rows.map((r) => r.cells)]
      .map((row) =>
        row
          .map((cell) => {
            const text = /^\s*[=+@-]/.test(cell) ? `'${cell}` : cell;
            return `"${text.replaceAll('"', '""')}"`;
          })
          .join(';'),
      )
      .join('\r\n');
    download(`\uFEFF${csv}`, `${circuit.name || 'Схема'} — перечень.csv`, 'text/csv;charset=utf-8');
  };
  return (
    <Dialog wide title="Перечень элементов" onClose={close}>
      {rows.length ? (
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
        <button type="button" className="main" disabled={!rows.length} onClick={save}>
          Скачать CSV
        </button>
      </div>
    </Dialog>
  );
};
