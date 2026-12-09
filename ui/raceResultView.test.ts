import { describe, expect, it } from 'vitest';
import { advanceRace, createGameState, loadSeedWorld, startCareer } from '../engine';
import { latestRaceResult } from './raceResultView';

const world = loadSeedWorld();
const started = startCareer(world, createGameState(3), 'lando-norris', 2026);
const career = (state: typeof started) => {
  if (!state.career) throw new Error('Expected a career');
  return state.career;
};

describe('latestRaceResult', () => {
  it('is null before the first race', () => {
    expect(latestRaceResult(career(started))).toBeNull();
  });

  const raced = career(advanceRace(advanceRace(started)));
  const view = latestRaceResult(raced);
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

  it('marks the player, and only the player', () => {
    const marked = view?.rows.filter((row) => row.isPlayer).map((row) => row.driverId);

    expect(marked).toEqual(['lando-norris']);
  });
});
