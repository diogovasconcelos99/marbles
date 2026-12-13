import { describe, expect, it } from 'vitest';
import {
  advanceRace,
  advanceToSeasonEnd,
  careerSeason,
  careerSeasons,
  createGameState,
  deserializeGameState,
  serializeGameState,
  SCHEMA_VERSION,
  startCareer,
  simulateSeasons,
  runOffSeason,
  startNextSeason,
  type GameState,
} from './gameState';
import { pacesIn } from './ageing';
import { isActive, type Driver, type Seat } from './domain';
import { nextFloat } from './rng';
import { isSeasonComplete } from './season';
import { loadSeedWorld } from './seed';
import type { Balance, World } from './world';

const world = loadSeedWorld();
const startIn = (careerWorld: World, seed: number) =>
  startCareer(careerWorld, createGameState(seed), 'max-verstappen', 2026);
const start = (seed: number) => startIn(world, seed);

/** The seed world with other retirement rules. */
const withRetirement = (retirement: Balance['retirement']): World => ({
  ...world,
  balance: { ...world.balance, retirement },
});
const NOBODY_RETIRES = {
  fromAge: 97,
  referenceAge: 98,
  chanceAtReferenceAge: 0,
  alwaysFromAge: 99,
  skillHalvingGap: 2,
  maxChance: 1,
};
/* Every AI driver is past alwaysFromAge. */
const EVERYONE_RETIRES = {
  fromAge: 0,
  referenceAge: 1,
  chanceAtReferenceAge: 1,
  alwaysFromAge: 2,
  skillHalvingGap: 2,
  maxChance: 1,
};
const reload = (data: unknown) => deserializeGameState(JSON.stringify(data));

/** Runs every remaining race of the current season. */
const finishSeason = (state: GameState) => {
  let next = state;
  while (next.career && !isSeasonComplete(next.career.season)) next = advanceRace(next);
  return next;
};

describe('GameState', () => {
  it('survives a round trip, including the PRNG position', () => {
    const initial = createGameState(2026);
    const advanced = { ...initial, rng: nextFloat(initial.rng).rng };

    const restored = deserializeGameState(serializeGameState(advanced));

    expect(restored).toEqual(advanced);
    expect(nextFloat(restored.rng)).toEqual(nextFloat(advanced.rng));
  });

  it.each([
    ['an unknown schema version', { schemaVersion: SCHEMA_VERSION + 1 }],
    ['an invalid seed', { seed: -1 }],
    ['an unexpected field', { extra: true }],
  ])('rejects %s', (_label, override) => {
    expect(() => reload({ ...createGameState(1), ...override })).toThrow();
  });

  it('resumes a season mid-way exactly as if it had never been saved', () => {
    const midSeason = advanceRace(start(7));

    const restored = deserializeGameState(serializeGameState(midSeason));

    expect(advanceRace(restored)).toEqual(advanceRace(midSeason));
  });

  it('rejects malformed JSON', () => {
    expect(() => deserializeGameState('{')).toThrow(SyntaxError);
  });
});

describe('career', () => {
  it('records the chosen driver and a season that has not been raced', () => {
    const { career } = start(1);

    expect(career?.playerDriverId).toBe('max-verstappen');
    expect(career?.season.results).toEqual([]);
  });

  it('draws the same season whoever the player is', () => {
    const other = startCareer(world, createGameState(1), 'george-russell', 2026);

    expect(other.career?.season).toEqual(start(1).career?.season);
  });

  it('rejects a driver who is not on the grid', () => {
    expect(() => startCareer(world, createGameState(1), 'nobody', 2026)).toThrow(RangeError);
  });

  it('keeps the data it started with, in the save too', () => {
    const changed = { ...world, balance: { ...world.balance, raceNoise: 99 } };
    const state = startCareer(changed, createGameState(1), 'max-verstappen', 2026);

    expect(deserializeGameState(serializeGameState(state)).career?.world).toEqual(changed);
  });

  it('cannot advance before it starts', () => {
    expect(() => advanceRace(createGameState(1))).toThrow(RangeError);
  });

  const corrupt = (change: (career: NonNullable<GameState['career']>) => object) => {
    const state = start(1);
    if (!state.career) throw new Error('Expected a career');
    return { ...state, career: { ...state.career, ...change(state.career) } };
  };

  it.each([
    [
      'a player outside the season',
      corrupt(() => ({ playerDriverId: 'nobody' })),
      'The player is not entered in the season',
    ],
    [
      'an entrant missing from the world',
      // The first driver and their entry go together, so the world itself stays valid.
      corrupt(({ world: w }) => ({
        world: { ...w, drivers: w.drivers.slice(1), entries: w.entries.slice(1) },
      })),
      'driver or team missing from its world',
    ],
    [
      'a circuit missing from the world',
      corrupt(({ world: w }) => ({ world: { ...w, circuits: w.circuits.slice(1) } })),
      'circuit missing from its world',
    ],
  ])('rejects a save with %s', (_label, data, message) => {
    expect(() => reload(data)).toThrow(message);
  });
});

describe('sim to season end', () => {
  it('gives exactly the same result as running each race in turn', () => {
    const midSeason = advanceRace(advanceRace(start(4)));

    expect(advanceToSeasonEnd(midSeason)).toEqual(finishSeason(midSeason));
    expect(advanceToSeasonEnd(start(4)).career?.season.results).toHaveLength(world.circuits.length);
  });

  it('refuses without a career or once the season is complete', () => {
    expect(() => advanceToSeasonEnd(createGameState(1))).toThrow(RangeError);
    expect(() => advanceToSeasonEnd(finishSeason(start(4)))).toThrow(RangeError);
  });
});

describe('season rollover', () => {
  const finished = finishSeason(start(5));
  const next = startNextSeason(finished);

  it('files the finished season under history and starts the next year unraced', () => {
    expect(next.career?.history).toEqual([finished.career?.season]);
    expect(next.career?.season.year).toBe(2027);
    expect(next.career?.season.results).toEqual([]);
  });

  it('keeps every seat still under contract when nobody retires, and adds the prospects', () => {
    const quiet = startNextSeason(finishSeason(startIn(withRetirement(NOBODY_RETIRES), 5)));
    const identity = (drivers: readonly Driver[] = []) =>
      drivers.map(({ id, name, birthYear }) => ({ id, name, birthYear }));
    const { prospectsPerYear } = world.balance.market;

    expect(quiet.career?.playerDriverId).toBe('max-verstappen');
    expect(identity(quiet.career?.world.drivers.slice(0, world.drivers.length))).toEqual(
      identity(world.drivers),
    );
    expect(quiet.career?.world.drivers).toHaveLength(world.drivers.length + prospectsPerYear);
    world.entries.forEach((seat, index) => {
      if (seat.contractUntil >= 2027) expect(quiet.career?.world.entries[index]).toEqual(seat);
    });
  });

  it('reports what the winter did', () => {
    const { state, offSeason } = runOffSeason(finished);
    const before = finished.career;
    const after = state.career;
    if (!before || !after) throw new Error('Expected a career');
    const driverOf = (id: string) => after.world.drivers.find((d) => d.id === id);
    const entered = new Set(after.season.entries.map((e) => e.driverId));

    expect(state).toEqual(next);
    expect(offSeason.year).toBe(2027);
    const byDriver = (seats: readonly Seat[]) =>
      seats.toSorted((a, b) => a.driverId.localeCompare(b.driverId));
    expect(byDriver(offSeason.signings)).toEqual(
      byDriver(after.world.entries.filter((seat) => !before.world.entries.includes(seat))),
    );
    expect(offSeason.rookieIds.toSorted()).toEqual(
      after.world.drivers
        .filter((d) => d.debutYear === 2027)
        .map((d) => d.id)
        .toSorted(),
    );
    expect(offSeason.freeAgentIds).toEqual(
      after.world.drivers
        .filter((d) => d.retiredAfter === undefined && !entered.has(d.id))
        .map((d) => d.id),
    );
    for (const id of [...offSeason.retiredDriverIds, ...offSeason.seatlessRetiredDriverIds]) {
      expect(driverOf(id)?.retiredAfter).toBeDefined();
    }
  });

  it('refuses a career whose world has a contract that ended before the season', () => {
    const career = finished.career;
    if (!career) throw new Error('Expected a career');
    const [first, ...rest] = career.world.entries;
    if (!first) throw new Error('Expected a seat');
    const expired = {
      ...finished,
      career: {
        ...career,
        world: { ...career.world, entries: [{ ...first, contractUntil: 2025 }, ...rest] },
      },
    };
    expect(() => reload(expired)).toThrow();
  });

  it('ages the drivers, and the new season is raced with the new skills', () => {
    const before = finished.career?.world.drivers.map((d) => d.racePace);
    const after = next.career?.world.drivers.map((d) => d.racePace);

    expect(after).not.toEqual(before);
    for (const { driverId } of next.career?.season.entries ?? []) {
      const driver = next.career?.world.drivers.find((d) => d.id === driverId);
      expect(next.career?.season.ratings.race[driverId]).toBe(driver?.racePace);
    }
  });

  describe('when every AI driver retires', () => {
    const before = finishSeason(startIn(withRetirement(EVERYONE_RETIRES), 5));
    const after = startNextSeason(before).career;
    if (!after) throw new Error('Expected a career');
    const retirees = world.drivers.filter((d) => d.id !== 'max-verstappen');

    it('keeps the player and marks everyone else retired after the season, unaged', () => {
      expect(after.season.entries.some((e) => e.driverId === 'max-verstappen')).toBe(true);
      for (const retiree of retirees) {
        expect(after.world.drivers.find((d) => d.id === retiree.id)).toEqual({
          ...retiree,
          retiredAfter: 2026,
          retirementReason: 'age',
        });
      }
    });

    it('gives each seat to a rookie debuting at the same team', () => {
      expect(after.season.entries.map((e) => e.teamId)).toEqual(world.entries.map((e) => e.teamId));
      const rookieIds = after.season.entries
        .map((e) => e.driverId)
        .filter((id) => id !== 'max-verstappen');
      expect(rookieIds).toHaveLength(retirees.length);
      for (const id of rookieIds) {
        expect(after.world.drivers.find((d) => d.id === id)?.debutYear).toBe(2027);
      }
    });

    it('rates and rolls form only for the drivers on the new grid', () => {
      const entered = after.season.entries.map((e) => e.driverId).sort();
      expect(Object.keys(after.season.ratings.race).sort()).toEqual(entered);
      expect(Object.keys(after.season.form.drivers).sort()).toEqual(entered);
    });

    it('survives a save round trip', () => {
      const saved = startNextSeason(before);
      expect(reload(saved)).toEqual(saved);
    });
  });

  it('develops the cars, and the new season is raced with the new ratings', () => {
    const before = finished.career?.world.teams.map((t) => t.carRating);
    const after = next.career?.world.teams.map((t) => t.carRating);

    expect(after).not.toEqual(before);
    for (const team of next.career?.world.teams ?? []) {
      expect(next.career?.season.ratings.cars[team.id]?.carRating).toBe(team.carRating);
    }
    // The finished season keeps the ratings it was raced with.
    expect(next.career?.history[0]?.ratings).toEqual(finished.career?.season.ratings);
  });

  it('rolls new form for the new season', () => {
    expect(next.career?.season.form).not.toEqual(finished.career?.season.form);
  });

  it('chains ten seasons deterministically, through saves', () => {
    const play = (viaSaves: boolean) => {
      let state = start(9);
      for (let year = 0; year < 10; year++) {
        state = finishSeason(state);
        if (viaSaves) state = deserializeGameState(serializeGameState(state));
        if (year < 9) state = startNextSeason(state);
      }
      return state;
    };

    const career = play(false).career;
    expect(career?.history.map((season) => season.year)).toEqual([
      2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034,
    ]);
    expect(career?.season.year).toBe(2035);
    expect(play(true)).toEqual(play(false));
  });

  it('refuses to start a new season before the current one is complete', () => {
    expect(() => startNextSeason(advanceRace(start(5)))).toThrow(RangeError);
    expect(() => startNextSeason(createGameState(1))).toThrow(RangeError);
  });

  const withHistory = (change: (career: NonNullable<GameState['career']>) => object) => {
    if (!next.career) throw new Error('Expected a career');
    return { ...next, career: { ...next.career, ...change(next.career) } };
  };

  it.each([
    [
      'an unfinished past season',
      withHistory(({ history }) => ({ history: history.map((s) => ({ ...s, results: [] })) })),
      'A past season is not complete',
    ],
    [
      'a gap between past seasons and the current one',
      withHistory(({ history }) => ({ history: history.map((s) => ({ ...s, year: 2020 })) })),
      'consecutive years',
    ],
  ])('rejects a save with %s', (_label, data, message) => {
    expect(() => reload(data)).toThrow(message);
  });
});

describe('career seasons', () => {
  const career = startNextSeason(finishSeason(start(6))).career;
  if (!career) throw new Error('Expected a career');

  it('lists the past seasons, then the current one', () => {
    expect(careerSeasons(career).map((s) => s.year)).toEqual([2026, 2027]);
  });

  it('finds a season by year, past or current', () => {
    expect(careerSeason(career, 2026)).toBe(career.history[0]);
    expect(careerSeason(career, 2027)).toBe(career.season);
    expect(careerSeason(career, 2025)).toBeUndefined();
  });
});

describe('simulateSeasons', () => {
  it('completes the next seasons, counting an unfinished one as the first', () => {
    const fromMidSeason = simulateSeasons(advanceRace(start(2)), 3).career;
    const fromFinished = simulateSeasons(finishSeason(start(2)), 3).career;

    expect(fromMidSeason?.history.map((s) => s.year)).toEqual([2026, 2027]);
    expect(fromMidSeason?.season.year).toBe(2028);
    expect(fromFinished?.season.year).toBe(2029);
    expect(fromFinished && isSeasonComplete(fromFinished.season)).toBe(true);
  });

  it('matches playing the same seasons one race at a time', () => {
    const stepped = startNextSeason(finishSeason(start(2)));

    expect(simulateSeasons(start(2), 2)).toEqual(finishSeason(stepped));
  });

  it('refuses a bad count or no career', () => {
    expect(() => simulateSeasons(start(2), 0)).toThrow(RangeError);
    expect(() => simulateSeasons(createGameState(1), 1)).toThrow(RangeError);
  });
});

describe('paces in past seasons', () => {
  it("gives every active driver's paces in every season, raced or not, recorded or not", () => {
    /* Each season's paces as the world held them, to compare against. */
    let state = advanceToSeasonEnd(start(11));
    const actual = new Map<string, { race: number; qualifying: number }>();
    const careerOf = (current: GameState) => {
      if (!current.career) throw new Error('No career');
      return current.career;
    };
    const snapshot = (current: GameState) => {
      const { world, season } = careerOf(current);
      for (const d of world.drivers.filter(isActive)) {
        actual.set(`${d.id}@${season.year}`, { race: d.racePace, qualifying: d.qualifyingPace });
      }
    };
    snapshot(state);
    for (let i = 0; i < 15; i++) {
      state = advanceToSeasonEnd(startNextSeason(state));
      snapshot(state);
    }

    const career = careerOf(state);
    const seasons = careerSeasons(career);
    let checked = 0;
    for (const [key, pace] of actual) {
      const [id, yearText] = key.split('@') as [string, string];
      const driver = career.world.drivers.find((d) => d.id === id);
      if (!driver) continue; /* a prospect removed unsigned */
      const year = Number(yearText);
      const paces = pacesIn(career.world.balance.ageing, driver, seasons, year);
      /* The same again as an older save would hold it, with only the drivers on the grid. */
      const unrecorded = seasons.map((season) => ({
        ...season,
        ratings: { ...season.ratings, freeAgents: undefined },
      }));
      const worked = pacesIn(career.world.balance.ageing, driver, unrecorded, year);
      expect(worked.race).toBeCloseTo(pace.race, 9);
      expect(worked.qualifying).toBeCloseTo(pace.qualifying, 9);
      expect(paces.race).toBeCloseTo(pace.race, 9);
      expect(paces.qualifying).toBeCloseTo(pace.qualifying, 9);
      checked++;
    }
    expect(checked).toBeGreaterThan(300);
  });
});
