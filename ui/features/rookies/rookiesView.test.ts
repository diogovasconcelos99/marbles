import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ageIn,
  careerStartYear,
  isActive,
  isProspect,
  noDriverStats,
  type Driver,
} from '../../../engine';
import { careerTotalsOf } from '../../shared/careerTotals';
import { namesOf } from '../../shared/names';
import { statsOf } from '../../shared/statsCache';
import { fakeCareer, fakeNames, fakeWorld } from '../../testing/fakeCareer';
import { fakeCareerStats, fakeDriverSeason, fakeDriverStats } from '../../testing/fakeStats';
import { rookiesView } from './rookiesView';

vi.mock('../../../engine');
vi.mock('../../shared/careerTotals');
vi.mock('../../shared/names');
vi.mock('../../shared/statsCache');

const driver = (id: string, overrides: Partial<Driver>): Driver => ({
  id,
  name: id.toUpperCase(),
  nationality: 'Japan',
  birthYear: 2008,
  racePace: 75,
  qualifyingPace: 76,
  ...overrides,
});

/*
 * The career runs 2026-2027. Ana to Dan debuted in 2020, before it. Gen joined the pool for 2026
 * and debuted in 2027; Sid is a seed rookie of 2026 who has since retired; Wes and Pia wait.
 */
const career = fakeCareer({
  world: {
    ...fakeWorld,
    drivers: [
      ...fakeWorld.drivers,
      driver('gen', { prospectSince: 2026, debutYear: 2027 }),
      driver('sid', { debutYear: 2026, retiredAfter: 2026, retirementReason: 'age' }),
      driver('wes', { prospectSince: 2027 }),
      driver('pia', { prospectSince: 2027 }),
    ],
  },
});

/* Obviously fake totals, so the tests show the view takes them from careerTotalsOf. */
const fakeTotals = { seasons: 91, starts: 92, wins: 93, podiums: 94, poles: 95, titles: 96 };

beforeEach(() => {
  vi.mocked(careerStartYear).mockReturnValue(2026);
  vi.mocked(careerTotalsOf).mockReturnValue(fakeTotals);
  vi.mocked(namesOf).mockReturnValue(fakeNames);
  vi.mocked(isProspect).mockImplementation((d) => d.debutYear === undefined);
  vi.mocked(isActive).mockImplementation((d) => d.retiredAfter === undefined);
  /* An obviously fake age, so the test shows the view takes it from the engine. */
  vi.mocked(ageIn).mockImplementation((_driver, year) => year - 2000);
  vi.mocked(noDriverStats).mockImplementation((id) => fakeDriverStats(id));
  vi.mocked(statsOf).mockReturnValue(
    fakeCareerStats({
      drivers: [
        fakeDriverStats('gen', {
          bySeason: [
            fakeDriverSeason({ year: 2027, teamId: 'beta', racePace: 79, qualifyingPace: 80 }),
          ],
        }),
      ],
    }),
  );
});

describe('rookiesView', () => {
  it('lists waiting prospects, then debuts in the career, each newest first, ties by name', () => {
    expect(rookiesView(career).map((row) => row.driverId)).toEqual(['pia', 'wes', 'gen', 'sid']);
    /* Debuts from 2026 on count: the year the engine says the career started. */
    expect(careerStartYear).toHaveBeenCalledWith(career);
  });

  it('describes a generated driver with their pool year, debut, debut team and pace', () => {
    expect(rookiesView(career).find((row) => row.driverId === 'gen')).toEqual({
      driverId: 'gen',
      name: 'GEN',
      nationality: 'Japan',
      debutYear: 2027,
      prospectSince: 2026,
      age: 27,
      debutTeamId: 'beta',
      debutTeamName: 'Team beta',
      racePace: 79,
      qualifyingPace: 80,
      ...fakeTotals,
      retiredAfter: null,
    });
    expect(careerTotalsOf).toHaveBeenCalledWith(vi.mocked(statsOf)(career).drivers.get('gen'));
  });

  it('describes a waiting prospect by their current age and pace', () => {
    expect(rookiesView(career).find((row) => row.driverId === 'pia')).toMatchObject({
      debutYear: null,
      prospectSince: 2027,
      age: 27,
      debutTeamId: '',
      racePace: 75,
      qualifyingPace: 76,
    });
    expect(ageIn).toHaveBeenCalledWith(expect.objectContaining({ id: 'pia' }), 2027);
    /* A prospect who has not raced gets the totals of the engine's empty stats. */
    expect(careerTotalsOf).toHaveBeenCalledWith(fakeDriverStats('pia'));
  });

  it('marks a retired rookie', () => {
    expect(rookiesView(career).find((row) => row.driverId === 'sid')).toMatchObject({
      prospectSince: null,
      retiredAfter: 2026,
    });
  });
});
