import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ageIn } from '../../../engine';
import { fakeWorld } from '../../testing/fakeCareer';
import { teamOptions } from './driverOptions';

vi.mock('../../../engine');

beforeEach(() => {
  /* Ages handed out in call order, so the test shows the view takes them from the engine. */
  vi.mocked(ageIn).mockReset();
  vi.mocked(ageIn).mockReturnValueOnce(21).mockReturnValueOnce(22).mockReturnValueOnce(23);
  vi.mocked(ageIn).mockReturnValue(24);
});

describe('teamOptions', () => {
  it('groups the grid by team, in world order, with ratings and ages for the year', () => {
    expect(teamOptions(fakeWorld, 2030)).toEqual([
      {
        teamId: 'alpha',
        teamName: 'Alpha',
        carRating: 90,
        drivers: [
          { driverId: 'ana', driverName: 'Ana', age: 21, racePace: 88, qualifyingPace: 90 },
          { driverId: 'bea', driverName: 'Bea', age: 22, racePace: 85, qualifyingPace: 84 },
        ],
      },
      {
        teamId: 'beta',
        teamName: 'Beta',
        carRating: 80,
        drivers: [
          { driverId: 'carl', driverName: 'Carl', age: 23, racePace: 92, qualifyingPace: 91 },
          { driverId: 'dan', driverName: 'Dan', age: 24, racePace: 80, qualifyingPace: 82 },
        ],
      },
    ]);
    expect(vi.mocked(ageIn).mock.calls).toEqual(fakeWorld.drivers.map((driver) => [driver, 2030]));
  });

  it('leaves out drivers who are not entered, and keeps a team without drivers', () => {
    const world = { ...fakeWorld, entries: fakeWorld.entries.filter((e) => e.teamId === 'beta') };

    expect(teamOptions(world, 2030).map((team) => [team.teamId, team.drivers.length])).toEqual([
      ['alpha', 0],
      ['beta', 2],
    ]);
  });
});
