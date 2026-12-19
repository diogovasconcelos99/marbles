/*
 * Whole careers on the seed world, through the real engine: seasons, winters, saves and the
 * player's choices working together. The unit tests in engine/gameState.test.ts mock the modules
 * these runs go through, so this file is where they are checked as one game.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  advanceRace,
  advanceToSeasonEnd,
  careerSeason,
  careerSeasons,
  createGameState,
  deserializeGameState,
  MAX_SAVE_LENGTH,
  retirePlayer,
  runOffSeason,
  SCHEMA_VERSION,
  serializeGameState,
  simulateSeasons,
  startCareer,
  startNextSeason,
  upcomingPlayerMarket,
  upcomingRaceWeekend,
  type GameState,
} from '../engine/career';
import { isActive, isProspect, type Driver } from '../engine/driver';
import { bestCarOffer, SIT_OUT, type Seat } from '../engine/market';
import { aiStrategies, createRace, type Strategy } from '../engine/racing';
import { isSeasonComplete } from '../engine/season';
import { nextFloat } from '../engine/shared';
import type { Balance, World } from '../engine/world';
import { loadSeedWorld } from '../engine/world';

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

  it('rejects a save whose team is renamed to an id every object has, with its car removed', () => {
    /*
     * A hand-edited save: once renamed to `constructor`, the team's missing car ratings would be
     * found on Object.prototype, and its pace would silently become NaN in every race.
     */
    const state = start(1);
    const renamedTeamId = state.career?.season.entries[0]?.teamId;
    expect(renamedTeamId).toBeDefined();
    const tampered = JSON.parse(
      serializeGameState(state).replaceAll(`"${renamedTeamId}"`, '"constructor"'),
    );
    delete tampered.career.season.ratings.cars.constructor;

    expect(() => reload(tampered)).toThrow();
  });

  it('refuses a save longer than the limit before parsing it', () => {
    const parseSpy = vi.spyOn(JSON, 'parse');
    const tooLongSave = ' '.repeat(MAX_SAVE_LENGTH + 1);

    expect(() => deserializeGameState(tooLongSave)).toThrow(RangeError);
    expect(parseSpy).not.toHaveBeenCalled();
    parseSpy.mockRestore();
  });

  it('still reads a save of exactly the limit, padded with whitespace', () => {
    const json = serializeGameState(createGameState(1));
    const saveAtTheLimit = json.padEnd(MAX_SAVE_LENGTH, ' ');

    expect(deserializeGameState(saveAtTheLimit)).toEqual(createGameState(1));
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
      'a player outside the world',
      corrupt(() => ({ playerDriverId: 'nobody' })),
      'The player is not a driver of the world',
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

describe("the player's race strategy", () => {
  /* Max Verstappen's career three races in, so the next weekend is a mid-season one. */
  const midSeason = advanceRace(advanceRace(advanceRace(start(11))));
  const upcoming = upcomingRaceWeekend(midSeason);
  if (!upcoming) throw new Error('The player is racing the next weekend');
  const { weekend, teamStrategy } = upcoming;
  const playerId = 'max-verstappen';
  const otherPlan = upcoming.options.find(
    ({ strategy }) => JSON.stringify(strategy) !== JSON.stringify(teamStrategy),
  )?.strategy;
  if (!otherPlan) throw new Error('Some option differs from the team plan');

  it("plays out exactly as an AI-only race when the player keeps their car's own plan", () => {
    expect(advanceRace(midSeason, teamStrategy)).toEqual(advanceRace(midSeason));
  });

  it('runs the race on the grid worked out ahead, and moves the career on by one draw whatever the plan', () => {
    const planned = advanceRace(midSeason, otherPlan);

    expect(upcomingRaceWeekend(midSeason)).toEqual(upcoming);
    expect(planned.career?.season.results.at(-1)?.grid).toEqual(weekend.grid);
    expect(planned.rng).toEqual(advanceRace(midSeason).rng);
  });

  it("changes no other car's strategy, race pace or failure chance", () => {
    const { world: careerWorld, season } = midSeason.career ?? {};
    if (!careerWorld || !season) throw new Error('The career has started');
    const raceOn = (strategy: Strategy) => {
      const strategies = aiStrategies({ ...weekend, balance: careerWorld.balance });
      return createRace({
        ...weekend,
        strategies: { ...strategies, [playerId]: strategy },
        balance: careerWorld.balance,
        form: season.form,
        ratings: season.ratings,
      });
    };
    const others = (strategy: Strategy) =>
      raceOn(strategy).cars.filter((car) => car.entry.driverId !== playerId);

    expect(others(otherPlan)).toEqual(others(teamStrategy));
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

  describe('when every driver retires', () => {
    const before = finishSeason(startIn(withRetirement(EVERYONE_RETIRES), 5));
    const after = startNextSeason(before).career;
    if (!after) throw new Error('Expected a career');
    /* A prospect never retires before their debut, so only the drivers who have raced retire. */
    const retirees = world.drivers.filter((driver) => !isProspect(driver));

    it('marks everyone retired after the season, unaged, the player included', () => {
      expect(after.playerDriverId).toBe('max-verstappen');
      expect(after.season.entries.some((e) => e.driverId === 'max-verstappen')).toBe(false);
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
      const rookieIds = after.season.entries.map((e) => e.driverId);
      expect(rookieIds).toHaveLength(world.entries.length);
      for (const id of rookieIds) {
        expect(after.world.drivers.find((d) => d.id === id)?.debutYear).toBe(2027);
      }
    });

    it('rates and rolls form only for the drivers on the new grid', () => {
      const entered = after.season.entries.map((e) => e.driverId).sort();
      expect(Object.keys(after.season.ratings.race).sort()).toEqual(entered);
      expect(Object.keys(after.season.form.drivers).sort()).toEqual(entered);
    });

    it('plays on without the player on the grid', () => {
      const played = advanceToSeasonEnd(startNextSeason(before)).career;
      expect(played && isSeasonComplete(played.season)).toBe(true);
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

describe('free agent paces', () => {
  it('records, every season, the paces each active driver without a seat had that season', () => {
    let state = advanceToSeasonEnd(start(11));
    let checked = 0;
    for (let i = 0; i < 15; i++) {
      state = advanceToSeasonEnd(startNextSeason(state));
      if (!state.career) throw new Error('No career');
      const { world, season } = state.career;
      const seated = new Set(season.entries.map((entry) => entry.driverId));

      for (const driver of world.drivers.filter((d) => isActive(d) && !seated.has(d.id))) {
        expect(season.ratings.freeAgents?.[driver.id]).toEqual({
          race: driver.racePace,
          qualifying: driver.qualifyingPace,
        });
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe('retirePlayer', () => {
  const finished = finishSeason(startIn(withRetirement(NOBODY_RETIRES), 5));
  const retired = retirePlayer(finished);
  const playerIn = (state: GameState) =>
    state.career?.world.drivers.find((d) => d.id === 'max-verstappen');

  it('retires the player by choice after the finished season, and changes nothing else', () => {
    expect(playerIn(retired)).toMatchObject({ retiredAfter: 2026, retirementReason: 'voluntary' });
    expect(retired.rng).toEqual(finished.rng);
    expect(retired.career?.season).toBe(finished.career?.season);
    expect(retired.career?.world.drivers.filter((d) => d.id !== 'max-verstappen')).toEqual(
      finished.career?.world.drivers.filter((d) => d.id !== 'max-verstappen'),
    );
  });

  it('voids the contract, cutting it to end with the finished season', () => {
    const seatOf = (state: GameState) =>
      state.career?.world.entries.find((e) => e.driverId === 'max-verstappen');

    expect(seatOf(finished)?.contractUntil).toBe(2030);
    expect(seatOf(retired)).toEqual({ ...seatOf(finished), contractUntil: 2026 });
  });

  it('only retires the player once the season is complete, and only once', () => {
    expect(() => retirePlayer(start(5))).toThrow('The season is not complete yet');
    expect(() => retirePlayer(retired)).toThrow('The player has already retired');
    expect(() => retirePlayer(createGameState(5))).toThrow('No career has been started');
  });

  it('gives the seat to someone else over the winter', () => {
    const seat = world.entries.find((e) => e.driverId === 'max-verstappen');
    if (!seat) throw new Error('Expected the player on the grid');

    const next = startNextSeason(retired).career;
    expect(next?.season.entries.some((e) => e.driverId === 'max-verstappen')).toBe(false);
    expect(next?.season.entries.filter((e) => e.teamId === seat.teamId)).toHaveLength(2);
    expect(next?.world.drivers.find((d) => d.id === 'max-verstappen')).toMatchObject({
      retiredAfter: 2026,
      retirementReason: 'voluntary',
    });
  });

  it('keeps a valid save, before and after the winter', () => {
    expect(reload(retired)).toEqual(retired);
    const next = startNextSeason(retired);
    expect(reload(next)).toEqual(next);
  });
});

describe('player contracts', () => {
  /* The player's contract ends with the first season. */
  const expiring: World = {
    ...withRetirement(NOBODY_RETIRES),
    entries: world.entries.map((seat) =>
      seat.driverId === 'max-verstappen' ? { ...seat, contractUntil: 2026 } : seat,
    ),
  };
  const finished = finishSeason(startIn(expiring, 5));
  const offers = upcomingPlayerMarket(finished)?.offers ?? [];
  const teamOf = (state: GameState) =>
    state.career?.season.entries.find((e) => e.driverId === 'max-verstappen')?.teamId;

  it('hands the offers to the choice, and reports them', () => {
    expect(offers.length).toBeGreaterThan(0);
    const choose = vi.fn(() => SIT_OUT);
    const { offSeason } = runOffSeason(finished, choose);

    expect(choose).toHaveBeenCalledExactlyOnceWith(offers);
    expect(offSeason.playerMarket).toEqual({ offers, lastChance: false });
  });

  it('makes the same offers whatever the player chooses', () => {
    for (const { teamId } of offers) {
      const choose = vi.fn(() => ({ kind: 'sign' as const, teamId }));
      runOffSeason(finished, choose);
      expect(choose).toHaveBeenCalledWith(offers);
    }
  });

  it('starts the new season at the team the player signed for', () => {
    for (const { teamId, contractUntil } of offers) {
      const next = startNextSeason(finished, () => ({ kind: 'sign', teamId }));
      expect(teamOf(next)).toBe(teamId);
      expect(next.career?.world.entries).toContainEqual({
        driverId: 'max-verstappen',
        teamId,
        contractUntil,
      });
    }
  });

  it('leaves the player without a seat when they sit out, in a valid save', () => {
    const next = startNextSeason(finished, () => SIT_OUT);

    expect(teamOf(next)).toBeUndefined();
    expect(reload(next)).toEqual(next);
  });

  it('signs the offer from the best car by default, as simulations do', () => {
    const best = bestCarOffer(offers);
    expect(best.kind).toBe('sign');
    expect(teamOf(startNextSeason(finished))).toBe(best.kind === 'sign' && best.teamId);
  });

  it('makes no offers while the contract runs on, or once the player has retired', () => {
    const choose = vi.fn(() => SIT_OUT);
    const underContract = finishSeason(start(5));

    expect(upcomingPlayerMarket(underContract)).toBeUndefined();
    expect(upcomingPlayerMarket(retirePlayer(finished))).toBeUndefined();
    runOffSeason(underContract, choose);
    expect(choose).not.toHaveBeenCalled();
  });
});
