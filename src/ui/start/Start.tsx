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
import { setPrefs, usePrefs } from '../state/prefs.ts';
import { startProject } from '../state/project.ts';
import { useLang, useT } from '../state/text.ts';
import { Preview } from './Preview.tsx';

export const Start = () => {
  const t = useT();
  const lang = useLang();
  const dark = usePrefs((s) => s.darkTheme);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase();
  const matches = (title: string) => title.toLocaleLowerCase().includes(query);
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

  const visibleTemplates = templates.filter((c) => matches(c.name));
  const visibleSaved = saved.filter((s) => matches(titleOf(s.circuit, lang)));
  const home = () => {
    setMenu(false);
    setSearch('');
    window.scrollTo(0, 0);
  };
  const navigation = (
    <nav className="home-links" aria-label="Разделы Hydro">
      <button type="button" aria-current="page" onClick={home}>
        <Icon name="home" />
        Главная
      </button>
      <h3>Инструменты</h3>
      <button type="button" onClick={() => goTo('parts')}>
        <Icon name="library" />
        Символы
      </button>
      <button
        type="button"
        onClick={() => {
          setMenu(false);
          setDialog('products');
        }}
      >
        <Icon name="list" />
        Каталог комплектующих
      </button>
      <h3>Обучение</h3>
      <button type="button" onClick={() => goTo('study')}>
        <Icon name="diagram" />
        Учебные примеры
      </button>
      <button type="button" onClick={() => goTo('guide')}>
        <Icon name="book" />
        Руководство
      </button>
      <button
        className="about-link"
        type="button"
        onClick={() => {
          setMenu(false);
          setDialog('about');
        }}
      >
        <Icon name="info" />О программе
      </button>
    </nav>
  );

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
      <aside className="home-rail">
        <Brand />
        {navigation}
      </aside>
      {menu && (
        <Dialog title={<Brand />} onClose={() => setMenu(false)}>
          {navigation}
        </Dialog>
      )}
      <header className="home-bar">
        <button
          className="home-menu"
          type="button"
          aria-label="Меню"
          aria-expanded={menu}
          onClick={() => setMenu(true)}
        >
          <Icon name="menu" size={22} />
        </button>
        <label className="home-search">
          <Icon name="search" />
          <input
            type="search"
            aria-label="Поиск по схемам"
            placeholder="Поиск по схемам"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button
          className="theme-toggle"
          type="button"
          onClick={() => setPrefs({ darkTheme: !dark })}
          aria-label={t(dark ? 'lightTheme' : 'darkTheme')}
          title={t(dark ? 'lightTheme' : 'darkTheme')}
        >
          <Icon name={dark ? 'sun' : 'moon'} />
          <span>{t(dark ? 'lightTheme' : 'darkTheme')}</span>
        </button>
      </header>
      <main>
        <section className="hydro-intro">
          <div>
            <h1>Гидравлические схемы</h1>
            <p>Соберите схему, проверьте соединения и подготовьте спецификацию.</p>
            <div className="project-actions">
              <button type="button" className="create" onClick={() => startProject('hydraulic')}>
                <Icon name="add" size={18} />
                Новая схема
              </button>
              <button type="button" onClick={chooseCircuit}>
                <Icon name="folder" size={18} />
                Открыть файл
              </button>
            </div>
          </div>
          <div className="blueprint">
            <CylinderDrawing />
          </div>
        </section>
        <div className="mine">
          <h2>Шаблоны</h2>
        </div>
        {!visibleTemplates.length && <p className="faint">Нет подходящих шаблонов</p>}
        <div className="hydro-templates">
          {visibleTemplates.map((c) => (
            <button type="button" key={c.name} onClick={() => openToLook(c)}>
              <span className="plan">
                <Preview circuit={c} />
              </span>
              <span className="plan-title">
                {c.name}
                <Icon name="arrow" size={18} />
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
        {saved.length > 0 && !visibleSaved.length && <p className="faint">Нет подходящих схем</p>}
        <ul className="saved">
          {visibleSaved.map((s) => (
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
