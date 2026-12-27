import { produce } from 'immer';
import { addPart } from '../circuit/edit.ts';
import { emptyCircuit, sheetOf } from '../circuit/sheet.ts';
import type { Circuit, LineEnd } from '../circuit/types.ts';
import { eskdStamp } from './frame.ts';
import { samples, snapshot } from './products.ts';

// Independent teaching examples. Never share a saved document id with the source template.
function example(name: string, mode: 'press' | 'power' | 'motor'): Circuit {
  return produce(emptyCircuit('hydraulic', name, 'ru'), (s) => {
    s.sheet = sheetOf('A3', true);
    s.stamp = eskdStamp({ code: `ДЕМО.00${mode === 'press' ? 1 : mode === 'power' ? 2 : 3}` }) as typeof s.stamp;
    const insert = (type: string, x: number, y: number, turn: 0 | 90 = 0) => addPart(s, `oil.${type}`, { x, y }, turn);
    const port = (part: string, id: string): LineEnd => ({ part, port: id });
    const link = (a: LineEnd, b: LineEnd, ...bends: [number, number][]) => {
      s.lines.push({
        id: `line${s.lines.length}`,
        medium: 'oil',
        a,
        b,
        auto: true,
        pilot: false,
        points: bends.map(([x, y]) => ({ x, y })),
      });
    };
    const branch = (id: string, x: number, y: number) => {
      s.nodes.push({ id, x, y, medium: 'oil' });
      return { node: id };
    };
    const bench = mode === 'power';
    const y = bench ? 85 : 107.5;
    const pump = insert('fixed-displacement-pump', 92.5, y + 30);
    const tank = insert('reservoir', 92.5, y + 55);
    const relief = insert('pressure-relief-valve', 55, y + 30);
    const gauge = insert('pressure-gauge', 92.5, y - 25);
    const back = insert('reservoir', 55, y + 55);
    const junction = branch('supply', 92.5, y);
    const flow = branch('branch', 125, y);
    link(port(pump, 'T'), port(tank, '1'));
    link(port(pump, 'P'), junction);
    link(port(gauge, '1'), junction);
    link(junction, port(relief, 'P'), [55, y]);
    link(port(relief, 'T'), port(back, '1'));
    link(junction, flow);
    const accumulator = insert(bench ? 'gas-loaded-accumulator' : 'accumulator', 125, y - 25);
    link(port(accumulator, '1'), flow);
    const filter = insert('filter', 215, y + 30);
    const drain = insert('reservoir', 215, y + 55);
    link(port(filter, '2'), port(drain, '1'));
    if (bench) {
      const throttle = insert('throttle-valve', 165, y, 90);
      link(flow, port(throttle, '2'));
      link(port(throttle, '1'), port(filter, '1'), [215, y]);
    } else {
      const valve = insert('4-3-way-hand-lever-valve-tandem-centre', 185, 80);
      link(flow, port(valve, '1'), [182.5, y]);
      link(port(valve, '3'), port(filter, '1'), [187.5, y], [215, y]);
      const cylinder = mode === 'press';
      const drive = insert(
        cylinder ? 'double-acting-cylinder' : 'hydraulic-motor-reversible',
        185,
        30,
        cylinder ? 0 : 90,
      );
      if (cylinder) {
        link(port(valve, '4'), port(drive, 'cap'), [182.5, 55], [177.5, 55]);
        link(port(valve, '2'), port(drive, 'rod'), [187.5, 55], [195, 55]);
      } else {
        const throttle = insert('throttle-valve', 157.5, 50);
        link(port(valve, '4'), port(throttle, '2'), [182.5, 65], [157.5, 65]);
        link(port(throttle, '1'), port(drive, '2'), [157.5, 30]);
        link(port(valve, '2'), port(drive, '1'), [187.5, 65], [215, 65], [215, 30]);
      }
    }
    // Centre the teaching example in the free drawing area of A3.
    for (const point of [...s.parts, ...s.nodes, ...s.lines.flatMap((l) => l.points)]) {
      point.x += 75;
      point.y += 25;
    }
    if (mode === 'press') {
      for (const p of s.parts) {
        if (p.id === back || p.id === drain) {
          p.accounted = 'Общий бак насосной станции';
          continue;
        }
        const product = samples.find((x) => x.symbol === p.type);
        if (!product) continue;
        p.kit = [snapshot(product)];
        if (p.type.includes('hand-lever')) {
          for (const extra of samples.filter((x) => ['М6×40', 'ПЛ-06'].includes(x.model))) {
            p.kit.push({ ...snapshot(extra, 'Комплектующее'), qty: extra.model === 'М6×40' ? 4 : 1 });
          }
        }
      }
    }
  });
}

export const templates = [
  example('Привод пресса', 'press'),
  example('Насосная станция', 'power'),
  example('Реверсивный гидромотор', 'motor'),
];
