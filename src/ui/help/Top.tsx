import { Brand } from '../../hydro/Brand.tsx';

import { goTo, useEditor } from '../state/editor.ts';
import { useT } from '../state/text.ts';

export const Top = ({ title }: { readonly title: string }) => {
  const t = useT();
  const back = useEditor((s) => s.back);
  return (
    <header className="top">
      <button type="button" className="logo" onClick={() => goTo('start')}>
        <Brand />
      </button>
      <span className="section">{title}</span>
      <span className="space" />

      <button type="button" className="return" onClick={() => goTo(back)}>
        {t(back === 'editor' ? 'guideBack' : 'backToStart')}
      </button>
    </header>
  );
};
