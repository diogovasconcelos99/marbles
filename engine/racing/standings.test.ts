import { describe, expect, it } from 'vitest';
import type { Entry, RaceResult } from './schema';
import { constructorStandings, driverStandings } from './standings';

const ana = { driverId: 'ana', teamId: 'red' };
const bia = { driverId: 'bia', teamId: 'red' };
const caio = { driverId: 'caio', teamId: 'blue' };
const duda = { driverId: 'duda', teamId: 'blue' };
const entries = [ana, bia, caio, duda];

const race = (classified: Entry[], retired: Entry[] = []): RaceResult => ({
  circuitId: 'test-ring',
  grid: [...classified, ...retired],
  classified,
  retired,
});

const system = { race: [10, 6, 4] };
const order = (results: RaceResult[], points = system) =>
  driverStandings({ entries, results }, points).map((row) => row.id);

describe('standings', () => {
  it('adds up points; retirements and positions off the table score nothing', () => {
    const results = [race([ana, bia, caio, duda]), race([caio, ana], [bia, duda])];
    const table = driverStandings({ entries, results }, system);

    expect(table.map((row) => [row.position, row.id, row.points])).toEqual([
      [1, 'ana', 16],
      [2, 'caio', 14],
      [3, 'bia', 6],
      [4, 'duda', 0],
    ]);
  });

  it('breaks a points tie on wins', () => {
    // bia: 10 from one win. ana: 10 from two second places. Countback favours the win.
    const results = [race([bia, ana, caio, duda]), race([caio, ana, duda, bia])];
    const table = order(results, { race: [10, 5] });
    expect(table.indexOf('bia')).toBeLessThan(table.indexOf('ana'));
  });

  it('goes on to second places when wins are level', () => {
    // ana and duda have equal points and one win each; only duda also has a second place.
    const results = [race([ana, duda, bia, caio]), race([duda, bia, ana, caio])];
    expect(order(results, { race: [3, 0, 0] }).slice(0, 2)).toEqual(['duda', 'ana']);
  });

  it('falls back to id order, and lists every entrant before any race', () => {
    const table = driverStandings({ entries: [duda, caio, bia, ana], results: [] }, system);
    expect(table.map((row) => row.id)).toEqual(['ana', 'bia', 'caio', 'duda']);
  });

  it('sums both cars for constructors', () => {
    const results = [race([ana, caio, bia, duda])];
    const table = constructorStandings({ entries, results }, system);

    expect(table.map((row) => [row.id, row.points])).toEqual([
      ['red', 14],
      ['blue', 6],
    ]);
  });
});
