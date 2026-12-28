import { memo } from 'react';
import type { PartDef } from '../../catalog/types.ts';

/** The symbol in the middle of a 96 × 60 field, as on the sheet of all parts */
export const PartSymbol = memo(({ part }: { readonly part: PartDef }) => {
  const { shape, box } = part.thumb;
  const [w, h] = [box.x1 - box.x0, box.y1 - box.y0];
  // small symbols are not blown up: a part must look the same size as its neighbours
  const k = Math.min(92 / w, 56 / h, 1.35);
  const [vw, vh] = [96 / k, 60 / k];
  return (
    <svg
      viewBox={`${(box.x0 + box.x1 - vw) / 2} ${(box.y0 + box.y1 - vh) / 2} ${vw} ${vh}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4 / k}
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={shape.d} />
      {shape.dashed && <path d={shape.dashed} strokeDasharray={`${4 / k} ${3 / k}`} />}
      {shape.solid && <path d={shape.solid} fill="currentColor" />}
    </svg>
  );
});
PartSymbol.displayName = 'PartSymbol';
