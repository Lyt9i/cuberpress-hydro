import { useMemo } from 'react';
import { isWireMark } from '../catalog/links.ts';
import { partTitle } from '../circuit/title.ts';
import { findProblems } from '../simulation/problems.ts';
import { Icon } from '../ui/common/Icon.tsx';
import { Panel } from '../ui/editor/Panel.tsx';
import { goToPart } from '../ui/sheet/jump.ts';
import { select, setDialog, useEditor } from '../ui/state/editor.ts';
import { problemText } from '../ui/state/problemText.ts';
import { useT } from '../ui/state/text.ts';
import { primary } from './products.ts';

export const Inspector = () => {
  const circuit = useEditor((s) => s.circuit);
  const selected = useEditor((s) => s.selection.length > 0);
  const t = useT();
  const problems = useMemo(() => findProblems(circuit, (p) => p.name || partTitle(p, 'ru')), [circuit]);
  const parts = circuit.parts
    .filter((p) => !isWireMark(p.type))
    .toSorted((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true }));
  return (
    <aside className="inspector">
      <h2>
        {selected ? 'Свойства' : 'Состав схемы'}
        {selected ? (
          <button type="button" aria-label="Снять выделение" onClick={() => select([])}>
            <Icon name="close" size={18} />
          </button>
        ) : (
          <small>{parts.length}</small>
        )}
      </h2>
      {selected ? (
        <Panel dedicated />
      ) : (
        <>
          {!parts.length ? (
            <p className="faint">
              Перетащите элемент из библиотеки на лист. Для соединения протяните линию от одного порта к другому.
            </p>
          ) : (
            <div className="hydro-row-list">
              {parts.map((p) => (
                <button type="button" key={p.id} title={partTitle(p, 'ru')} onClick={() => goToPart(p)}>
                  <b>{p.name || '—'}</b>
                  <span>
                    {partTitle(p, 'ru')}
                    {(primary(p) || p.article) && <small>{primary(p)?.model || primary(p)?.name || p.article}</small>}
                  </span>
                </button>
              ))}
            </div>
          )}
          {parts.length > 0 && (
            <button className="full-list" type="button" onClick={() => setDialog('bom')}>
              Перечень и спецификация
              <Icon name="arrow" size={16} />
            </button>
          )}
          {parts.length > 0 && (
            <section>
              <h3>Проверка соединений</h3>
              {!problems.length && (
                <p>
                  <Icon name="check" size={17} />
                  Замечаний нет
                </p>
              )}
              {problems.map((p) => (
                <button
                  type="button"
                  key={p.kind + p.parts.join()}
                  onClick={() => {
                    const item = parts.find((q) => p.parts.includes(q.id));
                    if (item) goToPart(item);
                  }}
                >
                  {problemText(p, t)}
                </button>
              ))}
            </section>
          )}
        </>
      )}
    </aside>
  );
};
