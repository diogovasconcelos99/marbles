import { describe, expect, it } from 'vitest';
import type { Driver } from './domain';
import { retireDrivers, retirementChance } from './retirement';
import { createRng, nextFloat, type Rng } from './rng';
import { createSeason } from './season';
import { loadSeedWorld } from './seed';
import type { Balance, World } from './world';

const seedWorld = loadSeedWorld();
const { retirement } = seedWorld.balance;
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
  /** A seed-world grid of these drivers, two per team, with these retirement rules. */
  const worldOf = (
    drivers: readonly Driver[],
    rules: Balance['retirement'] = retirement,
    freeAgents: readonly Driver[] = [],
  ): World => {
    const teamIds = seedWorld.teams.map((t) => t.id);
    return {
      ...seedWorld,
      balance: { ...seedWorld.balance, retirement: rules },
      drivers: [...drivers, ...freeAgents],
      entries: drivers.map((d, i) => ({
        driverId: d.id,
        teamId: teamIds[Math.floor(i / 2)] ?? '',
        contractUntil: YEAR,
      })),
    };
  };
  const NEVER_RACED = new Map<string, number>();
  const seasonOf = (world: World) => createSeason(world, YEAR, createRng(1)).season;
  const floats = (rng: Rng, count: number) => {
    let next = rng;
    for (let i = 0; i < count; i++) next = nextFloat(next).rng;
    return next;
  };

  it('retires drivers past alwaysFromAge and keeps young ones, marking the season', () => {
    const world = worldOf([driver('old', 55), driver('young', 22), driver('player', 22)]);

    const result = retireDrivers(world, seasonOf(world), 'player', createRng(3), NEVER_RACED);

    expect(result.retiredDriverIds).toEqual(['old']);
    expect(result.world.drivers).toEqual([
      { ...driver('old', 55), retiredAfter: YEAR, retirementReason: 'age' },
      driver('young', 22),
      driver('player', 22),
    ]);
  });

  it('never retires the player at random', () => {
    const world = worldOf([driver('player', 60), driver('rival', 22)]);

    expect(
      retireDrivers(world, seasonOf(world), 'player', createRng(3), NEVER_RACED).retiredDriverIds,
    ).toEqual([]);
  });

  it('draws once for every entered AI driver, in entry order, against their chance', () => {
    /* A 0.5 chance at 40 for a driver on the grid's average. */
    const halfAndHalf = { ...retirement, fromAge: 39, referenceAge: 40, chanceAtReferenceAge: 0.5 };
    const world = worldOf([driver('a', 40), driver('player', 40), driver('b', 40)], halfAndHalf);

    for (let seed = 0; seed < 20; seed++) {
      const rng = createRng(seed);
      const first = nextFloat(rng);
      const second = nextFloat(first.rng);
      const expected = [first.value < 0.5 ? 'a' : null, second.value < 0.5 ? 'b' : null];

      const result = retireDrivers(world, seasonOf(world), 'player', rng, NEVER_RACED);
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
      const result = retireDrivers(world, raced, 'nobody', rng, NEVER_RACED);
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
    const world = worldOf([driver('a', 22), driver('player', 22)], halfAndHalf, [
      driver('out', 40),
      prospect,
    ]);
    const lastSeasonRaced = new Map([['out', YEAR - 2]]);

    it('roll after the entered drivers, in world order, retiring after the season they sat out', () => {
      for (let seed = 0; seed < 20; seed++) {
        const rng = createRng(seed);
        const entered = nextFloat(rng);
        const out = nextFloat(entered.rng);
        const result = retireDrivers(world, seasonOf(world), 'player', rng, lastSeasonRaced);

        expect(result.retiredDriverIds).toEqual(out.value < 0.5 ? ['out'] : []);
        const outAfter = result.world.drivers.find((d) => d.id === 'out');
        expect(outAfter?.retiredAfter).toBe(out.value < 0.5 ? YEAR : undefined);
        expect(outAfter?.retirementReason).toBe(out.value < 0.5 ? 'age' : undefined);
        /* a, out and the prospect draw; the player does not. */
        expect(result.rng).toEqual(floats(rng, 3));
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
        const result = retireDrivers(fast, seasonOf(fast), 'nobody', rng, lastSeasonRaced);
        expect(result.retiredDriverIds.includes('out')).toBe(draw.value < chance);
      }
    });

    it('never retire a prospect who has never raced, though the prospect still draws', () => {
      const always = { ...halfAndHalf, fromAge: 0, referenceAge: 1, alwaysFromAge: 2 };
      const allOld = worldOf([driver('a', 40)], always, [prospect]);
      const result = retireDrivers(allOld, seasonOf(allOld), 'nobody', createRng(1), NEVER_RACED);

      expect(result.retiredDriverIds).toEqual(['a']);
      expect(result.world.drivers.find((d) => d.id === 'prospect')).toEqual(prospect);
      expect(result.rng).toEqual(floats(createRng(1), 2));
    });
  });
});
