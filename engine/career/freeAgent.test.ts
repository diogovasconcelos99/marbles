import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Driver } from '../driver';
import { ratedPace, seatlessWintersLeft } from '../market';
import type { Entry } from '../racing';
import type { Season } from '../season';
import type { World } from '../world';
import type { Career } from './career';
import { freeAgentsOf } from './freeAgent';

vi.mock('../market/market');

const driver = (id: string, overrides: Partial<Driver> = {}): Driver => ({
  id,
  name: id,
  nationality: 'Italy',
  birthYear: 2000,
  debutYear: 2020,
  racePace: 80,
  qualifyingPace: 80,
  ...overrides,
});
const season = (year: number, entries: readonly Entry[]): Season => ({
  year,
  calendar: ['north'],
  entries,
  form: { drivers: {}, teams: {} },
  ratings: { cars: {}, race: {}, qualifying: {} },
  results: [],
});

/* Ana and Bea race 2030. Carl sat it out after racing 2028 for Beta; Dan is a prospect. */
const drivers = {
  ana: driver('ana'),
  bea: driver('bea'),
  carl: driver('carl'),
  dan: driver('dan', { debutYear: undefined, prospectSince: 2030 }),
  eve: driver('eve', { retiredAfter: 2029 }),
};
const market = { seatlessOffSeasonsToRetire: 3 } as World['balance']['market'];
const balance = { market } as World['balance'];
const career = {
  playerDriverId: 'ana',
  world: { drivers: Object.values(drivers), balance } as unknown as World,
  history: [
    season(2028, [
      { driverId: 'ana', teamId: 'alpha' },
      { driverId: 'carl', teamId: 'beta' },
    ]),
    season(2029, [
      { driverId: 'ana', teamId: 'alpha' },
      { driverId: 'eve', teamId: 'beta' },
    ]),
  ],
  season: season(2030, [
    { driverId: 'ana', teamId: 'alpha' },
    { driverId: 'bea', teamId: 'beta' },
  ]),
} as Career;

const rated: Record<string, number> = { carl: 84, dan: 86 };

beforeEach(() => {
  vi.mocked(ratedPace).mockImplementation((_balance, d) => rated[(d as Driver).id] ?? 0);
  vi.mocked(seatlessWintersLeft).mockImplementation((_market, _driver, lastRaced) =>
    lastRaced === undefined ? 3 : 1,
  );
});

describe('freeAgentsOf', () => {
  it('lists the active drivers off the grid, best rated first', () => {
    expect(freeAgentsOf(career).map((agent) => agent.driver.id)).toEqual(['dan', 'carl']);
  });

  it('breaks rating ties by id', () => {
    vi.mocked(ratedPace).mockReturnValue(85);

    expect(freeAgentsOf(career).map((agent) => agent.driver.id)).toEqual(['carl', 'dan']);
  });

  it('gives where and when each last raced, if ever', () => {
    const [dan, carl] = freeAgentsOf(career);

    expect(carl).toMatchObject({ lastSeason: 2028, lastTeamId: 'beta' });
    expect(dan).toMatchObject({ lastSeason: undefined, lastTeamId: undefined });
  });

  it('rates them as teams do this season, and counts winters left from the coming one', () => {
    const [dan, carl] = freeAgentsOf(career);

    expect(carl).toMatchObject({ ratedPace: 84, seatlessWintersLeft: 1 });
    expect(dan).toMatchObject({ ratedPace: 86, seatlessWintersLeft: 3 });
    expect(ratedPace).toHaveBeenCalledWith(balance, drivers.carl, 2030);
    /* The career started in 2028, its first season. */
    expect(seatlessWintersLeft).toHaveBeenCalledWith(market, drivers.carl, 2028, 2031, 2028);
    expect(seatlessWintersLeft).toHaveBeenCalledWith(market, drivers.dan, undefined, 2031, 2028);
  });
});
