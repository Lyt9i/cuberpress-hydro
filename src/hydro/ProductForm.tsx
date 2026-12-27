import { useState } from 'react';
import { findPart } from '../catalog/index.ts';
import { Icon } from '../ui/common/Icon.tsx';
import { PartSymbol } from '../ui/common/PartSymbol.tsx';
import { categories, type Product, parsePrice, productSchema } from './products.ts';
import { photoOf, symbols } from './stock.ts';

export const Picture = ({ product }: { product: Product }) => {
  const symbol = findPart(product.symbol);
  return (
    <span className="stock-picture">
      {product.photo ? (
        <img loading="lazy" alt={product.name} src={product.photo} />
      ) : symbol ? (
        <PartSymbol part={symbol} />
      ) : (
        <Icon name="image" size={40} />
      )}
    </span>
  );
};

export function blank(symbol = '', source?: Product): Product {
  return {
    ...(source ?? {
      name: '',
      model: '',
      maker: '',
      supplier: '',
      category: '',
      symbol,
      cents: null,
      photo: '',
      specs: [],
    }),
    id: crypto.randomUUID(),
    demo: false,
  };
}

export function ProductForm({
  initial,
  close,
  save,
  busy,
  existing,
}: {
  initial: Product;
  close: () => void;
  save: (p: Product) => void;
  busy: boolean;
  existing: Product[];
}) {
  const [p, set] = useState(initial);
  const [price, setPrice] = useState(p.cents === null ? '' : String(p.cents / 100));
  const [error, setError] = useState('');
  const [reading, read] = useState(false);
  const symbol = findPart(p.symbol);
  const presets = Object.hasOwn(categories, p.category) ? (categories[p.category] ?? []) : [];
  const keys = Array.from(
    new Set([
      ...presets,
      ...existing.filter((x) => x.category === p.category).flatMap((x) => x.specs.map((r) => r.key)),
    ]),
  ).filter((k) => !p.specs.some((s) => s.key === k));
  const alter = (fields: Partial<Product>) => set((old) => ({ ...old, ...fields }));
  const add = (key: string) => alter({ specs: [...p.specs, { key, value: '' }] });
  async function upload(file: File) {
    read(true);
    setError('');
    try {
      alter({ photo: await photoOf(file) });
    } catch {
      setError('Не удалось открыть фото. Выберите JPEG, PNG или WebP до 15 МБ.');
    } finally {
      read(false);
    }
  }
  return (
    <form
      className="stock-form"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          const result = productSchema.safeParse({
            ...p,
            cents: parsePrice(price),
            specs: p.specs.filter((s) => s.key || s.value),
          });
          if (new Set(p.specs.map((r) => r.key.trim())).size !== p.specs.length)
            return setError('Используйте разные названия характеристик.');
          if (!result.success) return setError('Заполните наименование, категорию и названия характеристик.');
          setError('');
          save(result.data);
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Проверьте цену.');
        }
      }}
    >
      <div className="stock-form-body">
        <div className="stock-photo">
          <Picture product={p} />
          <label className="plain">
            {reading ? 'Обработка…' : 'Загрузить фото'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={reading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
                e.target.value = '';
              }}
            />
          </label>
          {p.photo && (
            <button type="button" className="link" onClick={() => alter({ photo: '' })}>
              Удалить фото
            </button>
          )}
          <small>JPEG, PNG или WebP до 15 МБ. В каталоге останется копия до 800 пикселей.</small>
          {p.photo && symbol && <PartSymbol part={symbol} />}
        </div>
        <div className="stock-fields">
          <label className="span">
            Наименование
            <input
              data-first=""
              required
              maxLength={180}
              placeholder="Как в документах поставщика"
              value={p.name}
              onChange={(e) => alter({ name: e.target.value })}
            />
          </label>
          <label>
            Категория
            <input
              required
              list="stock-cats"
              maxLength={80}
              value={p.category}
              placeholder="Выберите или введите"
              onChange={(e) => alter({ category: e.target.value })}
            />
          </label>
          <datalist id="stock-cats">
            {Array.from(new Set([...Object.keys(categories), ...existing.map((x) => x.category)])).map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <label>
            Модель / артикул
            <input maxLength={100} value={p.model} onChange={(e) => alter({ model: e.target.value })} />
          </label>
          <label>
            Производитель
            <input maxLength={100} value={p.maker} onChange={(e) => alter({ maker: e.target.value })} />
          </label>
          <label>
            Поставщик
            <input maxLength={150} value={p.supplier} onChange={(e) => alter({ supplier: e.target.value })} />
          </label>
          <label>
            Цена за штуку, ₽
            <input
              inputMode="decimal"
              value={price}
              placeholder="Не указана"
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          <label>
            Символ на схеме
            <select value={p.symbol} onChange={(e) => alter({ symbol: e.target.value })}>
              <option value="">Без символа</option>
              {symbols.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.names.ru}
                </option>
              ))}
            </select>
          </label>
          <div className="span">
            <h3>Характеристики</h3>
            <div className="stock-tags">
              {keys.slice(0, 12).map((k) => (
                <button type="button" key={k} disabled={p.specs.length >= 32} onClick={() => add(k)}>
                  + {k}
                </button>
              ))}
            </div>
            {p.specs.map((r, i) => (
              <div
                className="row stock-spec"
                // biome-ignore lint/suspicious/noArrayIndexKey: controlled fields in an ordered list
                key={i}
              >
                <input
                  aria-label="Характеристика"
                  maxLength={80}
                  value={r.key}
                  placeholder="Параметр, ед."
                  onChange={(e) =>
                    alter({ specs: p.specs.map((s, j) => (i === j ? { ...s, key: e.target.value } : s)) })
                  }
                />
                <input
                  aria-label="Значение"
                  maxLength={160}
                  value={r.value}
                  placeholder="Значение"
                  onChange={(e) =>
                    alter({ specs: p.specs.map((s, j) => (i === j ? { ...s, value: e.target.value } : s)) })
                  }
                />
                <button
                  type="button"
                  aria-label="Удалить характеристику"
                  onClick={() => alter({ specs: p.specs.filter((_, j) => i !== j) })}
                >
                  <Icon name="close" />
                </button>
              </div>
            ))}
            <button type="button" className="link" disabled={p.specs.length >= 32} onClick={() => add('')}>
              + Своя характеристика
            </button>
          </div>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="dialog-end">
        <button className="plain" type="button" onClick={close}>
          Отмена
        </button>
        <button className="main" type="submit" disabled={busy || reading}>
          Сохранить изделие
        </button>
      </div>
    </form>
  );
}
