import { useEffect, useState } from 'react';
import { findPart } from '../catalog/index.ts';
import { partTitle } from '../circuit/title.ts';
import { Dialog } from '../ui/common/Dialog.tsx';
import { Icon } from '../ui/common/Icon.tsx';
import { change, setDialog, useEditor } from '../ui/state/editor.ts';
import { blank, Picture, ProductForm } from './ProductForm.tsx';
import { type Item, included, kitSchema, money, type Product, samples, snapshot } from './products.ts';
import { exportStock, importStock, loadStock, type Stock, validateProducts, writeStock } from './stock.ts';

export function ProductsWindow() {
  const editor = useEditor((s) => s.screen === 'editor');
  const editing = useEditor((s) => s.editing);
  const part = useEditor((s) =>
    s.dialog === 'kit' ? s.circuit.parts.find((p) => p.id === s.selection[0]) : undefined,
  );
  const [kit, setKit] = useState<Item[]>(() => [...(part?.kit ?? [])]);
  const [note, setNote] = useState(part?.accounted ?? '');
  const [stock, setStock] = useState<Stock>();
  const [demo, setDemo] = useState(false);
  const [query, search] = useState('');
  const [category, filter] = useState('');
  const [match, matching] = useState(!!part && !part.kit?.length);
  const linked = part?.kit?.find((x) => x.role === 'Основное');
  const [picked, pick] = useState(linked?.id ?? '');
  const [form, setForm] = useState<Product>();
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  const [pending, setPending] = useState<Product[]>();
  const [failure, failed] = useState(false);

  useEffect(() => {
    let active = true;
    loadStock()
      .then((data) => {
        if (active) {
          setStock(data);
          setDemo(linked?.demo || !data.products.length);
        }
      })
      .catch(() => {
        if (active) {
          failed(true);
          setDemo(true);
          warn('Локальный каталог недоступен. Изменения каталога отключены.');
        }
      });
    return () => {
      active = false;
    };
  }, [linked?.demo]);
  const mine = stock?.products ?? [];
  const items = demo ? samples : mine;
  const choices = Array.from(new Set(items.map((p) => p.category))).sort((a, b) => a.localeCompare(b, 'ru'));
  const q = query.toLowerCase().trim();
  const list = items.filter(
    (p) =>
      (!match || p.symbol === part?.type) &&
      (!category || category === p.category) &&
      [p.name, p.model, p.maker, p.category, p.supplier, ...p.specs.flatMap((s) => [s.key, s.value])]
        .join(' ')
        .toLowerCase()
        .includes(q),
  );
  const current = list.find((p) => p.id === picked) ?? list[0];
  const symbol = current && findPart(current.symbol);
  const reset = (showDemo: boolean) => {
    setDemo(showDemo);
    filter('');
    search('');
    pick('');
    warn('');
  };
  const close = () => {
    if (busy) return;
    if (form) {
      setForm(undefined);
      warn('');
    } else if (pending) setPending(undefined);
    else setDialog(null);
  };
  async function commit(products: Product[], id = '') {
    if (!stock) return;
    wait(true);
    try {
      const next = await writeStock(stock, products);
      setStock(next);
      reset(false);
      matching(false);
      pick(id);
      setForm(undefined);
      setPending(undefined);
    } catch (e) {
      warn(
        e instanceof Error && e.message.includes('вкладке')
          ? e.message
          : 'Сохранение не удалось. Проверьте свободное место и размер каталога (до 5000 изделий).',
      );
    } finally {
      wait(false);
    }
  }
  async function startImport(file: File) {
    wait(true);
    warn('');
    try {
      const incoming = await importStock(file, mine);
      validateProducts(incoming);
      setPending(incoming);
    } catch (e) {
      warn(
        e instanceof Error && e.name === 'Error' && /[а-я]/i.test(e.message)
          ? e.message
          : 'Не удалось прочитать каталог. Проверьте формат файла и уникальность ID.',
      );
    } finally {
      wait(false);
    }
  }
  const apply = () => {
    if (!part) return;
    const valid = kitSchema.safeParse(kit);
    if (!valid.success) {
      warn('Укажите целое количество от 1 до 9999. В комплекте допустимо до 100 разных изделий.');
      return;
    }
    if (JSON.stringify(part.kit ?? []) === JSON.stringify(kit) && note === (part.accounted ?? '')) {
      setDialog(null);
      return;
    }
    change((d) => {
      const p = d.parts.find((x) => x.id === part.id);
      if (!p) return;
      if (valid.data.length) p.kit = valid.data;
      else delete p.kit;
      if (note.trim() && !kit.some((x) => x.role === 'Основное')) p.accounted = note.trim();
      else delete p.accounted;
    });
    setDialog(null);
  };
  const assign = (product: Product, role: Item['role']) => {
    const updated = snapshot(product, role);
    const old = kit.find((x) => x.id === product.id);
    const rest = kit.filter((x) => x.id !== product.id && (role !== 'Основное' || x.role !== 'Основное'));
    const entry = { ...updated, qty: old?.qty ?? (role === 'Основное' ? main?.qty : undefined) ?? 1 };
    setKit(role === 'Основное' ? [entry, ...rest] : [...rest, entry]);
    matching(false);
    pick(product.id);
    warn('');
  };
  const main = kit.find((x) => x.role === 'Основное');
  const changed = current && kit.find((x) => x.id === current.id);
  const hasMatch = current && part && current.symbol === part.type;
  const name = part?.name || (part && partTitle(part, 'ru'));
  const title = form
    ? mine.some((p) => p.id === form.id)
      ? 'Карточка изделия'
      : 'Новое изделие'
    : pending
      ? 'Импорт каталога'
      : part
        ? `Комплектация · ${name}`
        : 'Каталог комплектующих';
  return (
    <Dialog wide title={title} onClose={close}>
      {error && (
        <p role="alert" className="stock-error">
          {error}
        </p>
      )}
      {form ? (
        <ProductForm
          initial={form}
          existing={mine}
          busy={busy}
          close={close}
          save={(p) => void commit([p, ...mine.filter((x) => x.id !== p.id)], p.id)}
        />
      ) : pending ? (
        <div className="stock-import">
          <p>
            В файле изделий — {pending.length}. Новых — {pending.filter((x) => !mine.some((y) => x.id === y.id)).length}
            . Остальные обновятся по ID. Изделия вне файла и сохранённые схемы останутся прежними.
          </p>
          <div className="dialog-end">
            <button type="button" className="plain" onClick={close}>
              Отмена
            </button>
            <button
              type="button"
              className="main"
              disabled={busy}
              onClick={() => {
                const ids = new Set(pending.map((x) => x.id));
                void commit([...pending, ...mine.filter((x) => !ids.has(x.id))], pending[0]?.id);
              }}
            >
              Применить импорт
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="stock-head">
            <div className="switch">
              <button type="button" aria-pressed={!demo} onClick={() => reset(false)}>
                Мои изделия · {mine.length}
              </button>
              <button type="button" aria-pressed={demo} onClick={() => reset(true)}>
                Демо · {samples.length}
              </button>
            </div>
            {!part && (
              <>
                <label className="plain stock-upload">
                  Импорт
                  <input
                    type="file"
                    accept=".json,.xlsx"
                    disabled={busy || !stock}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void startImport(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="plain"
                  title="Выгрузить мои изделия с фотографиями"
                  disabled={!mine.length}
                  onClick={() => exportStock(mine, false)}
                >
                  Копия JSON
                </button>
                <button
                  type="button"
                  className="plain"
                  title="Выгрузить мои изделия без фотографий"
                  disabled={!stock}
                  onClick={() => exportStock(mine, true)}
                >
                  {mine.length ? 'Excel' : 'Шаблон Excel'}
                </button>
              </>
            )}
            <button type="button" className="main" disabled={!stock || busy} onClick={() => setForm(blank(part?.type))}>
              <Icon name="add" size={16} />
              Новое изделие
            </button>
          </div>
          <div className="stock-filters">
            <input
              type="search"
              data-first=""
              aria-label="Поиск по каталогу"
              placeholder="Название, модель или производитель"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select aria-label="Категория каталога" value={category} onChange={(e) => filter(e.target.value)}>
              <option value="">Все категории</option>
              {choices.map((c) => (
                <option value={c} key={c}>
                  {c}
                </option>
              ))}
            </select>
            {part && (
              <label>
                <input type="checkbox" checked={match} onChange={(e) => matching(e.target.checked)} /> С тем же символом
              </label>
            )}
          </div>
          <div className="stock-split">
            <div className="stock-list" key={String(demo) + category + query + match}>
              {!list.length && (
                <p>
                  {!stock && !failure
                    ? 'Открываем каталог…'
                    : !demo && !mine.length
                      ? 'Добавьте первое изделие или загрузите каталог.'
                      : 'Нет совпадений. Попробуйте снять фильтры.'}
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      reset(demo);
                      matching(false);
                    }}
                  >
                    Сбросить фильтры
                  </button>
                </p>
              )}
              {list.map((p) => (
                <button
                  type="button"
                  className="stock-row"
                  key={p.id}
                  aria-pressed={p.id === current?.id}
                  onClick={() => pick(p.id)}
                >
                  <Picture product={p} />
                  <span>
                    <b>{p.name}</b>
                    <small>{[p.model, p.maker || p.category].filter(Boolean).join(' · ')}</small>
                  </span>
                  <span>{money(p.cents)}</span>
                </button>
              ))}
            </div>
            {current && (
              <div className="stock-detail" key={current.id}>
                <div className="stock-scroll">
                  <div className="stock-hero">
                    <Picture product={current} />
                    <span>{demo ? 'Демо' : current.category}</span>
                  </div>
                  <div className="stock-caption">
                    <h3>{current.name}</h3>
                    <small>{[current.maker, current.model, current.supplier].filter(Boolean).join(' · ')}</small>
                    <strong>{money(current.cents)}</strong>
                  </div>
                  <div className="stock-info">
                    {current.specs.map((r) => (
                      <p key={r.key + r.value}>
                        <span>{r.key}</span>
                        <b>{r.value || '—'}</b>
                      </p>
                    ))}
                    <p>
                      <span>Символ</span>
                      <b>{symbol?.names.ru ?? 'Без символа'}</b>
                    </p>
                  </div>
                </div>
                <div className="stock-actions">
                  {part && editing && (
                    <>
                      {hasMatch && (
                        <button type="button" className="main" onClick={() => assign(current, 'Основное')}>
                          {main?.id === current.id
                            ? 'Обновить основное'
                            : main
                              ? 'Заменить основное'
                              : 'Назначить основным'}
                        </button>
                      )}
                      {changed?.role !== 'Основное' && (
                        <>
                          <button type="button" className="plain" onClick={() => assign(current, 'Комплектующее')}>
                            {changed ? 'Обновить комплектующее' : '+ Комплектующее'}
                          </button>
                          {hasMatch && (
                            <button type="button" className="plain" onClick={() => assign(current, 'Аналог')}>
                              Как аналог
                            </button>
                          )}
                        </>
                      )}
                    </>
                  )}
                  {!part && editor && editing && symbol && (
                    <button
                      className="main"
                      type="button"
                      onClick={() =>
                        useEditor.setState({
                          dialog: null,
                          placing: current.symbol,
                          placingItem: snapshot(current),
                          placingFor: null,
                          placingName: null,
                          selection: [],
                          tool: 'select',
                        })
                      }
                    >
                      Разместить на листе
                    </button>
                  )}
                  {demo ? (
                    <button
                      type="button"
                      className="plain"
                      disabled={!stock}
                      onClick={() => setForm({ ...blank('', current), maker: '', cents: null })}
                    >
                      Создать по образцу
                    </button>
                  ) : (
                    <>
                      <button type="button" className="plain" disabled={busy} onClick={() => setForm(current)}>
                        Изменить
                      </button>
                      <button
                        type="button"
                        className="plain"
                        disabled={busy}
                        onClick={() => setForm(blank('', current))}
                      >
                        Копия
                      </button>
                      <button
                        type="button"
                        className="plain"
                        disabled={busy}
                        aria-label="Удалить изделие"
                        onClick={() => {
                          if (window.confirm(`Удалить «${current.name}» из каталога? В схемах изделие сохранится.`))
                            void commit(mine.filter((p) => p.id !== current.id));
                        }}
                      >
                        <Icon name="delete" size={18} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
          {part ? (
            <div className="stock-kit">
              <div className="row between">
                <b>Состав · {kit.length}</b>
                <small>Аналоги и позиции «В комплекте» не входят в закупку.</small>
              </div>
              {kit.map((item) => (
                <div className="stock-line" key={item.id}>
                  <details>
                    <summary>
                      {item.name} {item.model}
                      {item.demo ? ' · Демо' : ''}
                    </summary>
                    <small>{[item.category, item.maker, money(item.cents)].filter(Boolean).join(' · ')}</small>
                    {item.specs.map((r) => (
                      <small key={r.key + r.value}>
                        {r.key} — {r.value || '—'}
                      </small>
                    ))}
                  </details>
                  {item.role === 'Основное' ? (
                    <small>Основное</small>
                  ) : (
                    <select
                      aria-label={`Роль ${item.model}`}
                      disabled={!editing}
                      value={item.role}
                      onChange={(e) =>
                        setKit(kit.map((x) => (x.id === item.id ? { ...x, role: e.target.value as Item['role'] } : x)))
                      }
                    >
                      <option>Комплектующее</option>
                      <option>В комплекте</option>
                      <option>Аналог</option>
                    </select>
                  )}
                  <input
                    type="number"
                    min="1"
                    max="9999"
                    aria-label={`Количество ${item.model}`}
                    disabled={!editing}
                    value={item.qty || ''}
                    onChange={(e) =>
                      setKit(kit.map((x) => (x.id === item.id ? { ...x, qty: Number(e.target.value) } : x)))
                    }
                  />
                  <span>{!included(item) ? '—' : money(item.cents === null ? null : item.cents * item.qty)}</span>
                  <button
                    type="button"
                    disabled={!editing}
                    aria-label={`Убрать ${item.model}`}
                    onClick={() => setKit(kit.filter((x) => x.id !== item.id))}
                  >
                    <Icon name="close" size={16} />
                  </button>
                </div>
              ))}
              {!main && (
                <input
                  className="stock-note"
                  aria-label="Учтено отдельно"
                  disabled={!editing}
                  placeholder="Если изделие уже учтено, укажите где (например, общий бак Б1)"
                  maxLength={120}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              )}
              <div className="dialog-end">
                <small>
                  {main
                    ? 'Проверьте параметры схемы. Характеристики каталога не меняют симуляцию.'
                    : 'Основное изделие выбирается по символу блока.'}
                </small>
                <button type="button" className="plain" onClick={close}>
                  Отмена
                </button>
                <button type="button" disabled={!editing || busy} className="main" onClick={apply}>
                  Сохранить состав
                </button>
              </div>
            </div>
          ) : (
            <small>
              {demo ? 'Демонстрационные изделия и цены вымышлены. ' : ''}Импорт и выгрузка относятся к «Моим изделиям».
              JSON сохраняет фото, Excel — только таблицу.
            </small>
          )}
        </>
      )}
    </Dialog>
  );
}
