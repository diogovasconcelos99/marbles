import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Season } from '../season';
import { createRng, nextFloat, type Rng } from '../shared';
import { fakeWorld } from '../testing/fakeWorld';
import type { Balance, World } from '../world';
import { ageIn } from './ageing';
import { retireDrivers, retirementChance } from './retirement';
import type { Driver } from './schema';

/*
 * Ageing is mocked, so these tests show retirement asks it for each driver's age in the season
 * just raced. The seasons are built here rather than by createSeason, so the season module's
 * rules cannot change what these tests see.
 */
vi.mock('./ageing');

beforeEach(() => {
  /* The usual rule, so the drivers below are as old as their names say. */
  vi.mocked(ageIn).mockImplementation((driver, year) => year - driver.birthYear);
});

const baseWorld = fakeWorld;
const { retirement } = baseWorld.balance;
const YEAR = 2030;

describe('retirementChance', () => {
  const { fromAge, referenceAge, chanceAtReferenceAge, alwaysFromAge, skillHalvingGap, maxChance } =
    retirement;
  const chance = (age: number, pace: number, gridAverage = 80) =>
    retirementChance(retirement, age, pace, gridAverage);

  it('is zero up to fromAge', () => {
    expect(chance(fromAge, 60)).toBe(0);
    expect(chance(fromAge - 10, 60)).toBe(0);
  });

  it('follows a parabola from fromAge to chanceAtReferenceAge, for a driver on the average', () => {
    expect(chance(referenceAge, 80)).toBeCloseTo(chanceAtReferenceAge, 12);
    const halfway = (fromAge + referenceAge) / 2;
    expect(chance(halfway, 80)).toBeCloseTo(chanceAtReferenceAge / 4, 12);
    expect(chance(fromAge + 1, 80)).toBeCloseTo(
      chanceAtReferenceAge / (referenceAge - fromAge) ** 2,
      12,
    );
  });

  it('halves for every skillHalvingGap points above the average and doubles for every one below', () => {
    const base = chance(40, 80);
    expect(chance(40, 80 + skillHalvingGap)).toBeCloseTo(base / 2, 12);
    expect(chance(40, 80 + 2 * skillHalvingGap)).toBeCloseTo(base / 4, 12);
    expect(chance(40, 80 - skillHalvingGap)).toBeCloseTo(base * 2, 12);
    expect(chance(40, 80 - skillHalvingGap / 2)).toBeCloseTo(base * Math.SQRT2, 12);
  });

  it('never goes above maxChance before alwaysFromAge', () => {
    expect(chance(alwaysFromAge - 1, 80 - 5 * skillHalvingGap)).toBe(maxChance);
  });

  it('is certain from alwaysFromAge, however good the driver', () => {
    expect(chance(alwaysFromAge, 99, 60)).toBe(1);
    expect(chance(alwaysFromAge + 5, 99, 60)).toBe(1);
  });
});

describe('retireDrivers', () => {
  const driver = (id: string, age: number, racePace = 80): Driver => ({
    id,
    name: id,
    nationality: 'United Kingdom',
    birthYear: YEAR - age,
    debutYear: YEAR - 1,
    racePace,
    qualifyingPace: racePace,
  });
  /** A fake-world grid of these drivers, two per team, with these retirement rules. */
  const worldOf = (
    drivers: readonly Driver[],
    rules: Balance['retirement'] = retirement,
    freeAgents: readonly Driver[] = [],
  ): World => {
    const teamIds = baseWorld.teams.map((t) => t.id);
    return {
      ...baseWorld,
      balance: { ...baseWorld.balance, retirement: rules },
      drivers: [...drivers, ...freeAgents],
      entries: drivers.map((d, i) => ({
        driverId: d.id,
        teamId: teamIds[Math.floor(i / 2)] ?? '',
        contractUntil: YEAR,
      })),
    };
  };
  /** The season `YEAR` raced with the world's grid and the drivers' paces, before any race. */
  const seasonOf = (world: World): Season => {
    const onGrid = world.drivers.filter((d) => world.entries.some((e) => e.driverId === d.id));
    return {
      year: YEAR,
      calendar: ['north'],
      entries: world.entries.map(({ driverId, teamId }) => ({ driverId, teamId })),
      form: { drivers: {}, teams: {} },
      ratings: {
        cars: Object.fromEntries(
          world.teams.map((t) => [t.id, { carRating: t.carRating, reliability: t.reliability }]),
        ),
        race: Object.fromEntries(onGrid.map((d) => [d.id, d.racePace])),
        qualifying: Object.fromEntries(onGrid.map((d) => [d.id, d.qualifyingPace])),
      },
      results: [],
    };
  };
  const floats = (rng: Rng, count: number) => {
    let next = rng;
    for (let i = 0; i < count; i++) next = nextFloat(next).rng;
    return next;
  };

  it('retires drivers past alwaysFromAge and keeps young ones, marking the season', () => {
    const world = worldOf([driver('old', 55), driver('young', 22)]);

    const result = retireDrivers(world, seasonOf(world), createRng(3));

    expect(result.retiredDriverIds).toEqual(['old']);
    expect(result.world.drivers).toEqual([
      { ...driver('old', 55), retiredAfter: YEAR, retirementReason: 'age' },
      driver('young', 22),
    ]);
  });

  it("asks ageing for every active driver's age in the season just raced", () => {
    const world = worldOf([driver('a', 30), driver('b', 30)], retirement, [driver('free', 35)]);

    retireDrivers(world, seasonOf(world), createRng(1));

    expect(vi.mocked(ageIn).mock.calls).toEqual(world.drivers.map((d) => [d, YEAR]));
  });

  it('retires by the age that ageing gives, not by the birth year', () => {
    /* Born for 22, but ageing says 60: always retires. */
    vi.mocked(ageIn).mockReturnValue(60);
    const world = worldOf([driver('a', 22)]);

    expect(retireDrivers(world, seasonOf(world), createRng(1)).retiredDriverIds).toEqual(['a']);
  });

  it('refuses a season with an entered driver who has no ratings, instead of rating them 0', () => {
    const world = worldOf([driver('a', 30), driver('b', 30)]);
    const season = seasonOf(world);
    const race = Object.fromEntries(
      Object.entries(season.ratings.race).filter(([id]) => id !== 'a'),
    );
    const unrated = { ...season, ratings: { ...season.ratings, race } };

    expect(() => retireDrivers(world, unrated, createRng(1))).toThrow(RangeError);
  });

  it('draws once for every entered driver, in entry order, against their chance', () => {
    /* A 0.5 chance at 40 for a driver on the grid's average. */
    const halfAndHalf = { ...retirement, fromAge: 39, referenceAge: 40, chanceAtReferenceAge: 0.5 };
    const world = worldOf([driver('a', 40), driver('b', 40)], halfAndHalf);

    for (let seed = 0; seed < 20; seed++) {
      const rng = createRng(seed);
      const first = nextFloat(rng);
      const second = nextFloat(first.rng);
      const expected = [first.value < 0.5 ? 'a' : null, second.value < 0.5 ? 'b' : null];

      const result = retireDrivers(world, seasonOf(world), rng);
      expect(result.retiredDriverIds).toEqual(expected.filter((id) => id !== null));
      expect(result.rng).toEqual(second.rng);
    }
  });

  it("judges skill by the season's race and qualifying pace, averaged, against the grid's", () => {
    const rules = { ...retirement, fromAge: 39, referenceAge: 40, chanceAtReferenceAge: 0.5 };
    const world = worldOf([driver('veteran', 40, 80), driver('rookie', 20, 80)], rules);
    const season = seasonOf(world);
    /* Overall paces 89 and 71, so the veteran is 9 above the average of 80. */
    const raced = {
      ...season,
      ratings: {
        ...season.ratings,
        race: { veteran: 90, rookie: 70 },
        qualifying: { veteran: 88, rookie: 72 },
      },
    };
    const chance = 0.5 / 2 ** (9 / rules.skillHalvingGap);

    for (let seed = 0; seed < 40; seed++) {
      const rng = createRng(seed);
      const draw = nextFloat(rng);
      const result = retireDrivers(world, raced, rng);
      expect(result.retiredDriverIds.includes('veteran')).toBe(draw.value < chance);
      expect(result.rng).toEqual(floats(rng, 2));
    }
  });

  describe('free agents', () => {
    /* A 0.5 chance at 40 for a driver on the grid's average of 80. */
    const halfAndHalf = { ...retirement, fromAge: 39, referenceAge: 40, chanceAtReferenceAge: 0.5 };
    const prospect: Driver = {
      id: 'prospect',
      name: 'prospect',
      nationality: 'Italy',
      birthYear: YEAR - 40,
      prospectSince: YEAR,
      racePace: 80,
      qualifyingPace: 80,
    };
    const world = worldOf([driver('a', 22), driver('b', 22)], halfAndHalf, [
      driver('out', 40),
      prospect,
    ]);

    it('roll after the entered drivers, in world order, retiring after the season they sat out', () => {
      for (let seed = 0; seed < 20; seed++) {
        const rng = createRng(seed);
        const out = nextFloat(floats(rng, 2));
        const result = retireDrivers(world, seasonOf(world), rng);

        expect(result.retiredDriverIds).toEqual(out.value < 0.5 ? ['out'] : []);
        const outAfter = result.world.drivers.find((d) => d.id === 'out');
        expect(outAfter?.retiredAfter).toBe(out.value < 0.5 ? YEAR : undefined);
        expect(outAfter?.retirementReason).toBe(out.value < 0.5 ? 'age' : undefined);
        /* a, b, out and the prospect each draw once. */
        expect(result.rng).toEqual(floats(rng, 4));
      }
    });

    it('judge a free agent by their current overall pace against the grid', () => {
      const fast = worldOf([driver('a', 22), driver('b', 22)], halfAndHalf, [
        driver('out', 40, 89),
      ]);
      /* 9 points above the grid average of 80. */
      const chance = 0.5 / 2 ** (9 / halfAndHalf.skillHalvingGap);

      for (let seed = 0; seed < 40; seed++) {
        const rng = createRng(seed);
        const draw = nextFloat(floats(rng, 2));
        const result = retireDrivers(fast, seasonOf(fast), rng);
        expect(result.retiredDriverIds.includes('out')).toBe(draw.value < chance);
      }
    });

    it('can retire a driver who debuted before the career and never raced in it', () => {
      /* Like a reserve driver from the seed data: debuted, but in no season of the career. */
      const always = { ...halfAndHalf, fromAge: 0, referenceAge: 1, alwaysFromAge: 2 };
      const reserve = { ...driver('reserve', 40), debutYear: YEAR - 10 };
      const withReserve = worldOf([driver('a', 22)], always, [reserve]);
      const result = retireDrivers(withReserve, seasonOf(withReserve), createRng(1));

      expect(result.retiredDriverIds).toEqual(['a', 'reserve']);
      expect(result.world.drivers.find((d) => d.id === 'reserve')).toMatchObject({
        retiredAfter: YEAR,
        retirementReason: 'age',
      });
    });

    it('never retire a prospect, though the prospect still draws', () => {
      const always = { ...halfAndHalf, fromAge: 0, referenceAge: 1, alwaysFromAge: 2 };
      const allOld = worldOf([driver('a', 40)], always, [prospect]);
      const result = retireDrivers(allOld, seasonOf(allOld), createRng(1));

      expect(result.retiredDriverIds).toEqual(['a']);
      expect(result.world.drivers.find((d) => d.id === 'prospect')).toEqual(prospect);
      expect(result.rng).toEqual(floats(createRng(1), 2));
    });
  });
});
