import { describe, expect, it } from 'vitest';
import { advanceRace, createGameState, loadSeedWorld, startCareer } from '../engine';
import { raceResultView } from './raceResultView';
import { careerInSecondSeason } from './testing/careers';

const world = loadSeedWorld();
const started = startCareer(world, createGameState(3), 'lando-norris', 2026);
const career = (state: typeof started) => {
  if (!state.career) throw new Error('Expected a career');
  return state.career;
};

describe('raceResultView of the latest round', () => {
  it('is null before the first race', () => {
    expect(raceResultView(career(started), 1)).toBeNull();
  });

  const raced = career(advanceRace(advanceRace(started)));
  const view = raceResultView(raced, raced.season.results.length);
  const result = raced.season.results[1];

  it('describes the latest race', () => {
    expect(view?.round).toBe(2);
    expect(view?.rounds).toBe(world.circuits.length);
    expect(view?.circuitName).toBe(world.circuits[1]?.name);
    expect(view?.country).toBe(world.circuits[1]?.country);
  });

  it('lists finishers in order with their points, then retirements without either', () => {
    const finishers = result?.classified.length ?? 0;

    expect(view?.rows.map((row) => row.driverId)).toEqual([
      ...(result?.classified ?? []).map((entry) => entry.driverId),
      ...(result?.retired ?? []).map((entry) => entry.driverId),
    ]);
    expect(view?.rows[0]).toMatchObject({ position: 1, points: world.points.race[0] });
    expect(view?.rows.slice(finishers).every((r) => r.position === null && r.points === 0)).toBe(
      true,
    );
  });

  it("gives each car's grid slot, and places gained for finishers only", () => {
    for (const row of view?.rows ?? []) {
      const grid = (result?.grid ?? []).findIndex((car) => car.driverId === row.driverId) + 1;

      expect(row.grid).toBe(grid);
      expect(row.placesGained).toBe(row.position === null ? null : grid - row.position);
    }
    expect(view?.rows.some((row) => row.placesGained !== 0)).toBe(true);
  });

  it('marks the player, and only the player', () => {
    const marked = view?.rows.filter((row) => row.isPlayer).map((row) => row.driverId);

    expect(marked).toEqual(['lando-norris']);
  });
});

describe('raceResultView', () => {
  const raced = career(advanceRace(advanceRace(advanceRace(started))));

  it('describes any round already run', () => {
    const first = raceResultView(raced, 1);

    expect(first?.round).toBe(1);
    expect(first?.circuitName).toBe(world.circuits[0]?.name);
    expect(first?.rows.map((row) => row.driverId)).toEqual([
      ...(raced.season.results[0]?.classified ?? []).map((entry) => entry.driverId),
      ...(raced.season.results[0]?.retired ?? []).map((entry) => entry.driverId),
    ]);
    expect(raceResultView(raced, 3)?.round).toBe(3);
  });

  it('is null for a round not run yet, or out of range', () => {
    expect(raceResultView(raced, 4)).toBeNull();
    expect(raceResultView(raced, 0)).toBeNull();
  });
});

describe('raceResultView of a past season', () => {
  it('describes a round of that season, with its year', () => {
    const career = careerInSecondSeason();
    const [past] = career.history;
    if (!past) throw new Error('Expected a past season');

    const view = raceResultView(career, 5, past);

    expect(view).toMatchObject({ year: 2026, round: 5 });
    expect(view?.rows[0]?.driverId).toBe(past.results[4]?.classified[0]?.driverId);
    expect(raceResultView(career, 5)).toBeNull();
  });
});
