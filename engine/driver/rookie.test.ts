import { describe, expect, it } from 'vitest';
import { createRng } from '../shared';
import { fakeWorld } from '../testing/fakeWorld';
import type { Balance, World } from '../world';
import { arrivalAgeOdds, createProspect, driverIdFor } from './rookie';
import type { Nationality } from './schema';

const baseWorld = fakeWorld;
const YEAR = 2030;

/** The fake world with these rookie rules and names. */
const worldWith = (
  rookies: Partial<Balance['rookies']>,
  nationalities: readonly Nationality[] = baseWorld.nationalities,
): World => ({
  ...baseWorld,
  balance: { ...baseWorld.balance, rookies: { ...baseWorld.balance.rookies, ...rookies } },
  nationalities,
});
const ONE_NAME: Nationality = {
  nationality: 'Italy',
  weight: 1,
  firstNames: ['Nicolò'],
  surnames: ['De Luca'],
};
const EXACT = { racePaceSpread: 0, qualifyingPaceOffset: 0 };

describe('driverIdFor', () => {
  it('makes a kebab-case id without accents or punctuation', () => {
    expect(driverIdFor('Nicolò De Luca', new Set())).toBe('nicolo-de-luca');
    expect(driverIdFor("Liam O'Brien", new Set())).toBe('liam-o-brien');
    expect(driverIdFor('Mats van den Berg', new Set())).toBe('mats-van-den-berg');
  });

  it('adds the first free number when the id is taken', () => {
    expect(driverIdFor('Jack Ward', new Set(['jack-ward']))).toBe('jack-ward-2');
    expect(driverIdFor('Jack Ward', new Set(['jack-ward', 'jack-ward-2']))).toBe('jack-ward-3');
  });

  it('refuses a name with no letters or digits', () => {
    expect(() => driverIdFor('—', new Set())).toThrow(RangeError);
  });
});

describe('arrivalAgeOdds', () => {
  const rookies = {
    ...baseWorld.balance.rookies,
    youngestAge: 18,
    oldestAge: 21,
    oldestAgeOdds: 2.5,
  };

  it('rises in a straight line from 1 at the youngest age to oldestAgeOdds at the oldest', () => {
    expect([18, 19, 20, 21].map((age) => arrivalAgeOdds(rookies, age))).toEqual([1, 1.5, 2, 2.5]);
  });

  it('is 0 outside the range, and 1 when the range is a single age', () => {
    expect(arrivalAgeOdds(rookies, 17)).toBe(0);
    expect(arrivalAgeOdds(rookies, 22)).toBe(0);
    expect(arrivalAgeOdds({ ...rookies, oldestAge: 18 }, 18)).toBe(1);
  });
});

describe('createProspect', () => {
  it('waits for this year as a prospect, at an arrival age, with the average race pace when nothing varies', () => {
    const world = worldWith({ ...EXACT, youngestAge: 19, oldestAge: 19 }, [ONE_NAME]);

    const { driver } = createProspect(world, YEAR, new Set(), createRng(1));

    expect(driver).toEqual({
      id: 'nicolo-de-luca',
      name: 'Nicolò De Luca',
      nationality: 'Italy',
      birthYear: YEAR - 19,
      prospectSince: YEAR,
      racePace: world.balance.rookies.racePaceAverage,
      qualifyingPace: world.balance.rookies.racePaceAverage,
    });
  });

  it('arrives at every age in the range, with the same race pace at any age', () => {
    const world = worldWith(EXACT);
    const { youngestAge, oldestAge, racePaceAverage } = world.balance.rookies;

    const arrivalAges = new Set<number>();
    for (let seed = 0; seed < 100; seed++) {
      const { driver } = createProspect(world, YEAR, new Set(), createRng(seed));
      arrivalAges.add(YEAR - driver.birthYear);
      expect(driver.racePace).toBe(racePaceAverage);
    }
    expect([...arrivalAges].sort()).toEqual(
      Array.from({ length: oldestAge - youngestAge + 1 }, (_, i) => youngestAge + i),
    );
  });

  it('keeps qualifying pace within qualifyingPaceOffset of race pace, on both sides', () => {
    const world = worldWith({ qualifyingPaceOffset: 3 });
    const offsets: number[] = [];
    for (let seed = 0; seed < 200; seed++) {
      const { driver } = createProspect(world, YEAR, new Set(), createRng(seed));
      offsets.push(driver.qualifyingPace - driver.racePace);
    }

    expect(Math.max(...offsets.map(Math.abs))).toBeLessThanOrEqual(3);
    expect(Math.min(...offsets)).toBeLessThan(-2);
    expect(Math.max(...offsets)).toBeGreaterThan(2);
  });

  it.each([99, 0])('keeps paces within the rating range, around %s', (racePaceAverage) => {
    const world = worldWith({ racePaceAverage, racePaceSpread: 20, qualifyingPaceOffset: 3 });

    for (let seed = 0; seed < 50; seed++) {
      const { driver } = createProspect(world, YEAR, new Set(), createRng(seed));
      for (const pace of [driver.racePace, driver.qualifyingPace]) {
        expect(pace).toBeGreaterThanOrEqual(0);
        expect(pace).toBeLessThanOrEqual(99);
      }
    }
  });

  it('caps race pace on arrival at maxRacePace, and keeps draws below it as they are', () => {
    const maxRacePace = 85;
    const cappedWorld = worldWith({ racePaceAverage: 85, racePaceSpread: 10, maxRacePace });
    const uncappedWorld = worldWith({ racePaceAverage: 85, racePaceSpread: 10, maxRacePace: 99 });
    let cappedDraws = 0;

    for (let seed = 0; seed < 50; seed++) {
      const { driver: capped } = createProspect(cappedWorld, YEAR, new Set(), createRng(seed));
      const { driver: uncapped } = createProspect(uncappedWorld, YEAR, new Set(), createRng(seed));
      expect(capped.racePace).toBe(Math.min(uncapped.racePace, maxRacePace));
      if (uncapped.racePace > maxRacePace) cappedDraws++;
    }

    expect(cappedDraws).toBeGreaterThan(0);
  });

  it('takes names only from the nationality it picked', () => {
    for (let seed = 0; seed < 50; seed++) {
      const { driver } = createProspect(baseWorld, YEAR, new Set(), createRng(seed));
      const nationality = baseWorld.nationalities.find((n) => n.nationality === driver.nationality);
      const [firstName = '', ...rest] = driver.name.split(' ');
      expect(nationality?.firstNames).toContain(firstName);
      expect(nationality?.surnames).toContain(rest.join(' '));
    }
  });

  it('is reproducible from the same PRNG state', () => {
    expect(createProspect(baseWorld, YEAR, new Set(), createRng(7))).toEqual(
      createProspect(baseWorld, YEAR, new Set(), createRng(7)),
    );
  });
});
