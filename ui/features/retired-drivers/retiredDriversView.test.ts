import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ageIn, noDriverStats, type Driver } from '../../../engine';
import { careerTotalsOf } from '../../shared/careerTotals';
import { namesOf } from '../../shared/names';
import { statsOf } from '../../shared/statsCache';
import { fakeCareer, fakeNames, fakeWorld } from '../../testing/fakeCareer';
import { fakeCareerStats, fakeDriverSeason, fakeDriverStats } from '../../testing/fakeStats';
import { retiredDriversView } from './retiredDriversView';

vi.mock('../../../engine');
vi.mock('../../shared/careerTotals');
vi.mock('../../shared/names');
vi.mock('../../shared/statsCache');

const retired = (id: string, retiredAfter: number): Driver => ({
  id,
  name: id.toUpperCase(),
  nationality: 'Japan',
  birthYear: 1990,
  debutYear: 2010,
  retiredAfter,
  retirementReason: id === 'xia' ? 'seatless' : 'age',
  racePace: 81,
  qualifyingPace: 82,
});

/* Ana and Bea are active. Zoe and Yan retired after 2026, Xia after 2025. */
const career = fakeCareer({
  world: {
    ...fakeWorld,
    drivers: [
      ...fakeWorld.drivers,
      retired('xia', 2025),
      retired('zoe', 2026),
      retired('yan', 2026),
    ],
  },
});

/* Obviously fake totals, so the tests show the view takes them from careerTotalsOf. */
const fakeTotals = { seasons: 91, starts: 92, wins: 93, podiums: 94, poles: 95, titles: 96 };

beforeEach(() => {
  vi.mocked(careerTotalsOf).mockReturnValue(fakeTotals);
  vi.mocked(namesOf).mockReturnValue(fakeNames);
  /* An obviously fake age, so the test shows the view takes it from the engine. */
  vi.mocked(ageIn).mockImplementation((_driver, year) => year - 2000);
  vi.mocked(noDriverStats).mockImplementation((id) => fakeDriverStats(id));
  vi.mocked(statsOf).mockReturnValue(
    fakeCareerStats({
      drivers: [
        fakeDriverStats('zoe', {
          bySeason: [
            fakeDriverSeason({ year: 2025, teamId: 'alpha', racePace: 85, qualifyingPace: 86 }),
            fakeDriverSeason({ year: 2026, teamId: 'beta', racePace: 84, qualifyingPace: 83 }),
          ],
        }),
      ],
    }),
  );
});

describe('retiredDriversView', () => {
  it('lists retired drivers only, most recent retirement first, then by name', () => {
    expect(retiredDriversView(career).map((row) => row.driverId)).toEqual(['yan', 'zoe', 'xia']);
  });

  it('describes each with their last season, last team and career totals', () => {
    const zoe = retiredDriversView(career).find((row) => row.driverId === 'zoe');

    expect(zoe).toEqual({
      driverId: 'zoe',
      name: 'ZOE',
      nationality: 'Japan',
      retiredAfter: 2026,
      reason: 'age',
      age: 26,
      lastSeason: 2026,
      lastTeamId: 'beta',
      lastTeamName: 'Team beta',
      racePace: 84,
      qualifyingPace: 83,
      ...fakeTotals,
      isPlayer: false,
    });
    expect(ageIn).toHaveBeenCalledWith(expect.objectContaining({ id: 'zoe' }), 2026);
    expect(careerTotalsOf).toHaveBeenCalledWith(vi.mocked(statsOf)(career).drivers.get('zoe'));
  });

  it('marks the player, once their driver has retired', () => {
    const asZoe = { ...career, playerDriverId: 'zoe' };

    expect(retiredDriversView(asZoe).map((row) => [row.driverId, row.isPlayer])).toEqual([
      ['yan', false],
      ['zoe', true],
      ['xia', false],
    ]);
  });

  it("uses the engine's empty stats for a driver who never raced in the career", () => {
    const xia = retiredDriversView(career).find((row) => row.driverId === 'xia');

    expect(noDriverStats).toHaveBeenCalledWith('xia');
    expect(careerTotalsOf).toHaveBeenCalledWith(fakeDriverStats('xia'));
    expect(xia).toMatchObject({
      reason: 'seatless',
      lastSeason: null,
      lastTeamId: '',
      lastTeamName: '',
    });
  });

  it("shows the pace a driver last raced with, not the world's, which kept ageing after", () => {
    const zoe = retiredDriversView(career).find((row) => row.driverId === 'zoe');

    expect(zoe).toMatchObject({ racePace: 84, qualifyingPace: 83 });
    expect(career.world.drivers.find((d) => d.id === 'zoe')).toMatchObject({ racePace: 81 });
  });

  it('falls back to the world pace for a driver who never raced in the career', () => {
    const xia = retiredDriversView(career).find((row) => row.driverId === 'xia');

    expect(xia).toMatchObject({ racePace: 81, qualifyingPace: 82 });
  });
});
