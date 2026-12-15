import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ageIn, projectedOverallPace } from './ageing';
import { overallPace, type Driver, type Seat } from './domain';
import {
  bestCarOffer,
  candidateScore,
  contractYears,
  expectedContractYears,
  ratedPace,
  runMarket,
  seatlessWintersLeft,
  SIT_OUT,
  type ContractOffer,
} from './market';
import { createRng, nextGaussian, type Rng } from './rng';
import { createProspect } from './rookies';
import { fakeWorld } from './testing/fakeWorld';
import type { Balance, World } from './world';

/*
 * Ageing and rookie generation are mocked: these tests cover the market's rules (who opens, who
 * ranks where, who signs for how long), not the ageing curve or how prospects are drawn
 * (ageing.test.ts and rookies.test.ts do that). By default a driver's age is the usual rule, no
 * projection changes anyone's pace, and each new prospect is a plain 19-year-old rated 75.
 */
vi.mock('./ageing');
vi.mock('./rookies');

beforeEach(() => {
  vi.mocked(ageIn).mockImplementation((driver, year) => year - driver.birthYear);
  vi.mocked(projectedOverallPace).mockImplementation((_ageing, driver) => overallPace(driver));
  vi.mocked(createProspect).mockImplementation((_world, year, takenIds, rng) => {
    let number = 1;
    while (takenIds.has(`new-${number}`)) number++;
    const id = `new-${number}`;
    return {
      driver: {
        id,
        name: id,
        nationality: 'Italy',
        birthYear: year - 19,
        prospectSince: year,
        racePace: 75,
        qualifyingPace: 75,
      },
      rng: { state: (rng.state + 1) >>> 0 },
    };
  });
});

const baseWorld = fakeWorld;
const YEAR = 2030;
const contracts: Balance['contracts'] = {
  maxYears: 5,
  skillRange: 5,
  peakAge: 28,
  ageSpread: 5,
  lengthNoise: 0,
};

describe('expectedContractYears', () => {
  it('is the most seasons for the best driver at the peak age', () => {
    expect(expectedContractYears(contracts, 90, 90, 28)).toBe(5);
  });

  it('is 1 season for a driver skillRange or more below the best, at any age', () => {
    expect(expectedContractYears(contracts, 85, 90, 28)).toBe(1);
    expect(expectedContractYears(contracts, 70, 90, 28)).toBe(1);
  });

  it('grows with the square of how close the driver is to the best', () => {
    /* Halfway through the range: a quarter of the 4 extra seasons. */
    expect(expectedContractYears(contracts, 87.5, 90, 28)).toBeCloseTo(2);
  });

  it('shrinks along a bell over age, on both sides of the peak', () => {
    const oneSpreadAway = 1 + 4 * Math.exp(-0.5);
    expect(expectedContractYears(contracts, 90, 90, 23)).toBeCloseTo(oneSpreadAway);
    expect(expectedContractYears(contracts, 90, 90, 33)).toBeCloseTo(oneSpreadAway);
  });
});

describe('contractYears', () => {
  it('rounds the expected length', () => {
    expect(contractYears(contracts, 2.4, 0)).toBe(2);
    expect(contractYears(contracts, 2.6, 0)).toBe(3);
  });

  it('moves the length by the draw times lengthNoise', () => {
    expect(contractYears({ ...contracts, lengthNoise: 0.5 }, 2, 2)).toBe(3);
    expect(contractYears({ ...contracts, lengthNoise: 0.5 }, 2, -2)).toBe(1);
  });

  it('stays between 1 season and maxYears', () => {
    expect(contractYears({ ...contracts, lengthNoise: 1 }, 1, -5)).toBe(1);
    expect(contractYears({ ...contracts, lengthNoise: 1 }, 5, 5)).toBe(5);
  });
});

describe('candidateScore', () => {
  const market = { ...baseWorld.balance.market, loyaltyBonus: 1.5 };

  it('adds the offset to the projected pace, and the loyalty bonus at the last team only', () => {
    expect(candidateScore(market, 85, -0.5, false)).toBe(84.5);
    expect(candidateScore(market, 85, -0.5, true)).toBe(86);
  });
});

describe('ratedPace', () => {
  const balance = {
    ageing: baseWorld.balance.ageing,
    market: { ...baseWorld.balance.market, projectionSeasons: 3 },
  };
  const aged = (age: number, pace: number): Driver => ({
    id: 'x',
    name: 'x',
    nationality: 'Italy',
    birthYear: YEAR - age,
    debutYear: YEAR,
    racePace: pace,
    qualifyingPace: pace + 2,
  });

  it('projects the driver projectionSeasons ahead along the ageing curve', () => {
    const young = aged(19, 80);

    ratedPace(balance, young, YEAR);

    expect(projectedOverallPace).toHaveBeenCalledExactlyOnceWith(balance.ageing, young, YEAR, 3);
  });

  it('is the projected overall pace when it beats the pace now, for a driver still improving', () => {
    vi.mocked(projectedOverallPace).mockReturnValue(84.5);

    /* Overall pace 81 now. */
    expect(ratedPace(balance, aged(19, 80), YEAR)).toBe(84.5);
  });

  it("is the overall pace now when the projection is lower, whatever's ahead", () => {
    vi.mocked(projectedOverallPace).mockReturnValue(80);

    expect(ratedPace(balance, aged(40, 85), YEAR)).toBe(86);
  });
});

describe('seatlessWintersLeft', () => {
  const market = { seatlessOffSeasonsToRetire: 3 };

  const debuted = { debutYear: YEAR - 10 };
  const careerStart = YEAR - 5;

  it('counts down from the last season raced, the coming winter included', () => {
    expect(seatlessWintersLeft(market, debuted, YEAR - 1, YEAR, careerStart)).toBe(3);
    expect(seatlessWintersLeft(market, debuted, YEAR - 2, YEAR, careerStart)).toBe(2);
    expect(seatlessWintersLeft(market, debuted, YEAR - 3, YEAR, careerStart)).toBe(1);
  });

  it('counts a prospect who never raced from the winter they joined the pool', () => {
    expect(seatlessWintersLeft(market, { prospectSince: YEAR }, undefined, YEAR, careerStart)).toBe(
      3,
    );
    expect(
      seatlessWintersLeft(market, { prospectSince: YEAR - 2 }, undefined, YEAR, careerStart),
    ).toBe(1);
  });

  it('counts a debuted driver who never raced in the career as seatless since before it', () => {
    /* Like a driver who last raced the season before the career began, then sat out its first. */
    expect(seatlessWintersLeft(market, debuted, undefined, careerStart + 1, careerStart)).toBe(2);
    expect(seatlessWintersLeft(market, debuted, undefined, careerStart + 2, careerStart)).toBe(1);
    expect(
      seatlessWintersLeft(market, debuted, careerStart - 1, careerStart + 2, careerStart),
    ).toBe(1);
  });
});

describe('runMarket', () => {
  /** A driver in their prime, so projections do not change their pace. */
  const driver = (id: string, pace: number, age = 30): Driver => ({
    id,
    name: id,
    nationality: 'Italy',
    birthYear: YEAR - age,
    debutYear: 2020,
    racePace: pace,
    qualifyingPace: pace,
  });
  const prospect = (id: string, pace: number, since: number): Driver => ({
    id,
    name: id,
    nationality: 'Italy',
    birthYear: YEAR - 19,
    prospectSince: since,
    racePace: pace,
    qualifyingPace: pace,
  });
  const seat = (driverId: string, teamId: string, contractUntil = YEAR): Seat => ({
    driverId,
    teamId,
    contractUntil,
  });
  /** Nothing random unless a test asks for it: no noise and no prospects. */
  const QUIET: Balance['market'] = {
    projectionSeasons: 0,
    loyaltyBonus: 1,
    switchMargin: 0,
    candidateNoise: 0,
    prospectsPerYear: 0,
    seatlessOffSeasonsToRetire: 3,
  };
  const worldOf = (
    drivers: readonly Driver[],
    entries: readonly Seat[],
    market: Partial<Balance['market']> = {},
  ): World => ({
    ...baseWorld,
    teams: [
      { id: 'slow', name: 'Slow', carRating: 80, reliability: 0.9 },
      { id: 'fast', name: 'Fast', carRating: 90, reliability: 0.95 },
    ],
    drivers,
    entries,
    balance: {
      ...baseWorld.balance,
      market: { ...QUIET, ...market },
      contracts,
    },
  });
  const NEVER = new Map<string, number>();
  /* Unless a test says otherwise, the career started with the season just raced. */
  const historyOf = (lastSeasonRaced = NEVER, careerStartYear = YEAR - 1) => ({
    lastSeasonRaced,
    careerStartYear,
  });
  const run = (world: World, lastSeasonRaced = NEVER, rng = createRng(1)) =>
    runMarket(world, YEAR, historyOf(lastSeasonRaced), rng);
  const driverIds = (world: World) => world.entries.map((entry) => entry.driverId);

  it('keeps every seat whose contract runs on, and signs nobody when none is open', () => {
    const world = worldOf(
      [driver('player', 85), driver('a', 85), driver('free', 99)],
      [seat('player', 'slow'), seat('a', 'slow')],
    );
    const rng = createRng(1);
    const result = run(world, NEVER, rng);

    expect(result.world.entries).toEqual(world.entries);
    expect(result.signings).toEqual([]);
    expect(result.freeAgentIds).toEqual(['free']);
    /* The free agent still draws their offset for the winter. */
    expect(result.rng).toEqual(nextGaussian(rng).rng);
  });

  it('opens the seats of retired drivers and of contracts that ended, and fills them', () => {
    const world = worldOf(
      [
        driver('player', 85),
        { ...driver('retired', 90), retiredAfter: YEAR - 1, retirementReason: 'age' },
        driver('ended', 70),
        driver('kept', 60),
        driver('free', 88),
        driver('spare', 80),
      ],
      [
        seat('player', 'slow'),
        seat('retired', 'slow'),
        seat('ended', 'fast', YEAR - 1),
        seat('kept', 'fast'),
      ],
    );
    const result = run(world);

    /* Fast picks first and takes free; slow takes spare over ended, who was loyal to fast. */
    expect(driverIds(result.world)).toEqual(['player', 'spare', 'free', 'kept']);
    expect(result.freeAgentIds).toEqual(['ended']);
  });

  it('lets the team with the best car pick first, filling its seats in entry order', () => {
    const world = worldOf(
      [driver('player', 70), driver('best', 92), driver('second', 88), driver('third', 84)],
      [
        seat('player', 'slow'),
        seat('old-slow', 'slow', YEAR - 1),
        seat('old-fast-1', 'fast', YEAR - 1),
        seat('old-fast-2', 'fast', YEAR - 1),
      ],
    );
    const result = run(world);

    expect(driverIds(result.world)).toEqual(['player', 'third', 'best', 'second']);
    expect(result.signings.map((s) => s.driverId)).toEqual(['best', 'second', 'third']);
  });

  it('gives the loyalty bonus at the team whose contract just ended, and only there', () => {
    const world = worldOf(
      [driver('player', 70), driver('loyal', 85), driver('rival', 85.5), driver('other', 60)],
      [
        seat('player', 'fast'),
        seat('loyal', 'fast', YEAR - 1),
        seat('other', 'slow', YEAR - 1),
        seat('spare', 'slow'),
      ],
    );
    const withSpare = { ...world, drivers: [...world.drivers, driver('spare', 80)] };

    /* Fast re-signs loyal (86 against 85.5); slow, with its own seat open, gets rival. */
    expect(driverIds(run(withSpare).world)).toEqual(['player', 'loyal', 'rival', 'spare']);
    expect(
      driverIds(run(worldOf(withSpare.drivers, withSpare.entries, { loyaltyBonus: 0 })).world),
    ).toEqual(['player', 'rival', 'loyal', 'spare']);
  });

  it('scores candidates by rated pace, projected projectionSeasons ahead for the young', () => {
    const youngster = { ...driver('youngster', 84, 19), qualifyingPace: 82 };
    const veteran = driver('veteran', 85, 30);
    const world = worldOf(
      [driver('player', 70), youngster, veteran],
      [seat('player', 'slow'), seat('gone', 'fast', YEAR - 1)],
      { projectionSeasons: 3 },
    );
    /* Projected ahead, the youngster beats the veteran's 85; without projection they do not. */
    vi.mocked(projectedOverallPace).mockImplementation((_ageing, driver, _year, seasons) =>
      driver === youngster && seasons > 0 ? 86 : overallPace(driver),
    );

    expect(driverIds(run(world).world)).toEqual(['player', 'youngster']);
    expect(driverIds(run(worldOf(world.drivers, world.entries)).world)).toEqual([
      'player',
      'veteran',
    ]);
  });

  it('does not mark a veteran down for the decline ahead', () => {
    const veteran = driver('veteran', 85, 40);
    const prime = driver('prime', 84.5, 30);
    const world = worldOf(
      [driver('player', 70), veteran, prime],
      [seat('player', 'slow'), seat('gone', 'fast', YEAR - 1)],
      { projectionSeasons: 3 },
    );
    /* Projected ahead, the veteran would fall below the prime driver's 84.5. */
    vi.mocked(projectedOverallPace).mockImplementation((_ageing, driver) =>
      driver === veteran ? 83 : overallPace(driver),
    );

    expect(driverIds(run(world).world)).toEqual(['player', 'veteran']);
  });

  describe('switch margin', () => {
    /** Slow and fast cars this far apart, a 2-point switch margin. */
    const closeCars = (gap: number, world: World): World => ({
      ...world,
      teams: [
        { id: 'slow', name: 'Slow', carRating: 80, reliability: 0.9 },
        { id: 'fast', name: 'Fast', carRating: 80 + gap, reliability: 0.9 },
      ],
      balance: { ...world.balance, market: { ...world.balance.market, switchMargin: 2 } },
    });
    const loyalWorld = worldOf(
      [driver('player', 70), driver('loyal', 85), driver('other', 80)],
      [
        seat('player', 'slow'),
        seat('loyal', 'slow', YEAR - 1),
        seat('player-mate', 'fast'),
        seat('gone', 'fast', YEAR - 1),
      ],
    );
    const withMate = {
      ...loyalWorld,
      drivers: [...loyalWorld.drivers, driver('player-mate', 70)],
    };

    it('keeps a driver their team wants from a team whose car is at most switchMargin better', () => {
      expect(driverIds(run(closeCars(2, withMate)).world)).toEqual([
        'player',
        'loyal',
        'player-mate',
        'other',
      ]);
    });

    it('lets them go to a team whose car is more than switchMargin better', () => {
      expect(driverIds(run(closeCars(2.5, withMate)).world)).toEqual([
        'player',
        'other',
        'player-mate',
        'loyal',
      ]);
    });

    it('lets a driver their team does not want join a team only slightly better', () => {
      const unwanted = worldOf(
        [driver('player', 70), driver('loyal', 85), driver('star', 90), driver('filler', 60)],
        [
          seat('player', 'slow'),
          seat('loyal', 'slow', YEAR - 1),
          seat('gone-1', 'fast', YEAR - 1),
          seat('gone-2', 'fast', YEAR - 1),
        ],
      );
      /* Slow would rather have star than loyal, so it does not keep loyal. */
      expect(driverIds(run(closeCars(1, unwanted)).world)).toEqual([
        'player',
        'filler',
        'star',
        'loyal',
      ]);
    });
  });

  it('breaks a tie in score by id', () => {
    const world = worldOf(
      [driver('player', 70), driver('zed', 85), driver('amy', 85)],
      [seat('player', 'slow'), seat('gone', 'fast', YEAR - 1)],
    );
    expect(driverIds(run(world).world)).toEqual(['player', 'amy']);
  });

  it('draws one offset per candidate in world order, then one length per signing', () => {
    const lengthNoise = 0.8;
    const base = worldOf(
      [driver('player', 70), driver('a', 85), driver('b', 85), driver('c', 85)],
      [seat('player', 'slow'), seat('gone', 'fast', YEAR - 1)],
      { candidateNoise: 2 },
    );
    const world = {
      ...base,
      balance: { ...base.balance, contracts: { ...contracts, lengthNoise } },
    };

    for (let seed = 0; seed < 20; seed++) {
      let rng: Rng = createRng(seed);
      const offsets = ['a', 'b', 'c'].map((id) => {
        const draw = nextGaussian(rng);
        rng = draw.rng;
        return { id, offset: draw.value * 2 };
      });
      const best = offsets.reduce((a, b) => (b.offset > a.offset ? b : a));
      const length = nextGaussian(rng);
      const years = contractYears(
        world.balance.contracts,
        expectedContractYears(contracts, 85, 85, 30),
        length.value,
      );

      const result = run(world, NEVER, createRng(seed));
      expect(result.signings).toEqual([seat(best.id, 'fast', YEAR + years - 1)]);
      expect(result.rng).toEqual(length.rng);
    }
  });

  it('signs for as many seasons as the length rule gives, against the best pace on the market', () => {
    const world = worldOf(
      [
        driver('player', 70),
        driver('star', 90, 28),
        driver('steady', 87.5, 28),
        driver('free', 95, 45),
      ],
      [seat('player', 'slow'), seat('gone-1', 'fast', YEAR - 1), seat('gone-2', 'fast', YEAR - 1)],
    );
    /* The best overall pace is the unsigned 45-year-old's 95. */
    const expected = (pace: number) =>
      YEAR + contractYears(contracts, expectedContractYears(contracts, pace, 95, 28), 0) - 1;

    expect(run(world).signings).toEqual([
      seat(
        'free',
        'fast',
        YEAR + contractYears(contracts, expectedContractYears(contracts, 95, 95, 45), 0) - 1,
      ),
      seat('star', 'fast', expected(90)),
    ]);
  });

  it('puts every driver whose contract ended on the market, where they may lose their seat', () => {
    const world = worldOf(
      [driver('weak', 60), driver('star', 95)],
      [seat('weak', 'fast', YEAR - 1)],
    );
    const result = run(world);

    expect(driverIds(result.world)).toEqual(['star']);
    expect(result.signings.map((s) => s.driverId)).toEqual(['star']);
    expect(result.freeAgentIds).toEqual(['weak']);
  });

  describe('prospects', () => {
    it('adds prospectsPerYear new prospects to the pool, drawn first', () => {
      const world = worldOf(
        [driver('player', 70), driver('a', 70)],
        [seat('player', 'slow'), seat('a', 'slow')],
        { prospectsPerYear: 2 },
      );
      /* The market keeps adding to the same set of taken ids, so note it at each call. */
      const takenAtCall: string[][] = [];
      const create = vi.mocked(createProspect).getMockImplementation();
      vi.mocked(createProspect).mockImplementation((w, year, takenIds, prospectRng) => {
        takenAtCall.push([...takenIds]);
        if (!create) throw new Error('Expected the default prospect mock');
        return create(w, year, takenIds, prospectRng);
      });
      const rng = createRng(1);
      const result = run(world, NEVER, rng);

      const [first, second] = vi.mocked(createProspect).mock.results.map((r) => r.value);
      if (!first || !second) throw new Error('Expected two prospects');
      /* Each prospect avoids the ids taken so far, and the second draws on from the first. */
      expect(takenAtCall).toEqual([
        ['player', 'a'],
        ['player', 'a', first.driver.id],
      ]);
      expect(vi.mocked(createProspect).mock.calls.map(([w, year, , r]) => [w, year, r])).toEqual([
        [world, YEAR, rng],
        [world, YEAR, first.rng],
      ]);
      expect(result.world.drivers).toEqual([...world.drivers, first.driver, second.driver]);
      expect(result.freeAgentIds).toEqual([first.driver.id, second.driver.id]);
      expect(result.rookieIds).toEqual([]);
    });

    it('debut when signed, keeping their prospect year', () => {
      const world = worldOf(
        [driver('player', 70), prospect('kid', 90, YEAR - 1)],
        [seat('player', 'slow'), seat('gone', 'fast', YEAR - 1)],
      );
      const result = run(world);

      expect(result.rookieIds).toEqual(['kid']);
      expect(result.world.drivers.find((d) => d.id === 'kid')).toEqual({
        id: 'kid',
        name: 'kid',
        nationality: 'Italy',
        birthYear: YEAR - 19,
        prospectSince: YEAR - 1,
        debutYear: YEAR,
        racePace: 90,
        qualifyingPace: 90,
      });
    });

    it('are signed fresh when a team finds the pool empty', () => {
      const world = worldOf(
        [driver('player', 70)],
        [seat('player', 'slow'), seat('gone', 'fast', YEAR - 1)],
      );
      const result = run(world);

      const created = vi.mocked(createProspect).mock.results[0]?.value;
      expect(createProspect).toHaveBeenCalledOnce();
      expect(result.rookieIds).toEqual([created?.driver.id]);
      expect(driverIds(result.world)).toEqual(['player', created?.driver.id]);
      expect(result.world.drivers.at(-1)?.debutYear).toBe(YEAR);
    });
  });

  describe('drivers without a seat', () => {
    const world = worldOf(
      [
        driver('player', 99),
        driver('seated', 99),
        driver('three-out', 60),
        driver('two-out', 60),
        prospect('waited-three', 60, YEAR - 2),
        prospect('waited-two', 60, YEAR - 1),
        driver('reserve-three', 60),
        driver('reserve-two', 60),
      ],
      [seat('player', 'slow'), seat('seated', 'slow')],
    );
    const lastSeasonRaced = new Map([
      ['three-out', YEAR - 3],
      ['two-out', YEAR - 2],
      ['seated', YEAR - 1],
    ]);
    const result = run(world, lastSeasonRaced);

    it('retire in the seatlessOffSeasonsToRetire-th winter in a row, after the season just sat out', () => {
      expect(result.retiredDriverIds).toContain('three-out');
      expect(result.world.drivers.find((d) => d.id === 'three-out')).toMatchObject({
        retiredAfter: YEAR - 1,
        retirementReason: 'seatless',
      });
    });

    it('retire after as many winters from the career start when they debuted before it and never raced in it', () => {
      /* Like a reserve driver from the seed data: seatless since the season before the career. */
      const fromStart = (careerStartYear: number) =>
        runMarket(world, YEAR, historyOf(lastSeasonRaced, careerStartYear), createRng(1));

      expect(fromStart(YEAR - 1).retiredDriverIds).toEqual(['three-out']);
      const third = fromStart(YEAR - 2);
      expect(third.retiredDriverIds).toEqual(['three-out', 'reserve-three', 'reserve-two']);
      expect(third.removedProspectIds).toEqual(['waited-three']);
      expect(third.world.drivers.find((d) => d.id === 'reserve-three')).toMatchObject({
        retiredAfter: YEAR - 1,
        retirementReason: 'seatless',
      });
    });

    it('are removed instead after as many winters unsigned when they are prospects', () => {
      expect(result.removedProspectIds).toEqual(['waited-three']);
      expect(result.world.drivers.map((d) => d.id)).not.toContain('waited-three');
    });

    it('otherwise wait as free agents', () => {
      expect(result.freeAgentIds).toEqual([
        'two-out',
        'waited-two',
        'reserve-three',
        'reserve-two',
      ]);
    });
  });

  it('is reproducible from the same PRNG state', () => {
    const world = worldOf(
      [driver('player', 70), driver('a', 85), driver('b', 84)],
      [seat('player', 'slow'), seat('gone', 'fast', YEAR - 1)],
      { candidateNoise: 1, prospectsPerYear: 2 },
    );
    expect(run(world, NEVER, createRng(9))).toEqual(run(world, NEVER, createRng(9)));
  });
  describe('the player', () => {
    /*
     * Fast (90) and slow (80) each have one seat open. The player's contract at slow has ended,
     * and the teammates keep their seats.
     */
    const onTheMarket = worldOf(
      [driver('player', 85), driver('mate', 70), driver('ace', 95), driver('rival', 80)],
      [
        seat('player', 'slow', YEAR - 1),
        seat('mate', 'slow'),
        seat('ace', 'fast'),
        seat('gone', 'fast', YEAR - 1),
      ],
    );
    const runWith = (world: World, choice = SIT_OUT) => {
      const choose = vi.fn(() => choice);
      const result = runMarket(world, YEAR, historyOf(), createRng(1), {
        driverId: 'player',
        choose,
      });
      return { result, choose };
    };

    it('gets an offer from every team that could still sign them when its turn comes', () => {
      const { result, choose } = runWith(onTheMarket);

      /* Ten points below the best driver: the shortest contract, 1 season. */
      const offers: ContractOffer[] = [
        {
          teamId: 'fast',
          contractUntil: YEAR,
          carRating: 90,
          carRank: 1,
          reliability: 0.95,
          teammateIds: ['ace'],
        },
        {
          teamId: 'slow',
          contractUntil: YEAR,
          carRating: 80,
          carRank: 2,
          reliability: 0.9,
          teammateIds: ['mate'],
        },
      ];
      expect(choose).toHaveBeenCalledOnce();
      expect(choose).toHaveBeenCalledWith(offers);
      expect(result.playerMarket).toEqual({ offers, lastChance: false });
    });

    it('takes the first open seat of the team they sign for, before the others are filled', () => {
      const { result } = runWith(onTheMarket, { kind: 'sign', teamId: 'slow' });

      expect(driverIds(result.world)).toEqual(['player', 'mate', 'ace', 'rival']);
      expect(result.signings).toEqual([
        seat('player', 'slow'),
        { driverId: 'rival', teamId: 'fast', contractUntil: expect.any(Number) },
      ]);
      expect(result.freeAgentIds).toEqual([]);
    });

    it('is signed by nobody when sitting out, even by a team that wanted them', () => {
      const { result } = runWith(onTheMarket, SIT_OUT);

      expect(driverIds(result.world)).not.toContain('player');
      expect(driverIds(result.world)).toContain('rival');
      expect(result.freeAgentIds).toContain('player');
    });

    it('gets no offer from a team with no seat open', () => {
      const fastFull = worldOf(onTheMarket.drivers, [
        ...onTheMarket.entries.slice(0, 3),
        seat('rival', 'fast'),
      ]);
      expect(runWith(fastFull).result.playerMarket?.offers.map((o) => o.teamId)).toEqual(['slow']);
    });

    it('lists no teammate when the team has every seat open', () => {
      const allOpen = worldOf(onTheMarket.drivers, [
        ...onTheMarket.entries.slice(0, 2),
        seat('ace', 'fast', YEAR - 1),
        seat('gone', 'fast', YEAR - 1),
      ]);
      expect(runWith(allOpen).result.playerMarket?.offers[0]).toMatchObject({
        teamId: 'fast',
        teammateIds: [],
      });
    });

    it('counts the seats of the teams picking first', () => {
      /* Fast takes rival first, but slow, picking second, still has a seat for the player. */
      const second = worldOf(
        [driver('player', 75), driver('mate', 70), driver('ace', 95), driver('rival', 80)],
        onTheMarket.entries,
        { loyaltyBonus: 0 },
      );
      expect(runWith(second).result.playerMarket?.offers.map((o) => o.teamId)).toEqual(['slow']);
    });

    it('sits out when no team wants them, and is then left without a seat', () => {
      const unwanted = worldOf(
        [...onTheMarket.drivers.slice(1), driver('player', 60), driver('other', 79)],
        onTheMarket.entries,
      );
      const { result, choose } = runWith(unwanted);

      expect(choose).toHaveBeenCalledWith([]);
      expect(result.playerMarket).toEqual({ offers: [], lastChance: false });
      expect(result.freeAgentIds).toContain('player');
    });

    it('gets no offers while their seat runs on', () => {
      const seated = worldOf(onTheMarket.drivers, [
        seat('player', 'slow'),
        ...onTheMarket.entries.slice(1),
      ]);
      const { result, choose } = runWith(seated);

      expect(choose).not.toHaveBeenCalled();
      expect(result.playerMarket).toBeUndefined();
    });

    describe('in their last winter without a seat', () => {
      /* Seatless since the season before last: a third winter unsigned retires them. */
      const lastRaced = new Map([['player', YEAR - 3]]);
      /* The player has no seat; slow's other seat is open. */
      const lastWinter = worldOf(onTheMarket.drivers, [
        seat('gone-slow', 'slow', YEAR - 1),
        ...onTheMarket.entries.slice(1),
      ]);
      const runLast = (choice = SIT_OUT) =>
        runMarket(lastWinter, YEAR, historyOf(lastRaced, YEAR - 3), createRng(1), {
          driverId: 'player',
          choose: () => choice,
        });

      it('reports it as their last chance', () => {
        expect(runLast().playerMarket?.lastChance).toBe(true);
      });

      it('retires them if they sit out', () => {
        const result = runLast();
        expect(result.retiredDriverIds).toEqual(['player']);
        expect(result.world.drivers.find((d) => d.id === 'player')).toMatchObject({
          retiredAfter: YEAR - 1,
          retirementReason: 'seatless',
        });
      });

      it('keeps them racing if they sign', () => {
        const result = runLast({ kind: 'sign', teamId: 'slow' });
        expect(result.retiredDriverIds).toEqual([]);
        expect(driverIds(result.world)).toContain('player');
      });
    });

    it('cannot sign for a team that made no offer', () => {
      const unwanted = worldOf(
        [...onTheMarket.drivers.slice(1), driver('player', 60), driver('other', 79)],
        onTheMarket.entries,
      );
      expect(() => runWith(unwanted, { kind: 'sign', teamId: 'fast' })).toThrow(
        'No offer from team: fast',
      );
    });

    it('leaves the market as it was without a player', () => {
      expect(run(onTheMarket).playerMarket).toBeUndefined();
    });
  });
});

describe('bestCarOffer', () => {
  const offer = (teamId: string, carRating: number): ContractOffer => ({
    teamId,
    contractUntil: YEAR,
    carRating,
    carRank: 1,
    reliability: 0.9,
    teammateIds: [],
  });

  it('signs the offer from the best car, ties going to the lower team id', () => {
    expect(bestCarOffer([offer('slow', 80), offer('fast', 90)])).toEqual({
      kind: 'sign',
      teamId: 'fast',
    });
    expect(bestCarOffer([offer('zeta', 85), offer('alpha', 85)])).toEqual({
      kind: 'sign',
      teamId: 'alpha',
    });
  });

  it('sits out without offers', () => {
    expect(bestCarOffer([])).toBe(SIT_OUT);
  });
});
