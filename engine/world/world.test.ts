import { describe, expect, it } from 'vitest';
import { driverIdFor, isProspect } from '../driver';
import { standardDeviation } from '../shared';
import { loadSeedWorld } from './seed';
import { worldSchema, type World } from './world';

const world = loadSeedWorld();

describe('seed world', () => {
  it('has 11 teams, 23 drivers and 23 circuits', () => {
    expect(world.teams).toHaveLength(11);
    expect(world.drivers).toHaveLength(23);
    expect(world.circuits).toHaveLength(23);
  });

  it('puts every driver but the prospects on the grid, two per team', () => {
    expect(world.entries.map((e) => e.driverId).sort()).toEqual(
      world.drivers
        .filter((d) => !isProspect(d))
        .map((d) => d.id)
        .sort(),
    );
    for (const team of world.teams) {
      expect(world.entries.filter((e) => e.teamId === team.id)).toHaveLength(2);
    }
  });
});

describe('seed prospects', () => {
  it('has Rafael Câmara waiting in the pool since 2026', () => {
    const prospects = world.drivers.filter((d) => isProspect(d));
    expect(prospects.map((d) => d.id)).toEqual(['rafael-camara']);
    expect(prospects[0]?.prospectSince).toBe(2026);
  });
});

describe('seed contracts', () => {
  it('runs every contract to at least 2026, as known at the end of 2026', () => {
    const until = new Map(world.entries.map((e) => [e.driverId, e.contractUntil]));
    expect(Math.min(...until.values())).toBe(2026);
    expect(until.get('esteban-ocon')).toBe(2026);
    expect(until.get('george-russell')).toBe(2027);
    expect(until.get('sergio-perez')).toBe(2029);
    expect(until.get('lando-norris')).toBe(2030);
  });
});

describe('seed names', () => {
  it('has 10 nationalities with 30 first names and 30 surnames each, none repeated', () => {
    expect(world.nationalities).toHaveLength(10);
    for (const { firstNames, surnames } of world.nationalities) {
      expect(new Set(firstNames).size).toBe(30);
      expect(new Set(surnames).size).toBe(30);
    }
  });

  it('turns every name into a valid driver id', () => {
    for (const { firstNames, surnames } of world.nationalities) {
      for (const name of [...firstNames, ...surnames]) {
        expect(driverIdFor(name, new Set())).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      }
    }
  });
});

describe('seed balance', () => {
  /*
   * Share of the pace differences across the grid that comes from the car. The car should
   * dominate, without making driver skill irrelevant.
   */
  it('makes the car matter more than the driver', () => {
    const variance = (values: number[]) => standardDeviation(values) ** 2;
    const { car, driver } = world.balance.weights;
    const carPart = variance(
      world.entries.map((e) => car * (world.teams.find((t) => t.id === e.teamId)?.carRating ?? 0)),
    );
    const driverPart = variance(
      world.entries.map(
        (e) => driver * (world.drivers.find((d) => d.id === e.driverId)?.racePace ?? 0),
      ),
    );

    const share = carPart / (carPart + driverPart);
    expect(share).toBeGreaterThan(0.5);
    expect(share).toBeLessThan(0.95);
  });
});

describe('worldSchema', () => {
  const [team] = world.teams;
  const [driver] = world.drivers;
  const [circuit] = world.circuits;
  const [entry] = world.entries;
  if (!team || !driver || !circuit || !entry) throw new Error('Seed world is empty');

  it('lets a retired driver keep a seat until the winter, on a contract ending with their last season', () => {
    const retired = {
      ...world,
      drivers: world.drivers.map((d) =>
        d.id === entry.driverId ? { ...d, retiredAfter: 2026, retirementReason: 'voluntary' } : d,
      ),
      entries: [{ ...entry, contractUntil: 2026 }, ...world.entries.slice(1)],
    };

    expect(worldSchema.safeParse(retired).success).toBe(true);
  });

  it.each<[string, Partial<World>]>([
    ['a duplicate team id', { teams: [...world.teams, team] }],
    ['a duplicate driver id', { drivers: [...world.drivers, driver] }],
    ['a duplicate circuit id', { circuits: [...world.circuits, circuit] }],
    ['a driver entered twice', { entries: [...world.entries, entry] }],
    ['an unknown driver', { entries: [{ ...entry, driverId: 'nobody' }] }],
    ['an unknown team', { entries: [{ ...entry, teamId: 'nowhere' }] }],
    [
      'weights not adding up to 1',
      { balance: { ...world.balance, weights: { car: 0.6, driver: 0.6 } } },
    ],
    ['a points table that rises', { points: { race: [10, 12] } }],
    [
      'a retired driver on the grid with a contract past their last season',
      {
        drivers: world.drivers.map((d) =>
          d.id === entry.driverId ? { ...d, retiredAfter: 2026, retirementReason: 'age' } : d,
        ),
        entries: [{ ...entry, contractUntil: 2027 }, ...world.entries.slice(1)],
      },
    ],
    [
      'a retirement reference age before fromAge',
      {
        balance: {
          ...world.balance,
          retirement: { ...world.balance.retirement, fromAge: 40, referenceAge: 38 },
        },
      },
    ],
    [
      'always retiring before the retirement reference age',
      {
        balance: {
          ...world.balance,
          retirement: { ...world.balance.retirement, alwaysFromAge: 45, referenceAge: 49 },
        },
      },
    ],
    [
      'rookies arriving younger than their youngest age',
      {
        balance: {
          ...world.balance,
          rookies: { ...world.balance.rookies, youngestAge: 22, oldestAge: 21 },
        },
      },
    ],
    [
      'a minimum car rating above the new regulations cap',
      {
        balance: {
          ...world.balance,
          development: {
            ...world.balance.development,
            minCarRating: 96,
            newRegulationsMaxRating: 95,
          },
        },
      },
    ],
    ['no nationalities for rookies', { nationalities: [] }],
    [
      'a prospect on the grid',
      {
        drivers: world.drivers.map((d) =>
          d.id === entry.driverId ? { ...d, debutYear: undefined, prospectSince: 2026 } : d,
        ),
      },
    ],
  ])('rejects %s', (_label, override) => {
    expect(worldSchema.safeParse({ ...world, ...override }).success).toBe(false);
  });

  it('rejects a seat without a contract', () => {
    const entries = world.entries.map(({ driverId, teamId }) => ({ driverId, teamId }));
    expect(worldSchema.safeParse({ ...world, entries }).success).toBe(false);
  });
});
