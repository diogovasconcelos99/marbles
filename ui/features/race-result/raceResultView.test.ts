import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stintsOf, strategyOfCode, type Strategy } from '../../../engine';
import { namesOf } from '../../shared/names';
import {
  ana,
  bea,
  carl,
  dan,
  fakeCareer,
  fakeNames,
  fakeRace,
  fakeSeason,
  pastSeason,
} from '../../testing/fakeCareer';
import { raceResultView } from './raceResultView';

vi.mock('../../../engine');
vi.mock('../../shared/names');

beforeEach(() => {
  vi.mocked(namesOf).mockReturnValue(fakeNames);
});

describe('raceResultView', () => {
  const career = fakeCareer();

  it('describes a round run this season: finishers with points, then retirements', () => {
    expect(raceResultView(career, 2)).toEqual({
      year: 2027,
      circuitName: 'Circuit south',
      country: 'Country south',
      round: 2,
      rounds: 3,
      rows: [
        {
          position: 1,
          grid: 1,
          placesGained: 0,
          driverId: 'carl',
          driverName: 'Driver carl',
          teamId: 'beta',
          teamName: 'Team beta',
          points: 10,
          isPlayer: false,
          noQualifyingTime: false,
          tyres: '-',
          gap: '-',
        },
        {
          position: 2,
          grid: 4,
          placesGained: 2,
          driverId: 'ana',
          driverName: 'Driver ana',
          teamId: 'alpha',
          teamName: 'Team alpha',
          points: 6,
          isPlayer: false,
          noQualifyingTime: false,
          tyres: '-',
          gap: '-',
        },
        {
          position: null,
          grid: 3,
          placesGained: null,
          driverId: 'bea',
          driverName: 'Driver bea',
          teamId: 'alpha',
          teamName: 'Team alpha',
          points: 0,
          isPlayer: true,
          noQualifyingTime: false,
          tyres: '-',
          gap: '-',
        },
        {
          position: null,
          grid: 2,
          placesGained: null,
          driverId: 'dan',
          driverName: 'Driver dan',
          teamId: 'beta',
          teamName: 'Team beta',
          points: 0,
          isPlayer: false,
          noQualifyingTime: false,
          tyres: '-',
          gap: '-',
        },
      ],
    });
  });

  it('marks the cars that set no time in qualifying, and only those', () => {
    const race = {
      ...fakeRace('north', [carl, dan, bea, ana], [carl, ana, dan, bea]),
      qualifyingFailures: [bea, ana],
    };
    const season = fakeSeason(2027, [race]);

    const rows = raceResultView(fakeCareer({ season }), 1)?.rows ?? [];

    expect(rows.map((row) => [row.driverId, row.noQualifyingTime])).toEqual([
      ['carl', false],
      ['ana', true],
      ['dan', false],
      ['bea', true],
    ]);
  });

  it('counts places lost as negative', () => {
    const bea = raceResultView(career, 1)?.rows.find((row) => row.driverId === 'bea');

    expect(bea).toMatchObject({ position: 2, grid: 1, placesGained: -1 });
  });

  it('is null for a round not run yet, or out of range', () => {
    expect(raceResultView(career, 3)).toBeNull();
    expect(raceResultView(career, 0)).toBeNull();
  });

  it('describes a round of a past season, with its year, named from that season', () => {
    const view = raceResultView(career, 3, pastSeason);

    expect(view).toMatchObject({ year: 2026, round: 3, circuitName: 'Circuit east' });
    expect(view?.rows.map((row) => row.driverId)).toEqual(['bea', 'ana', 'carl', 'dan']);
    expect(namesOf).toHaveBeenCalledWith({ world: career.world, season: pastSeason });
  });

  describe('with the details of the race', () => {
    /* At the south circuit, 52 laps: Carl wins from Ana, then Bea breaks down on lap 30, Dan on 4. */
    const race = {
      ...fakeRace('south', [carl, dan, bea, ana], [carl, ana], [bea, dan]),
      details: {
        strategyCodes: ['carl-code', 'ana-code', 'bea-code', 'dan-code'],
        retiredOnLaps: [30, 4],
        gapsToLeaderInSeconds: [0, 62.349],
      },
    };
    const rowsOf = () =>
      raceResultView(fakeCareer({ season: fakeSeason(2027, [race]) }), 1)?.rows ?? [];
    /* A stand-in strategy for each code, so the test can follow it into `stintsOf`. */
    const strategyOf = (code: string) => ({ code }) as unknown as Strategy;

    beforeEach(() => {
      vi.mocked(strategyOfCode).mockImplementation(strategyOf);
      vi.mocked(stintsOf).mockImplementation((_, lapsCompleted) => [
        { compound: 'soft', laps: 1 },
        { compound: 'hard', laps: lapsCompleted - 1 },
      ]);
    });

    it("writes each car's stints from its own strategy code, up to the laps it completed", () => {
      const rows = rowsOf();

      expect(rows.map((row) => [row.driverId, row.tyres])).toEqual([
        ['carl', 'S 1 · H 51'],
        ['ana', 'S 1 · H 51'],
        ['bea', 'S 1 · H 28'],
        ['dan', 'S 1 · H 2'],
      ]);
      expect(vi.mocked(stintsOf).mock.calls).toEqual([
        [strategyOf('carl-code'), 52],
        [strategyOf('ana-code'), 52],
        [strategyOf('bea-code'), 29],
        [strategyOf('dan-code'), 3],
      ]);
    });

    it('gives the race distance for the winner, gaps for the finishers and retirement laps', () => {
      expect(rowsOf().map((row) => [row.driverId, row.gap])).toEqual([
        ['carl', '52 laps'],
        ['ana', '+1:02.3'],
        ['bea', 'Lap 30'],
        ['dan', 'Lap 4'],
      ]);
    });
  });
});
