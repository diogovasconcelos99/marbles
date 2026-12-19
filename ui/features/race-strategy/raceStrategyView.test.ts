import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  strategyProblems,
  strategyTimeBehindFastestInSeconds,
  type Circuit,
  type Strategy,
  type UpcomingRaceWeekend,
} from '../../../engine';
import { namesOf } from '../../shared/names';
import { ana, bea, carl, dan, fakeCareer, fakeNames } from '../../testing/fakeCareer';
import {
  checkPlan,
  MOST_PLANNED_STOPS,
  raceStrategyView,
  strategySummary,
  withStartingCompound,
  withStopAdded,
  withStopChanged,
  withStopRemoved,
} from './raceStrategyView';

vi.mock('../../../engine');
vi.mock('../../shared/names');

const career = fakeCareer();
const circuit: Circuit = {
  id: 'east',
  name: 'East Bay',
  country: 'Estland',
  laps: 70,
  pitLossInSeconds: 18,
  tyreStress: 1,
};
const teamPlan: Strategy = { startingCompound: 'soft', stops: [{ lap: 30, compound: 'medium' }] };
const twoStops: Strategy = {
  startingCompound: 'medium',
  stops: [
    { lap: 20, compound: 'hard' },
    { lap: 45, compound: 'hard' },
  ],
};
/* Bea, the player, starts third; Dan set no time and starts last. */
const upcoming: UpcomingRaceWeekend = {
  round: 3,
  weekend: { seed: 7, circuit, grid: [carl, ana, bea, dan], qualifyingFailures: [dan] },
  playerGridSlot: 2,
  teamStrategy: teamPlan,
  options: [
    { strategy: teamPlan, timeBehindFastestInSeconds: 0 },
    { strategy: twoStops, timeBehindFastestInSeconds: 4.5 },
  ],
};

beforeEach(() => {
  vi.mocked(namesOf).mockReturnValue(fakeNames);
});

describe('raceStrategyView', () => {
  it('describes the round and its circuit, and where the player starts', () => {
    expect(raceStrategyView(career, upcoming)).toMatchObject({
      year: 2027,
      round: 3,
      rounds: 3,
      circuitName: 'East Bay',
      country: 'Estland',
      laps: 70,
      pitLossInSeconds: 18,
      tyreStress: 1,
      driverName: 'Driver bea',
      gridPosition: 3,
    });
  });

  it('lists the grid in starting order, marking the player and the cars without a time', () => {
    const { grid } = raceStrategyView(career, upcoming);

    expect(grid.map((row) => [row.position, row.driverName, row.teamName])).toEqual([
      [1, 'Driver carl', 'Team beta'],
      [2, 'Driver ana', 'Team alpha'],
      [3, 'Driver bea', 'Team alpha'],
      [4, 'Driver dan', 'Team beta'],
    ]);
    expect(grid.map((row) => row.isPlayer)).toEqual([false, false, true, false]);
    expect(grid.map((row) => row.noQualifyingTime)).toEqual([false, false, false, true]);
  });

  it("offers the team's plan and every option, fastest first, in words", () => {
    const view = raceStrategyView(career, upcoming);

    expect(view.teamStrategy).toBe(teamPlan);
    expect(view.teamStrategySummary).toBe('Soft, then Medium from lap 31');
    expect(view.options).toEqual([
      {
        strategy: teamPlan,
        summary: 'Soft, then Medium from lap 31',
        stops: 1,
        timeBehindFastestInSeconds: 0,
      },
      {
        strategy: twoStops,
        summary: 'Medium, then Hard from lap 21, then Hard from lap 46',
        stops: 2,
        timeBehindFastestInSeconds: 4.5,
      },
    ]);
  });
});

describe('checkPlan', () => {
  it("times a plan that keeps to the pit rules of the weekend's circuit", () => {
    vi.mocked(strategyProblems).mockReturnValue([]);
    vi.mocked(strategyTimeBehindFastestInSeconds).mockReturnValue(1.5);

    expect(checkPlan(career, upcoming, twoStops)).toEqual({
      problems: [],
      timeBehindFastestInSeconds: 1.5,
    });
    expect(strategyProblems).toHaveBeenCalledWith(twoStops, circuit, career.world.balance.pitRules);
    expect(strategyTimeBehindFastestInSeconds).toHaveBeenCalledWith(
      twoStops,
      circuit,
      career.world.balance,
    );
  });

  it('gives the problems of a plan that breaks them, without timing it', () => {
    vi.mocked(strategyProblems).mockReturnValue([
      'A stop on lap 80 is not between lap 1 and lap 69',
    ]);

    expect(checkPlan(career, upcoming, twoStops)).toEqual({
      problems: ['A stop on lap 80 is not between lap 1 and lap 69'],
      timeBehindFastestInSeconds: null,
    });
    expect(strategyTimeBehindFastestInSeconds).not.toHaveBeenCalled();
  });
});

describe('editing a plan', () => {
  it('writes a plan without stops as its compound alone', () => {
    expect(strategySummary({ startingCompound: 'hard', stops: [] })).toBe('Hard');
  });

  it('changes the starting compound, or one stop, leaving the rest', () => {
    expect(withStartingCompound(twoStops, 'soft')).toEqual({
      ...twoStops,
      startingCompound: 'soft',
    });
    expect(withStopChanged(twoStops, 1, { lap: 50 }).stops).toEqual([
      { lap: 20, compound: 'hard' },
      { lap: 50, compound: 'hard' },
    ]);
    expect(withStopChanged(twoStops, 0, { compound: 'soft' }).stops).toEqual([
      { lap: 20, compound: 'soft' },
      { lap: 45, compound: 'hard' },
    ]);
  });

  it('adds a stop halfway from the last one to the flag, on the compound the car is on', () => {
    expect(withStopAdded(twoStops, 70).stops[2]).toEqual({ lap: 57, compound: 'hard' });
    expect(withStopAdded({ startingCompound: 'soft', stops: [] }, 70).stops).toEqual([
      { lap: 35, compound: 'soft' },
    ]);
  });

  it(`adds no stop past ${MOST_PLANNED_STOPS}`, () => {
    const full = withStopAdded(twoStops, 70);

    expect(full.stops).toHaveLength(MOST_PLANNED_STOPS);
    expect(withStopAdded(full, 70)).toBe(full);
  });

  it('removes one stop by its index', () => {
    expect(withStopRemoved(twoStops, 0).stops).toEqual([{ lap: 45, compound: 'hard' }]);
  });
});
