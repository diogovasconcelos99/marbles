/**
 * Usage: npm run simulate -- [--seasons 100] [--seed 1]
 *   [--career [--runs 20] | --race-outcomes | --strategy-metrics]
 *
 * By default every season is an independent run of the seed year, reported as a drivers' table and
 * a constructors' table, averaged per season. With --career, one career is
 * played for that many seasons in a row and reported season by season: driver race pace, driver
 * qualifying pace, car ratings, the grid, retirements and rookies. Every season gets a column, and
 * seasons under new regulations are highlighted. With --runs as well, that many careers are played
 * from consecutive seeds and only their retirements, rookies and grid are summed up. With
 * --race-outcomes, the races of that many independent seasons are set against real Formula 1 (see
 * raceOutcomes.ts). With --strategy-metrics, every classified car of the races of that many
 * independent seasons (20 unless --seasons says otherwise) is raced again on each strategy option,
 * and the stops the AI raced at each circuit are counted (see strategyMetrics.ts).
 */
import { parseArgs, styleText } from 'node:util';
import { byId, loadSeedWorld, type World } from '../engine';
import { decimal, NO_VALUE, percent, signed } from '../ui/shared/format';
import { nameOf } from '../ui/shared/names';
import {
  STAR_RACE_PACE,
  summariseCareer,
  summariseCareers,
  type CareerSigning,
  type CareerSummary,
} from './career';
import { raceOutcomes, REAL_RACE_OUTCOMES } from './raceOutcomes';
import { BALANCE_TARGET, summarise } from './stats';
import {
  strategyMetrics,
  totalStops,
  type StopCounts,
  type StrategyGains,
} from './strategyMetrics';
import { renderTable, type Table } from './table';

const { values } = parseArgs({
  options: {
    seasons: { type: 'string' },
    seed: { type: 'string', default: '1' },
    career: { type: 'boolean', default: false },
    runs: { type: 'string' },
    'race-outcomes': { type: 'boolean', default: false },
    'strategy-metrics': { type: 'boolean', default: false },
  },
});
/* Strategy metrics race every car on every option, so they default to fewer seasons. */
const seasons = Number(values.seasons ?? (values['strategy-metrics'] ? 20 : 100));
const seed = Number(values.seed);
if (!Number.isInteger(seasons) || seasons < 1 || !Number.isInteger(seed) || seed < 0) {
  throw new RangeError('--seasons must be a positive integer and --seed a non-negative integer');
}

/** Marks a season raced under new regulations, so it shows even without colour. */
const REGULATION_MARK = '★';

/**
 * Regulation seasons in yellow. `styleText` leaves the text plain when the output is not a
 * terminal or NO_COLOR is set, so a report piped to a file has no colour codes.
 */
const highlightRegulations = (text: string) =>
  styleText('yellow', text, { stream: process.stdout });

const yearLabel = (season: { year: number; regulationYear: boolean }) =>
  season.regulationYear ? `${season.year} ${REGULATION_MARK}` : String(season.year);

const printTable = (title: string, table: Table) => {
  console.log(`\n${title}:`);
  console.log(renderTable(table, highlightRegulations));
};

const average = (value: number | null) => (value === null ? NO_VALUE : decimal(value));
const placesGained = (value: number | null) => (value === null ? NO_VALUE : signed(value));

function printIndependentSeasons(world: World) {
  const { drivers, teams, poleWinShare, frontRowWinShare, averagePlacesMoved } = summarise(
    world,
    seasons,
    seed,
  );
  const driverOf = (driverId: string) => byId(world.drivers, driverId);
  const teamOf = (teamId: string) => byId(world.teams, teamId);

  console.log(`\n${seasons} seasons from seed ${seed}`);

  printTable('Drivers', {
    columns: [
      { header: 'Driver' },
      { header: 'Race pace', align: 'right' },
      { header: 'Quali pace', align: 'right' },
      { header: 'Titles', align: 'right' },
      { header: 'Avg pts', align: 'right' },
      { header: 'Wins', align: 'right' },
      { header: 'Poles', align: 'right' },
      { header: 'Avg finish', align: 'right' },
      { header: 'Places +/-', align: 'right' },
      { header: 'Quali h2h', align: 'right' },
      { header: 'Race h2h', align: 'right' },
    ],
    rows: drivers.map((d) => {
      const driver = driverOf(d.id);
      return {
        cells: [
          driver?.name ?? d.id,
          driver ? decimal(driver.racePace) : NO_VALUE,
          driver ? decimal(driver.qualifyingPace) : NO_VALUE,
          percent(d.titleShare, 1),
          String(Math.round(d.avgPoints)),
          decimal(d.avgWins),
          decimal(d.avgPoles),
          average(d.avgFinish),
          placesGained(d.avgPlacesGained),
          `${decimal(d.qualifyingAheadOfTeammate)}-${decimal(d.qualifyingBehindTeammate)}`,
          `${decimal(d.aheadOfTeammate)}-${decimal(d.behindTeammate)}`,
        ],
      };
    }),
  });

  printTable('Constructors', {
    columns: [
      { header: 'Team' },
      { header: 'Car', align: 'right' },
      { header: 'Reliability', align: 'right' },
      { header: 'Titles', align: 'right' },
      { header: 'Avg pts', align: 'right' },
      { header: 'Wins', align: 'right' },
      { header: 'Poles', align: 'right' },
      { header: 'Avg finish', align: 'right' },
      { header: 'Places +/-', align: 'right' },
      { header: 'DNFs', align: 'right' },
    ],
    rows: teams.map((t) => {
      const team = teamOf(t.id);
      return {
        cells: [
          team?.name ?? t.id,
          team ? decimal(team.carRating) : NO_VALUE,
          team ? percent(team.reliability) : NO_VALUE,
          percent(t.titleShare, 1),
          String(Math.round(t.avgPoints)),
          decimal(t.avgWins),
          decimal(t.avgPoles),
          average(t.avgFinish),
          placesGained(t.avgPlacesGained),
          decimal(t.avgDnfs),
        ],
      };
    }),
  });

  console.log(
    `\nWon from pole: ${percent(poleWinShare, 1)} (real F1 ${percent(REAL_RACE_OUTCOMES.poleWinShare, 1)}), ` +
      `from the front row: ${percent(frontRowWinShare, 1)}, ` +
      `finishers end ${averagePlacesMoved.toFixed(1)} places from where they started`,
  );

  // Milestone 1 balance target.
  const champions = drivers.filter((d) => d.titleShare > 0).length;
  const constructorChampions = teams.filter((t) => t.titleShare > 0).length;
  const top = drivers[0]?.titleShare ?? 0;
  const { minChampions, minConstructorChampions, maxTitleShare } = BALANCE_TARGET;
  const met =
    champions >= minChampions &&
    constructorChampions >= minConstructorChampions &&
    top <= maxTitleShare;
  console.log(
    `\nBalance target (${minChampions}+ driver champions, ` +
      `${minConstructorChampions}+ constructor champions, ` +
      `no driver above ${percent(maxTitleShare, 1)}): ` +
      `${met ? 'MET' : 'NOT MET'} ` +
      `(${champions} driver champions, ${constructorChampions} constructor champions, ` +
      `top driver share ${percent(top, 1)})`,
  );
}

function printCareer(seedWorld: World) {
  const summary = summariseCareer(seedWorld, seasons, seed);
  const { world } = summary;
  /* Every season gets a column. The first season is where the career starts, never highlighted. */
  const yearColumns = summary.seasons.map((s) => ({
    header: yearLabel(s),
    align: 'right' as const,
    highlight: s.regulationYear,
  }));
  const cellsByYear = (write: (year: number) => string | undefined) =>
    summary.seasons.map((s) => write(s.year) ?? '');

  console.log(`\nOne career of ${seasons} seasons from seed ${seed}`);
  console.log(`${REGULATION_MARK} first season under new regulations`);

  /* Race and qualifying pace share one table layout. */
  const printPaceTable = (title: string, histories: typeof summary.driverRacePaces) =>
    printTable(title, {
      columns: [
        { header: 'Driver' },
        ...yearColumns,
        { header: 'Peak', align: 'right' },
        { header: 'Change', align: 'right' },
      ],
      rows: histories.map((d) => ({
        cells: [
          nameOf(world.drivers, d.driverId),
          ...cellsByYear((year) => {
            const pace = d.paceByYear.get(year);
            const age = d.ageByYear.get(year);
            return pace === undefined ? undefined : `${decimal(pace)} (${age ?? '?'})`;
          }),
          `${decimal(d.peakPace)} (${d.peakYear})`,
          signed(d.lastPace - d.firstPace),
        ],
      })),
    });

  printPaceTable('Driver race pace (age) by season', summary.driverRacePaces);
  printPaceTable('Driver qualifying pace (age) by season', summary.driverQualifyingPaces);

  printTable('Car rating by season', {
    columns: [{ header: 'Team' }, ...yearColumns],
    rows: summary.carRatings.map((c) => ({
      cells: [
        nameOf(world.teams, c.teamId),
        ...cellsByYear((year) => {
          const carRating = c.ratingByYear.get(year);
          return carRating === undefined ? undefined : decimal(carRating);
        }),
      ],
    })),
  });

  printTable('Grid by season', {
    columns: [
      { header: 'Year' },
      { header: 'Avg race pace', align: 'right' },
      { header: 'Avg age', align: 'right' },
      { header: 'Race pace spread', align: 'right' },
      { header: 'Best driver' },
      { header: 'Avg quali pace', align: 'right' },
      { header: 'Best qualifier' },
      { header: 'Champion' },
      { header: 'Constructors' },
      { header: 'Retired', align: 'right' },
      { header: 'No seat, retired', align: 'right' },
      { header: 'Rookies', align: 'right' },
      { header: 'Team changes', align: 'right' },
      { header: 'Dropped', align: 'right' },
      { header: 'Free agents', align: 'right' },
    ],
    rows: summary.seasons.map((s) => ({
      highlight: s.regulationYear,
      cells: [
        yearLabel(s),
        decimal(s.averageRacePace),
        decimal(s.averageAge),
        decimal(s.racePaceSpread),
        `${nameOf(world.drivers, s.bestDriverId)} ${decimal(s.bestDriverRacePace)}`,
        decimal(s.averageQualifyingPace),
        `${nameOf(world.drivers, s.bestQualifierId)} ${decimal(s.bestQualifierPace)}`,
        `${nameOf(world.drivers, s.driverChampionId)} (${nameOf(world.teams, s.driverChampionTeamId)})`,
        nameOf(world.teams, s.constructorChampionId),
        String(s.retirements),
        String(s.seatlessRetirements),
        String(s.rookies),
        String(s.teamChanges),
        String(s.dropped),
        String(s.freeAgents),
      ],
    })),
  });

  printMarket(summary);

  printTable('Retirements', {
    columns: [
      { header: 'After' },
      { header: 'Why' },
      { header: 'Driver' },
      { header: 'Age', align: 'right' },
      { header: 'Race pace', align: 'right' },
      { header: 'Overall vs grid', align: 'right' },
    ],
    rows: summary.retirements.map((r) => ({
      cells: [
        String(r.lastSeason),
        r.withoutSeat ? `no seat in ${r.seasonsOut + 1} winters` : retiredByChoice(r.seasonsOut),
        nameOf(world.drivers, r.driverId),
        String(r.age),
        decimal(r.racePace),
        signed(r.overallPaceAboveAverage),
      ],
    })),
  });

  printTable('Rookies', {
    columns: [
      { header: 'Debut' },
      { header: 'Driver' },
      { header: 'Nationality' },
      { header: 'Age', align: 'right' },
      { header: 'Race pace', align: 'right' },
      { header: 'Quali pace', align: 'right' },
      { header: 'Peak race pace (age)', align: 'right' },
    ],
    rows: summary.rookies.map((r) => ({
      cells: [
        String(r.debutYear),
        nameOf(world.drivers, r.driverId),
        r.nationality,
        String(r.age),
        decimal(r.racePace),
        decimal(r.qualifyingPace),
        `${decimal(r.peakRacePace)} (${r.peakAge})`,
      ],
    })),
  });

  const titles = summary.driverTitles
    .map(({ id, titles: count }) => `${nameOf(world.drivers, id)} ${count}`)
    .join(', ');
  console.log(`\nDrivers titles: ${titles}`);
}

/** "1 season" or "2 seasons". */
function seasonsLabel(count: number) {
  return count === 1 ? '1 season' : `${count} seasons`;
}

/** Why a driver retired by choice: straight after racing, or after sitting seasons out. */
function retiredByChoice(seasonsOut: number) {
  return seasonsOut === 0 ? 'chose to' : `chose to, ${seasonsLabel(seasonsOut)} out`;
}

/**
 * Every winter's moves: retirements by choice, rookies, team changes, returns, renewals and seats
 * lost.
 */
function printMarket(summary: CareerSummary) {
  const { world } = summary;
  const driver = (id: string) => nameOf(world.drivers, id);
  const team = (id: string | undefined) => (id === undefined ? '?' : nameOf(world.teams, id));
  console.log('\nDriver market by winter (contract length in seasons)');
  for (const season of summary.seasons.slice(1)) {
    const signed = summary.signings.filter((signing) => signing.year === season.year);
    const describe = (kind: CareerSigning['kind'], write: (signing: CareerSigning) => string) =>
      signed.filter((signing) => signing.kind === kind).map(write);
    const lines = [
      [
        'Retired',
        summary.retirements
          .filter((r) => r.offSeasonBefore === season.year && !r.withoutSeat)
          .map((r) =>
            r.seasonsOut === 0
              ? `${driver(r.driverId)} (${r.age})`
              : `${driver(r.driverId)} (${r.age}, after ${seasonsLabel(r.seasonsOut)} out)`,
          ),
      ],
      [
        'Rookies',
        describe('rookie', (x) => `${driver(x.driverId)} (${x.age}) ${team(x.teamId)} ${x.years}`),
      ],
      [
        'Moves',
        describe('move', (x) =>
          `${driver(x.driverId)} ${team(x.fromTeamId)} → ${team(x.teamId)} ${x.years}`),
      ],
      [
        'Returns',
        describe('return', (x) => `${driver(x.driverId)} → ${team(x.teamId)} ${x.years}`),
      ],
      ['Renewed', describe('renewal', (x) => `${driver(x.driverId)} ${x.years}`)],
      [
        'Lost seat',
        summary.seatLosses
          .filter((loss) => loss.year === season.year)
          .map((loss) => `${driver(loss.driverId)} (${team(loss.fromTeamId)})`),
      ],
    ] as const;
    console.log(`\n${yearLabel(season)}`);
    for (const [label, items] of lines) {
      if (items.length > 0) console.log(`  ${label}: ${items.join(', ')}`);
    }
  }
}

function printCareers(seedWorld: World, runs: number) {
  const seeds = Array.from({ length: runs }, (_, index) => seed + index);
  const summary = summariseCareers(seedWorld, seasons, seeds);
  console.log(`\n${runs} careers of ${seasons} seasons from seeds ${seed} to ${seed + runs - 1}`);

  const histogram = (counts: ReadonlyMap<number, number>) => {
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    return {
      columns: [
        { header: 'Age' },
        { header: 'Drivers', align: 'right' as const },
        { header: 'Share', align: 'right' as const },
      ],
      rows: [...counts].map(([age, count]) => ({
        cells: [String(age), String(count), percent(count / total, 1)],
      })),
    };
  };
  const total = (counts: ReadonlyMap<number, number>) =>
    [...counts.values()].reduce((a, b) => a + b, 0);
  const allRetirements = total(summary.retirementsByAge);
  printTable(
    `Retirements by age raced last (average ${decimal(summary.averageRetirementAge)}, ` +
      `by choice ${decimal(summary.averageChosenRetirementAge)})`,
    {
      columns: [
        { header: 'Age' },
        { header: 'By choice', align: 'right' },
        { header: 'No seat', align: 'right' },
        { header: 'Share', align: 'right' },
      ],
      rows: [...summary.retirementsByAge].map(([age, count]) => {
        const withoutSeat = summary.seatlessRetirementsByAge.get(age) ?? 0;
        return {
          cells: [
            String(age),
            String(count - withoutSeat),
            String(withoutSeat),
            percent(count / allRetirements, 1),
          ],
        };
      }),
    },
  );
  printTable('Rookies by arrival age', histogram(summary.rookiesByAge));

  const allContracts = total(summary.contractsByYears);
  printTable('Contract lengths', {
    columns: [
      { header: 'Seasons' },
      { header: 'Contracts', align: 'right' },
      { header: 'Share', align: 'right' },
    ],
    rows: [...summary.contractsByYears].map(([years, count]) => ({
      cells: [String(years), String(count), percent(count / allContracts, 1)],
    })),
  });
  const allSeats = total(summary.seatsByContractYears);
  printTable('Seats by the length of the contract they race on, each season', {
    columns: [
      { header: 'Seasons' },
      { header: 'Seats', align: 'right' },
      { header: 'Share', align: 'right' },
    ],
    rows: [...summary.seatsByContractYears].map(([years, count]) => ({
      cells: [String(years), String(count), percent(count / allSeats, 1)],
    })),
  });
  const allMoves = summary.movesByCarRatingGain.reduce((sum, range) => sum + range.moves, 0);
  printTable('Moves between teams by car rating gain', {
    columns: [
      { header: 'New car vs old' },
      { header: 'Moves', align: 'right' },
      { header: 'Share', align: 'right' },
    ],
    rows: summary.movesByCarRatingGain.map((range) => ({
      cells: [
        range.lowest === undefined
          ? 'worse'
          : range.highest === undefined
            ? `+${range.lowest} or more`
            : `+${range.lowest} to +${range.highest}`,
        String(range.moves),
        percent(range.moves / allMoves, 1),
      ],
    })),
  });
  printTable('Contract lengths by age on signing', {
    columns: [
      { header: 'Age' },
      { header: 'Contracts', align: 'right' },
      { header: 'Avg seasons', align: 'right' },
      { header: '1 season', align: 'right' },
    ],
    rows: summary.contractsByAge.map((range) => ({
      cells: [
        range.oldestAge === undefined
          ? `${range.youngestAge}+`
          : `${range.youngestAge}-${range.oldestAge}`,
        String(range.signings),
        decimal(range.averageYears),
        percent(range.oneYearShare, 0),
      ],
    })),
  });

  printTable(`Rookies reaching ${STAR_RACE_PACE}+ race pace, by debut decade, per career`, {
    columns: [
      { header: 'Debuts' },
      { header: 'Rookies', align: 'right' },
      { header: `${STAR_RACE_PACE}+`, align: 'right' },
      { header: 'Fewest', align: 'right' },
      { header: 'Most', align: 'right' },
    ],
    rows: summary.starYears.map((d) => ({
      cells: [
        `${d.firstYear}-${d.lastYear}`,
        decimal(d.rookiesPerCareer),
        decimal(d.starsPerCareer),
        String(d.fewestStars),
        String(d.mostStars),
      ],
    })),
  });

  printTable('Grid by season, averaged over the careers', {
    columns: [
      { header: 'Year' },
      { header: 'Avg race pace', align: 'right' },
      { header: 'Avg age', align: 'right' },
      { header: 'Retired', align: 'right' },
      { header: 'No seat, retired', align: 'right' },
      { header: 'Rookies', align: 'right' },
      { header: 'Team changes', align: 'right' },
      { header: 'Dropped', align: 'right' },
      { header: 'Free agents', align: 'right' },
    ],
    rows: summary.grid.map((g) => ({
      cells: [
        String(g.year),
        decimal(g.averageRacePace),
        decimal(g.averageAge),
        decimal(g.retirements),
        decimal(g.seatlessRetirements),
        decimal(g.rookies),
        decimal(g.teamChanges),
        decimal(g.dropped),
        decimal(g.freeAgents),
      ],
    })),
  });
}

function printRaceOutcomes(world: World) {
  const outcomes = raceOutcomes(world, seasons, seed);
  const real = REAL_RACE_OUTCOMES;
  console.log(
    `\n${outcomes.races} races of ${seasons} seasons from seed ${seed}, raced with the race state`,
  );
  printTable('Race outcomes', {
    columns: [
      { header: 'Measure' },
      { header: 'Sim', align: 'right' },
      { header: 'Real F1', align: 'right' },
    ],
    rows: [
      ['Won from pole', percent(outcomes.poleWinShare, 1), percent(real.poleWinShare, 1)],
      [
        'Won from the front row',
        percent(outcomes.frontRowWinShare, 1),
        percent(real.frontRowWinShare, 1),
      ],
      [
        'Places moved per finisher',
        outcomes.averagePlacesMoved.toFixed(2),
        real.averagePlacesMoved.toFixed(2),
      ],
      [
        'Starters not classified',
        percent(outcomes.notClassifiedShare, 1),
        percent(real.notClassifiedShare, 1),
      ],
      [
        'Overtakes a race, from lap 2',
        decimal(outcomes.overtakesPerRace),
        decimal(real.overtakesPerRace),
      ],
      ['Overtakes a race, lap 1 included', decimal(outcomes.overtakesPerRaceWithLapOne), NO_VALUE],
    ].map((cells) => ({ cells })),
  });
}

/** Places gained with two decimals and their sign: "+0.45", "-3.61". */
const signedPlaces = (places: number) => (places >= 0 ? '+' : '') + places.toFixed(2);

function printStrategyMetrics(world: World) {
  const metrics = strategyMetrics(world, seasons, seed);
  console.log(
    `\n${metrics.races} races of ${seasons} seasons from seed ${seed}: each classified car raced ` +
      'again on each strategy option, every other car on its AI strategy',
  );
  for (const line of [
    'Places gained against the team plan, on average:',
    '  Spread: the worst finish over the options minus the best.',
    '  Best, Worst: the best and the worst option in hindsight.',
    '  Top option: the first option, the fastest in the tyre model.',
    '  Informed: the best option for the circuit and grid band in the even seasons, scored in the odd ones.',
    'Then the share of car races where no option beats the team plan, and where some option gains a place, or three.',
  ]) {
    console.log(line);
  }
  const gainsRow = (label: string, gains: StrategyGains) => ({
    cells: [
      label,
      String(gains.carRaces),
      gains.spreadInPlaces.toFixed(2),
      signedPlaces(gains.bestGainInPlaces),
      signedPlaces(gains.worstGainInPlaces),
      signedPlaces(gains.topOptionGainInPlaces),
      gains.informedGainInPlaces === null ? NO_VALUE : signedPlaces(gains.informedGainInPlaces),
      percent(gains.teamPlanBestShare, 1),
      percent(gains.someOptionGainsAPlaceShare, 1),
      percent(gains.someOptionGainsThreePlacesShare, 1),
    ],
  });
  printTable('Strategy calls', {
    columns: [
      { header: 'Grid' },
      { header: 'Car races', align: 'right' },
      { header: 'Spread', align: 'right' },
      { header: 'Best', align: 'right' },
      { header: 'Worst', align: 'right' },
      { header: 'Top option', align: 'right' },
      { header: 'Informed', align: 'right' },
      { header: 'Team plan best', align: 'right' },
      { header: 'Gains 1+', align: 'right' },
      { header: 'Gains 3+', align: 'right' },
    ],
    rows: [
      ...metrics.byGridBand.map(({ band, gains }) => gainsRow(band.label, gains)),
      gainsRow('All', metrics.all),
    ],
  });

  console.log('\nClassified cars by stops made.');
  const shares = (counts: StopCounts) =>
    [counts.oneStop, counts.twoStops, counts.threeOrMoreStops].map((cars) =>
      percent(cars / counts.cars),
    );
  printTable('Stops per circuit', {
    columns: [
      { header: 'Round', align: 'right' },
      { header: 'Circuit' },
      { header: 'Tyre stress', align: 'right' },
      { header: '1 stop', align: 'right' },
      { header: '2 stops', align: 'right' },
      { header: '3+ stops', align: 'right' },
      { header: 'Most raced', align: 'right' },
    ],
    rows: [
      ...metrics.stopsByCircuit.map((stops, index) => ({
        cells: [
          String(index + 1),
          stops.circuitId,
          String(byId(world.circuits, stops.circuitId)?.tyreStress ?? NO_VALUE),
          ...shares(stops),
          `${stops.mostRacedCompounds} ${percent(stops.mostRacedCars / stops.cars)}`,
        ],
      })),
      {
        cells: ['', 'All', '', ...shares(totalStops(metrics.stopsByCircuit)), ''],
      },
    ],
  });
}

const world = loadSeedWorld();
const runs = values.runs === undefined ? undefined : Number(values.runs);
if (runs !== undefined && (!values.career || !Number.isInteger(runs) || runs < 1)) {
  throw new RangeError('--runs needs --career and a positive integer');
}
if (values['race-outcomes'] && values.career) {
  throw new RangeError('--race-outcomes runs independent seasons, so it cannot go with --career');
}
if (values['strategy-metrics'] && (values.career || values['race-outcomes'])) {
  throw new RangeError('--strategy-metrics cannot go with --career or --race-outcomes');
}
if (runs !== undefined) printCareers(world, runs);
else if (values['race-outcomes']) printRaceOutcomes(world);
else if (values['strategy-metrics']) printStrategyMetrics(world);
else if (values.career) printCareer(world);
else printIndependentSeasons(world);
