import { useEffect, useMemo, useState } from 'react';
import { titleOf } from '../../circuit/defaults.ts';
import { drawCircuit } from '../../circuit/draw.ts';
import { blackAndWhite } from '../../circuit/shapes.ts';
import { sheetOfId, sheetsOf } from '../../circuit/sheet.ts';
import { documentPages } from '../../hydro/documents.ts';
import { fitsFrame, isEskd, properties } from '../../hydro/frame.ts';
import { specification } from '../../hydro/products.ts';
import type { MessageKey } from '../../i18n/index.ts';
import { Dialog } from '../common/Dialog.tsx';
import { Items } from '../common/Items.tsx';
import { say, setDialog, useEditor } from '../state/editor.ts';
import { makePdf, savePdf } from '../state/files.ts';
import { type Prefs, setPrefs, usePrefs } from '../state/prefs.ts';
import { shownTracks, useRun } from '../state/run.ts';
import { useT } from '../state/text.ts';

const close = (): void => setDialog(null);

/** A page shown inside another page is not allowed to print */
const CAN_PRINT = window.self === window.top;

const PDF_PARTS: readonly (readonly [keyof Prefs['pdf'], MessageKey, MessageKey])[] = [
  ['frame', 'pdfFrame', 'pdfFrameText'],
  ['spec', 'pdfList', 'pdfListText'],
  ['partsList', 'pdfList', 'pdfListText'],
  ['settings', 'pdfSettings', 'pdfSettingsText'],
  ['diagram', 'pdfDiagram', 'pdfDiagramText'],
  ['embed', 'pdfEmbed', 'pdfEmbedText'],
  ['colour', 'pdfColour', 'pdfColourText'],
];

export const PdfWindow = () => {
  const t = useT();
  const prefs = usePrefs();
  const circuit = useEditor((s) => s.circuit);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const page = useEditor((s) => s.page);
  const hasDiagram = useRun((s) => !!s.recording && shownTracks(s.recording, s.hiddenTracks).length > 0);
  const sheets = sheetsOf(circuit);
  const initialSpec = useEditor((s) => s.dialog === 'specPreview');
  const [position, setPosition] = useState(() => (initialSpec ? sheets.length : sheetOfId(circuit, page).number - 1));
  const [zoom, setZoom] = useState(false);
  const [temporary, setTemporary] = useState(initialSpec && !prefs.pdf.spec);
  const forms = useMemo(
    () => documentPages(circuit, prefs.pdf.spec || temporary, prefs.pdf.partsList),
    [circuit, prefs.pdf.spec, prefs.pdf.partsList, temporary],
  );
  const labels = [
    ...sheets.map((s) => `Схема · ${s.name || `лист ${s.number}`}`),
    ...forms.map((f) => `${f.kind === 'spec' ? 'Спецификация' : 'Перечень элементов'} · лист ${f.number}`),
  ];
  const index = Math.min(position, labels.length - 1);
  const form = forms[index - sheets.length];
  const sheet = sheets[index];
  const pageId = sheet?.id ?? 'first';
  const bill = useMemo(() => specification(circuit.parts), [circuit]);
  const eskd = isEskd(circuit.stamp);
  const valid = sheets.every(
    (s) => fitsFrame(s) && /^A[0-4]$/.test(s.format) && (s.format !== 'A4' || s.heightMm > s.widthMm),
  );

  const items = useMemo(
    () =>
      form?.items ??
      drawCircuit(
        circuit,
        {
          lang: prefs.lang,
          unit: prefs.pressureUnit,
          names: prefs.partNames,
          portLabels: prefs.portNumbers,
          paths: prefs.pathNumbers,
          tables: prefs.contactTables,
          frame: prefs.pdf.frame && circuit.stamp.visible,
          today: new Date(),
        },
        sheetOfId(circuit, pageId),
      ),
    [circuit, pageId, form, prefs],
  );
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const { x, widthMm, heightMm } = sheet ?? { x: 0, widthMm: 210, heightMm: 297 };

  /** Prints the PDF itself, so that paper and screen are the same */
  const print = async (): Promise<void> => {
    setBusy(true);
    try {
      const bytes = await makePdf();
      setUrl(URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })));
    } catch {
      say('errSave');
    }
    setBusy(false);
  };

  return (
    <Dialog title={t('pdfTitle')} onClose={close} wide>
      <div className="pdf">
        <div className="print-preview">
          <div className="print-controls">
            <button
              className="plain"
              type="button"
              disabled={index === 0}
              aria-label="Предыдущий лист"
              onClick={() => setPosition(index - 1)}
            >
              ←
            </button>
            <select aria-label="Лист документа" value={index} onChange={(e) => setPosition(Number(e.target.value))}>
              {labels.map((s, i) => (
                <option key={sheets[i]?.id ?? s} value={i}>
                  {i + 1}. {s}
                </option>
              ))}
            </select>
            <button
              className="plain"
              type="button"
              disabled={index === labels.length - 1}
              aria-label="Следующий лист"
              onClick={() => setPosition(index + 1)}
            >
              →
            </button>
            <button className="plain" type="button" onClick={() => setZoom(!zoom)}>
              {zoom ? 'Вписать' : 'Увеличить'}
            </button>
          </div>
          <div className={zoom ? 'pdf-page expanded' : 'pdf-page'} key={index}>
            <svg
              style={{ aspectRatio: widthMm / heightMm }}
              viewBox={`${x} 0 ${widthMm} ${heightMm}`}
              strokeLinejoin="round"
              strokeLinecap="round"
              role="img"
              aria-label={titleOf(circuit, prefs.lang)}
            >
              <rect x={x} width={widthMm} height={heightMm} fill="#fff" />
              <Items items={prefs.pdf.colour ? items : items.map(blackAndWhite)} />
            </svg>
          </div>
          <div className="print-caption">
            <span>
              {sheet?.format ?? 'A4'} · {widthMm} × {heightMm} мм
            </span>
            <button type="button" className="link" onClick={() => setDialog('stamp')}>
              Основная надпись
            </button>
          </div>
        </div>
        <div className="pdf-side">
          <h3>{t('pdfWhat')}</h3>
          {PDF_PARTS.map(([id, name, text]) => (
            <label key={id} className="check big">
              <input
                type="checkbox"
                checked={prefs.pdf[id] && (id !== 'diagram' || hasDiagram) && (id !== 'frame' || circuit.stamp.visible)}
                disabled={(id === 'diagram' && !hasDiagram) || (id === 'frame' && !circuit.stamp.visible)}
                onChange={(e) => {
                  if (id === 'spec') {
                    setTemporary(false);
                    setPosition(e.target.checked ? sheets.length : 0);
                  }
                  setPrefs({ pdf: { ...prefs.pdf, [id]: e.target.checked } });
                }}
              />
              <span>
                {id === 'spec' ? 'Спецификация · А4' : t(name)}
                <small>
                  {id === 'spec'
                    ? 'Сразу после схемы, без цен'
                    : t(id === 'diagram' && !hasDiagram ? 'pdfNoDiagram' : text)}
                </small>
              </span>
            </label>
          ))}
          {temporary && <p className="bom-warn">Включите «Спецификация», чтобы добавить этот лист в PDF.</p>}
          {eskd && (!valid || !properties(circuit.stamp).code) && (
            <p className="bom-warn">
              {!valid
                ? 'Проверьте формат. Для ЕСКД выберите книжный A4 или A3–A0.'
                : 'Заполните обозначение изделия в основной надписи.'}
            </p>
          )}
          {prefs.pdf.spec && !!(bill.unassigned.length || bill.demo) && (
            <p className="bom-warn">
              {bill.demo ? 'В составе есть демонстрационные изделия. ' : ''}
              {bill.unassigned.length > 0 && `Требуют подбора — ${bill.unassigned.length}.`}
            </p>
          )}
          {prefs.pdf.embed && <p className="bom-warn">Вложение содержит исходный проект, включая цены.</p>}
          <p className="faint">{t('pdfRemember')}</p>
          <div className="dialog-end">
            {CAN_PRINT && (
              <button type="button" className="plain" disabled={busy} onClick={() => void print()}>
                {t('printNow')}
              </button>
            )}
            <button
              type="button"
              className="main"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void savePdf().then((ok) => {
                  setBusy(false);
                  if (ok) close();
                });
              }}
            >
              {t('pdfTitle')}
            </button>
          </div>
        </div>
      </div>
      {url && (
        <iframe
          className="printer"
          title={t('printNow')}
          src={url}
          onLoad={(e) => {
            try {
              e.currentTarget.contentWindow?.print();
            } catch {
              window.open(url);
            }
          }}
        />
      )}
    </Dialog>
  );
};
