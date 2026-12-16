import type { Season } from '../season';
import { compareIds } from '../shared';
import type { Entry, PointsSystem } from './schema';

export interface Standing {
  /** Driver id or team id, depending on the table. */
  readonly id: string;
  /** 1 for the leader. */
  readonly position: number;
  readonly points: number;
  /** finishes[0] counts wins, finishes[1] second places, and so on. */
  readonly finishes: readonly number[];
}

type SeasonSoFar = Pick<Season, 'entries' | 'results'>;

/**
 * Points first, then countback: most wins, then most second places, and so on. A tie that
 * survives countback is broken by id, so the order never depends on the input order.
 */
function standings(season: SeasonSoFar, system: PointsSystem, key: keyof Entry): Standing[] {
  const gridSize = season.entries.length;
  const rows = new Map<string, { id: string; points: number; finishes: number[] }>();

  const rowFor = (id: string) => {
    let row = rows.get(id);
    if (!row) {
      row = { id, points: 0, finishes: Array<number>(gridSize).fill(0) };
      rows.set(id, row);
    }
    return row;
  };

  // Everyone entered appears in the table, even without a point or a finish.
  for (const entry of season.entries) rowFor(entry[key]);

  for (const result of season.results) {
    result.classified.forEach((entry, index) => {
      const row = rowFor(entry[key]);
      row.points += system.race[index] ?? 0;
      row.finishes[index] = (row.finishes[index] ?? 0) + 1;
    });
  }

  const countback = (a: readonly number[], b: readonly number[]) => {
    for (let i = 0; i < gridSize; i++) {
      const difference = (b[i] ?? 0) - (a[i] ?? 0);
      if (difference !== 0) return difference;
    }
    return 0;
  };

  return [...rows.values()]
    .sort(
      (a, b) => b.points - a.points || countback(a.finishes, b.finishes) || compareIds(a.id, b.id),
    )
    .map((row, index) => ({ ...row, position: index + 1 }));
}

export function driverStandings(season: SeasonSoFar, system: PointsSystem): Standing[] {
  return standings(season, system, 'driverId');
}

export function constructorStandings(season: SeasonSoFar, system: PointsSystem): Standing[] {
  return standings(season, system, 'teamId');
}
