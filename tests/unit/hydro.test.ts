import { expect, test } from 'vitest';
import { linePoints } from '../../src/circuit/edit.ts';
import { nextName } from '../../src/circuit/names.ts';
import { portsOf } from '../../src/circuit/parts.ts';
import { readText, writeCircuit } from '../../src/files/pstn.ts';
import { templates } from '../../src/hydro/templates.ts';
import { findProblems } from '../../src/simulation/problems.ts';
import { Simulation } from '../../src/simulation/simulation.ts';

for (const c of templates) {
  test(`${c.name} — связи, сохранение, симуляция`, () => {
    expect(findProblems(c, (p) => p.name)).toEqual([]);
    const ends = c.lines.flatMap((l) => [l.a, l.b]);
    for (const p of c.parts)
      for (const port of portsOf(p)) {
        expect(ends.filter((e) => 'part' in e && e.part === p.id && e.port === port.id)).toHaveLength(1);
      }
    for (const line of c.lines) {
      const points = linePoints(c, line);
      expect(points.length).toBeGreaterThan(1);
      points.slice(1).forEach((p, i) => {
        expect(p.x === points[i]?.x || p.y === points[i]?.y).toBe(true);
      });
    }
    const circuit = { ...c, parts: c.parts.map((p) => ({ ...p, manufacturer: 'Завод', article: 'А-01' })) };
    const result = readText(writeCircuit(circuit));
    expect(result.ok && result.circuits[0]?.parts[0]?.article).toBe('А-01');
    expect(result.ok && result.circuits[0]?.lines).toEqual(c.lines);
    const simulation = new Simulation(c);
    simulation.advance(0.1);
    expect(simulation.timeS).toBeGreaterThan(0);
    for (const state of simulation.frame().lines.values()) {
      expect(Number.isFinite(state.level)).toBe(true);
      expect(Number.isFinite(state.flow)).toBe(true);
    }
  });
}
test('Позиции новых гидроаппаратов', () => {
  const press = templates[0];
  if (!press) throw new Error();
  expect(nextName(press.parts, 'oil.double-acting-cylinder')).toBe('Ц2');
  expect(nextName(press.parts, 'oil.4-3-way-solenoid-valve-closed-centre')).toBe('Р2');
  expect(nextName(press.parts, 'oil.pressure-relief-valve')).toBe('КП2');
});
