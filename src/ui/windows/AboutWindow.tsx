import { version } from '../../../package.json';
import { Dialog } from '../common/Dialog.tsx';
import { setDialog } from '../state/editor.ts';
import { useT } from '../state/text.ts';

const close = (): void => setDialog(null);

export const AboutWindow = () => {
  const t = useT();
  return (
    <Dialog title="Cuberpress Hydro" onClose={close}>
      <p>
        Редактор гидравлических схем на основе{' '}
        <a href="https://github.com/merilaine/pistonpad" target="_blank" rel="noreferrer">
          PistonPad 0.9.6
        </a>{' '}
        (© 2026 Jaroslav K., MIT).
      </p>
      <p>Шаблоны и симуляция предназначены для изучения схем. Перед применением проверьте расчёты и документацию.</p>
      <p className="faint">{t('version', version)}</p>
      <div className="dialog-end">
        <button type="button" className="main" onClick={close}>
          {t('done')}
        </button>
      </div>
    </Dialog>
  );
};
