import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ageIn, careerSeasons, isActive, isProspect, noDriverStats, type Driver } from '../engine';
import { namesOf } from './names';
import { rookiesView } from './rookiesView';
import { statsOf } from './statsCache';
import { currentSeason, fakeCareer, fakeNames, fakeWorld, pastSeason } from './testing/fakeCareer';
import { fakeCareerStats, fakeDriverSeason, fakeDriverStats } from './testing/fakeStats';

vi.mock('../engine');
vi.mock('./names');
vi.mock('./statsCache');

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

beforeEach(() => {
  vi.mocked(namesOf).mockReturnValue(fakeNames);
  vi.mocked(careerSeasons).mockReturnValue([pastSeason, currentSeason]);
  vi.mocked(isProspect).mockImplementation((d) => d.debutYear === undefined);
  vi.mocked(isActive).mockImplementation((d) => d.retiredAfter === undefined);
  /* An obviously fake age, so the test shows the view takes it from the engine. */
  vi.mocked(ageIn).mockImplementation((_driver, year) => year - 2000);
  vi.mocked(noDriverStats).mockImplementation((id) => fakeDriverStats(id));
  vi.mocked(statsOf).mockReturnValue(
    fakeCareerStats({
      drivers: [
        fakeDriverStats('gen', {
          seasons: 1,
          starts: 2,
          wins: 1,
          podiums: 2,
          poles: 1,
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
      seasons: 1,
      starts: 2,
      wins: 1,
      podiums: 2,
      poles: 1,
      titles: 0,
      retiredAfter: null,
    });
  });

  it('describes a waiting prospect by their current age and pace', () => {
    expect(rookiesView(career).find((row) => row.driverId === 'pia')).toMatchObject({
      debutYear: null,
      prospectSince: 2027,
      age: 27,
      debutTeamId: '',
      racePace: 75,
      qualifyingPace: 76,
      seasons: 0,
    });
    expect(ageIn).toHaveBeenCalledWith(expect.objectContaining({ id: 'pia' }), 2027);
  });

  it('marks a retired rookie', () => {
    expect(rookiesView(career).find((row) => row.driverId === 'sid')).toMatchObject({
      prospectSince: null,
      retiredAfter: 2026,
    });
  });
});
