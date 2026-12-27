import { useCallback, useEffect, useState } from 'react';
import { titleOf } from '../../circuit/defaults.ts';
import { forgetCircuit, keepCircuit, listCircuits, type SavedCircuit } from '../../files/browser.ts';
import { Brand } from '../../hydro/Brand.tsx';
import { CylinderDrawing } from '../../hydro/CylinderDrawing.tsx';
import { templates } from '../../hydro/templates.ts';
import { Dialog } from '../common/Dialog.tsx';
import { Icon } from '../common/Icon.tsx';
import { goTo, openCircuit, openToLook, setDialog, useEditor } from '../state/editor.ts';
import { openFiles, saveAllCircuits } from '../state/files.ts';
import { chooseCircuit } from '../state/hotkeys.ts';
import { startProject } from '../state/project.ts';
import { useLang, useT } from '../state/text.ts';
import { Preview } from './Preview.tsx';

export const Start = () => {
  const t = useT();
  const lang = useLang();
  const storage = useEditor((s) => s.storage);
  const [saved, setSaved] = useState<readonly SavedCircuit[]>([]);
  const [doomed, setDoomed] = useState<SavedCircuit | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    try {
      setSaved(await listCircuits());
    } catch {
      useEditor.setState({ storage: false });
    }
  }, []);
  const notice = useEditor((s) => s.notice);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a notice tells that circuits were added
  useEffect(() => void reload(), [reload, notice]);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: files can be dropped anywhere, the button "Open file" does the same
    <div
      className="start"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void openFiles(e.dataTransfer.files);
      }}
    >
      <header>
        <Brand />
        <nav>
          <button type="button" className="link" onClick={() => goTo('parts')}>
            <Icon name="library" size={18} />
            Символы
          </button>
          <button type="button" className="link" onClick={() => setDialog('products')}>
            <Icon name="list" size={18} />
            Каталог комплектующих
          </button>
          <button type="button" className="link" onClick={() => goTo('guide')}>
            <Icon name="book" size={18} />
            Руководство
          </button>
          <button
            type="button"
            className="link"
            aria-label="О программе"
            title="О программе"
            onClick={() => setDialog('about')}
          >
            <Icon name="info" size={19} />
          </button>
        </nav>
      </header>
      <main>
        <section className="hydro-intro">
          <div>
            <h1>Гидравлические схемы</h1>
            <div className="project-actions">
              <button type="button" className="create" onClick={() => startProject('hydraulic')}>
                <Icon name="add" size={19} />
                Новая схема
              </button>
              <button type="button" onClick={chooseCircuit}>
                <Icon name="folder" size={20} />
                Открыть файл
              </button>
            </div>
          </div>
          <CylinderDrawing />
        </section>
        <div className="mine">
          <h2>Шаблоны</h2>
          <button type="button" className="link" onClick={() => goTo('study')}>
            Учебные примеры
            <Icon name="arrow" size={17} />
          </button>
        </div>
        <div className="hydro-templates">
          {templates.map((c) => (
            <button type="button" key={c.name} onClick={() => openToLook(c)}>
              <span className="plan">
                <Preview circuit={c} />
              </span>
              <span className="plan-title">
                {c.name}
                <Icon name="arrow" size={19} />
              </span>
            </button>
          ))}
        </div>
        <div className="mine">
          <h2>{t('myCircuits')}</h2>
          {saved.length > 1 && (
            <button type="button" className="link" onClick={() => void saveAllCircuits()}>
              {t('saveAll')}
            </button>
          )}
        </div>
        {!storage && <p className="warning">{t('storageOff')}</p>}
        {storage && !saved.length && (
          <button className="hydro-drop" type="button" onClick={chooseCircuit}>
            <Icon name="upload" size={26} />
            <span>
              Перетащите файл .pstn или откройте с компьютера<small>Изменённые схемы сохраняются в этом браузере</small>
            </span>
          </button>
        )}
        <ul className="saved">
          {saved.map((s) => (
            <li key={s.id} className={s.circuit.domain}>
              <button
                type="button"
                className="picture"
                aria-label={titleOf(s.circuit, lang)}
                onClick={() => openCircuit(s.circuit, s.id)}
              >
                <Preview circuit={s.circuit} />
              </button>
              <div className="row">
                <input
                  aria-label={t('rename')}
                  key={lang}
                  defaultValue={titleOf(s.circuit, lang)}
                  maxLength={200}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  onBlur={(e) => {
                    const name = e.currentTarget.value.trim();
                    if (!name || name === titleOf(s.circuit, lang)) {
                      e.currentTarget.value = titleOf(s.circuit, lang);
                      return;
                    }
                    void keepCircuit({ ...s, circuit: { ...s.circuit, name } }).then(reload);
                  }}
                />
                <button
                  type="button"
                  aria-label={t('deleteCircuit')}
                  title={t('deleteCircuit')}
                  onClick={() => setDoomed(s)}
                >
                  <Icon name="delete" size={18} />
                </button>
              </div>
              <time dateTime={new Date(s.updatedAt).toISOString()}>
                {new Date(s.updatedAt).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })}
              </time>
            </li>
          ))}
        </ul>
      </main>
      {doomed && (
        <Dialog title={t('deleteCircuit')} onClose={() => setDoomed(null)}>
          <p>{t('deleteAsk', titleOf(doomed.circuit, lang))}</p>
          <div className="dialog-end">
            <button type="button" className="plain" onClick={() => setDoomed(null)}>
              {t('cancel')}
            </button>
            <button
              type="button"
              className="main danger"
              onClick={() => {
                void forgetCircuit(doomed.id).then(reload);
                setDoomed(null);
              }}
            >
              {t('delete')}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
};
