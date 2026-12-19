/**
 * How much a car's strategy changes its race, and which strategies the AI races at each circuit.
 *
 * Every race of the simulated seasons is raced again once for each classified car and each of the
 * circuit's strategy options: that car on the option, as a player's plan replaces its team plan,
 * and every other car on its AI strategy, with the same race seed. A car that retired is left out:
 * its failure rolls depend only on the seed, its grid slot and the lap, so no strategy changes
 * them. Places gained are counted against the car's finish on its team plan, the race the season
 * recorded.
 *
 * The stops per circuit are read from the seasons' results alone (`details.strategyCodes`).
 */
import { isDeepStrictEqual } from 'node:util';
import { createRng, SEED_YEAR, type World } from '../engine';
import {
  aiStrategies,
  simulateRace,
  strategyOfCode,
  strategyOptions,
  type RaceInput,
  type RaceResult,
  type Strategy,
} from '../engine/racing';
import { createSeason, prepareRaceWeekend, runNextRace } from '../engine/season';

/** A range of grid slots, counted from 0 for pole, both ends included. */
export interface GridBand {
  readonly label: string;
  readonly firstGridSlot: number;
  readonly lastGridSlot: number;
}

/** The grid bands the metrics are broken down by. The last one takes every slot from P17 back. */
export const GRID_BANDS: readonly GridBand[] = [
  { label: 'P1-4', firstGridSlot: 0, lastGridSlot: 3 },
  { label: 'P5-8', firstGridSlot: 4, lastGridSlot: 7 },
  { label: 'P9-12', firstGridSlot: 8, lastGridSlot: 11 },
  { label: 'P13-16', firstGridSlot: 12, lastGridSlot: 15 },
  { label: 'P17-22', firstGridSlot: 16, lastGridSlot: Infinity },
];

/** How many classified cars made one, two, or three or more stops in a race at one circuit. */
export interface StopCounts {
  readonly cars: number;
  readonly oneStop: number;
  readonly twoStops: number;
  readonly threeOrMoreStops: number;
}

/** One classified car in one race, with where it finished on each strategy option. */
export interface CarRaceSample {
  /** Which of the simulated seasons the race was in, counted from 0. */
  readonly seasonIndex: number;
  readonly circuitId: string;
  readonly gridSlot: number;
  /** Its finishing position on its team plan, counted from 0 for the winner. */
  readonly teamPlanFinish: number;
  /** Its finishing position on each of the circuit's strategy options, in the options' order. */
  readonly optionFinishes: readonly number[];
}

/** How the strategy options compare with the team plan, as places gained, over some car races. */
export interface StrategyGains {
  readonly carRaces: number;
  /** The worst finish over the options minus the best, on average. */
  readonly spreadInPlaces: number;
  /** Places gained by the best option in hindsight, on average: 0 or more. */
  readonly bestGainInPlaces: number;
  /** Places gained by the worst option in hindsight, on average: 0 or less. */
  readonly worstGainInPlaces: number;
  /** Places gained by the first option, the fastest in the tyre model, on average. */
  readonly topOptionGainInPlaces: number;
  /**
   * Places gained by the option a player would pick knowing only the circuit and their grid band:
   * the option with the most places gained, on average, at that circuit from that band in the
   * even seasons, scored in the odd seasons. Null without an odd season to score in.
   */
  readonly informedGainInPlaces: number | null;
  /** Share of the car races in which no option finishes ahead of the team plan. */
  readonly teamPlanBestShare: number;
  /** Share of the car races in which some option gains at least one place. */
  readonly someOptionGainsAPlaceShare: number;
  /** Share of the car races in which some option gains at least three places. */
  readonly someOptionGainsThreePlacesShare: number;
}

/** The stops the AI raced at one circuit, over every race held there. */
export interface CircuitStops extends StopCounts {
  readonly circuitId: string;
  /** The compounds most often raced in that order, such as "SM", and how many cars raced them. */
  readonly mostRacedCompounds: string;
  readonly mostRacedCars: number;
}

export interface StrategyMetrics {
  readonly races: number;
  readonly all: StrategyGains;
  readonly byGridBand: readonly { readonly band: GridBand; readonly gains: StrategyGains }[];
  /** By circuit, in calendar order. */
  readonly stopsByCircuit: readonly CircuitStops[];
}

/**
 * The metrics over every race of `seasons` independent seed-year seasons, from seeds `firstSeed`
 * on, the same seasons `summarise` and `raceOutcomes` read. Throws if a car racing its own AI
 * strategy as a player's plan does not give the race the season recorded.
 */
export function strategyMetrics(world: World, seasons: number, firstSeed: number): StrategyMetrics {
  const samples: CarRaceSample[] = [];
  const results: RaceResult[] = [];

  for (let seasonIndex = 0; seasonIndex < seasons; seasonIndex++) {
    let step = createSeason(world, SEED_YEAR, createRng((firstSeed + seasonIndex) >>> 0));
    while (step.season.results.length < step.season.calendar.length) {
      const { season, rng } = step;
      const { weekend } = prepareRaceWeekend(world, season, rng);
      step = runNextRace(world, season, rng);
      const teamPlanResult = step.season.results[season.results.length];
      if (!teamPlanResult) throw new RangeError('The season recorded no result for the race');
      results.push(teamPlanResult);

      const raceInput = {
        ...weekend,
        balance: world.balance,
        entries: season.entries,
        form: season.form,
        ratings: season.ratings,
      };
      const finishOn = (driverId: string, strategy: Strategy) =>
        simulateRace({ ...raceInput, playerStrategy: { driverId, strategy } }).classified.findIndex(
          (entry) => entry.driverId === driverId,
        );
      checkTeamPlanReplays(raceInput, teamPlanResult);

      const options = strategyOptions(weekend.circuit, world.balance);
      teamPlanResult.classified.forEach(({ driverId }, teamPlanFinish) => {
        samples.push({
          seasonIndex,
          circuitId: weekend.circuit.id,
          gridSlot: weekend.grid.findIndex((entry) => entry.driverId === driverId),
          teamPlanFinish,
          optionFinishes: options.map((option) => finishOn(driverId, option.strategy)),
        });
      });
    }
  }

  return {
    races: results.length,
    all: strategyGains(samples),
    byGridBand: GRID_BANDS.map((band) => ({
      band,
      gains: strategyGains(samples.filter((sample) => gridBandOf(sample.gridSlot) === band)),
    })),
    stopsByCircuit: stopsByCircuit(results),
  };
}

/*
 * Throws unless the pole car, racing its own AI strategy as a player's plan, gives the race the
 * season recorded: a plan replaces only its car's strategy and changes nothing else.
 */
function checkTeamPlanReplays(
  raceInput: Omit<RaceInput, 'playerStrategy'>,
  teamPlanResult: RaceResult,
): void {
  const pole = raceInput.grid[0];
  if (!pole) throw new RangeError('The grid is empty');
  const strategy = aiStrategies({ ...raceInput })[pole.driverId];
  if (!strategy) throw new RangeError(`${pole.driverId} has no AI strategy`);
  const replayed = simulateRace({
    ...raceInput,
    playerStrategy: { driverId: pole.driverId, strategy },
  });
  if (!isDeepStrictEqual(replayed, teamPlanResult)) {
    throw new Error(`The race at ${raceInput.circuit.id} did not replay on the team plans`);
  }
}

/** The grid band a grid slot falls in. */
export function gridBandOf(gridSlot: number): GridBand {
  const band = GRID_BANDS.find(
    ({ firstGridSlot, lastGridSlot }) => gridSlot >= firstGridSlot && gridSlot <= lastGridSlot,
  );
  if (!band) throw new RangeError(`No grid band holds grid slot ${gridSlot}`);
  return band;
}

/** How the options compare with the team plan over these car races. All 0 for none. */
export function strategyGains(samples: readonly CarRaceSample[]): StrategyGains {
  let spread = 0;
  let bestGain = 0;
  let worstGain = 0;
  let topOptionGain = 0;
  let teamPlanBest = 0;
  let someOptionGainsAPlace = 0;
  let someOptionGainsThreePlaces = 0;
  for (const { teamPlanFinish, optionFinishes } of samples) {
    const bestFinish = Math.min(...optionFinishes);
    const worstFinish = Math.max(...optionFinishes);
    spread += worstFinish - bestFinish;
    bestGain += Math.max(0, teamPlanFinish - bestFinish);
    worstGain += Math.min(0, teamPlanFinish - worstFinish);
    topOptionGain += teamPlanFinish - (optionFinishes[0] ?? teamPlanFinish);
    if (bestFinish >= teamPlanFinish) teamPlanBest += 1;
    if (teamPlanFinish - bestFinish >= 1) someOptionGainsAPlace += 1;
    if (teamPlanFinish - bestFinish >= 3) someOptionGainsThreePlaces += 1;
  }
  const carRaces = samples.length;
  const perCarRace = (total: number) => (carRaces === 0 ? 0 : total / carRaces);
  return {
    carRaces,
    spreadInPlaces: perCarRace(spread),
    bestGainInPlaces: perCarRace(bestGain),
    worstGainInPlaces: perCarRace(worstGain),
    topOptionGainInPlaces: perCarRace(topOptionGain),
    informedGainInPlaces: informedGainInPlaces(samples),
    teamPlanBestShare: perCarRace(teamPlanBest),
    someOptionGainsAPlaceShare: perCarRace(someOptionGainsAPlace),
    someOptionGainsThreePlacesShare: perCarRace(someOptionGainsThreePlaces),
  };
}

/**
 * Places gained, on average over the car races of the odd seasons, by the option picked for each
 * circuit and grid band in the even seasons: the one with the most places gained there on average,
 * the earlier option on a tie. A circuit and band with no car race in the even seasons picks the
 * first option. Null when no car race is in an odd season.
 */
export function informedGainInPlaces(samples: readonly CarRaceSample[]): number | null {
  const situationOf = (sample: CarRaceSample) =>
    `${sample.circuitId} ${gridBandOf(sample.gridSlot).label}`;

  /* Places gained by each option, summed over the even seasons' car races of each situation. */
  const gainsBySituation = new Map<string, number[]>();
  for (const sample of samples) {
    if (sample.seasonIndex % 2 !== 0) continue;
    const situation = situationOf(sample);
    const gains = gainsBySituation.get(situation) ?? sample.optionFinishes.map(() => 0);
    sample.optionFinishes.forEach((finish, option) => {
      gains[option] = (gains[option] ?? 0) + sample.teamPlanFinish - finish;
    });
    gainsBySituation.set(situation, gains);
  }

  let gainInPlaces = 0;
  let scored = 0;
  for (const sample of samples) {
    if (sample.seasonIndex % 2 === 0) continue;
    const gains = gainsBySituation.get(situationOf(sample)) ?? [];
    const picked = gains.reduce(
      (best, gain, option) => (gain > (gains[best] ?? 0) ? option : best),
      0,
    );
    gainInPlaces +=
      sample.teamPlanFinish - (sample.optionFinishes[picked] ?? sample.teamPlanFinish);
    scored += 1;
  }
  return scored === 0 ? null : gainInPlaces / scored;
}

/**
 * The stops the classified cars of these results made, by circuit, in the order the circuits first
 * come. A result without details, from before they were kept, is left out.
 */
export function stopsByCircuit(results: readonly RaceResult[]): CircuitStops[] {
  const byCircuit = new Map<string, { counts: number[]; compounds: Map<string, number> }>();
  for (const { circuitId, classified, details } of results) {
    if (!details) continue;
    const circuit = byCircuit.get(circuitId) ?? { counts: [0, 0, 0], compounds: new Map() };
    for (const code of details.strategyCodes.slice(0, classified.length)) {
      const { startingCompound, stops } = strategyOfCode(code);
      const column = Math.min(Math.max(stops.length, 1), 3) - 1;
      circuit.counts[column] = (circuit.counts[column] ?? 0) + 1;
      const compounds = [startingCompound, ...stops.map((stop) => stop.compound)]
        .map((compound) => compound[0]?.toUpperCase())
        .join('');
      circuit.compounds.set(compounds, (circuit.compounds.get(compounds) ?? 0) + 1);
    }
    byCircuit.set(circuitId, circuit);
  }
  return [...byCircuit].map(([circuitId, { counts, compounds }]) => {
    const [oneStop = 0, twoStops = 0, threeOrMoreStops = 0] = counts;
    /* The first compounds to reach the highest count, so ties keep the order they were raced in. */
    const [mostRacedCompounds, mostRacedCars] = [...compounds].reduce(
      (most, entry) => (entry[1] > most[1] ? entry : most),
      ['', 0],
    );
    return {
      circuitId,
      cars: oneStop + twoStops + threeOrMoreStops,
      oneStop,
      twoStops,
      threeOrMoreStops,
      mostRacedCompounds,
      mostRacedCars,
    };
  });
}

/** Every circuit's counts added up. */
export function totalStops(counts: readonly StopCounts[]): StopCounts {
  return counts.reduce(
    (total, count) => ({
      cars: total.cars + count.cars,
      oneStop: total.oneStop + count.oneStop,
      twoStops: total.twoStops + count.twoStops,
      threeOrMoreStops: total.threeOrMoreStops + count.threeOrMoreStops,
    }),
    { cars: 0, oneStop: 0, twoStops: 0, threeOrMoreStops: 0 },
  );
}
