import { type CSSProperties, useSyncExternalStore } from 'react';
import { Inspector } from '../../hydro/Inspector.tsx';
import { StorageWarning } from '../common/Notice.tsx';
import { SizeEdge } from '../common/SizeEdge.tsx';
import { Sheet } from '../sheet/Sheet.tsx';
import { ButtonsPanel } from '../simulation/ButtonsPanel.tsx';
import { DiagramPanel } from '../simulation/DiagramPanel.tsx';
import { RunningSheet } from '../simulation/RunningSheet.tsx';
import { RunPanel } from '../simulation/RunPanel.tsx';
import { useEditor } from '../state/editor.ts';
import { LIBRARY_LEAST, LIBRARY_MOST, LIBRARY_WIDTH, setPrefs, usePrefs } from '../state/prefs.ts';
import { useRun } from '../state/run.ts';
import { useT } from '../state/text.ts';
import { StudyBar } from '../study/StudyBar.tsx';
import { ValveWindow } from '../windows/ValveWindow.tsx';
import { BottomBar } from './BottomBar.tsx';
import { Header } from './Header.tsx';
import { Library } from './Library.tsx';
import { Toolbar } from './Toolbar.tsx';

const spacious = window.matchMedia('(min-width: 1280px)');
function subscribe(listener: () => void) {
  spacious.addEventListener('change', listener);
  return () => spacious.removeEventListener('change', listener);
}
export const Editor = () => {
  const wide = useSyncExternalStore(subscribe, () => spacious.matches);
  const editing = useEditor((s) => s.editing);
  const library = usePrefs((s) => s.library);
  const diagram = usePrefs((s) => s.diagram);
  const side = usePrefs((s) => s.librarySide);
  const buttons = usePrefs((s) => s.buttonsPanel);
  const width = usePrefs((s) => s.libraryWidth);
  const t = useT();
  const running = useRun((s) => s.simulation !== null);
  return (
    <div className="editor">
      <Header />
      <Toolbar />
      <StudyBar />
      <div
        className={side === 'left' ? 'work turned' : 'work'}
        style={width ? ({ '--library': `${width}px` } as CSSProperties) : undefined}
      >
        {wide && !running && editing && library && <Inspector />}
        <main>
          <StorageWarning />
          {running ? <RunningSheet /> : <Sheet />}
          {diagram && <DiagramPanel />}
          {running && buttons && <ButtonsPanel />}
          <BottomBar />
        </main>
        {(running || (editing && library)) && (
          <SizeEdge
            label={t('dragLibrary')}
            axis="x"
            value={width ?? LIBRARY_WIDTH}
            min={LIBRARY_LEAST}
            max={Math.min(LIBRARY_MOST, Math.round(window.innerWidth / 2))}
            step={side === 'left' ? 20 : -20}
            valueAt={({ clientX }, edge) => {
              const box = edge.nextElementSibling?.getBoundingClientRect();
              return box ? (side === 'left' ? clientX - box.left : box.right - clientX) : LIBRARY_WIDTH;
            }}
            onChange={(libraryWidth) => setPrefs({ libraryWidth })}
            onReset={() => setPrefs({ libraryWidth: undefined })}
          />
        )}
        {running ? <RunPanel /> : editing && library && <Library inlinePanel={!wide} />}
      </div>
      <ValveWindow />
    </div>
  );
};
