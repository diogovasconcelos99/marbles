/**
 * Usage: npm run simulate -- [--seasons 100] [--seed 1] [--career]
 *
 * By default every season is an independent run of the seed year, reported as a drivers' table and
 * a constructors' table, averaged per season. With --career, one career is
 * played for that many seasons in a row and reported season by season: driver race pace, driver
 * qualifying pace, car ratings, then the grid. Every season gets a column, and seasons under new
 * regulations are highlighted.
 */
import { parseArgs, styleText } from 'node:util';
import { loadSeedWorld, type World } from '../engine';
import { decimal, NO_VALUE, percent, signed } from '../ui/format';
import { summariseCareer } from './career';
import { BALANCE_TARGET, summarise } from './stats';
import { renderTable, type Table } from './table';

const { values } = parseArgs({
  options: {
    seasons: { type: 'string', default: '100' },
    seed: { type: 'string', default: '1' },
    career: { type: 'boolean', default: false },
  },
});
const seasons = Number(values.seasons);
const seed = Number(values.seed);
if (!Number.isInteger(seasons) || seasons < 1 || !Number.isInteger(seed) || seed < 0) {
  throw new RangeError('--seasons must be a positive integer and --seed a non-negative integer');
}

const nameOf = (items: readonly { id: string; name: string }[], id: string) =>
  items.find((item) => item.id === id)?.name ?? id;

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
  const driverOf = (driverId: string) => world.drivers.find((driver) => driver.id === driverId);
  const teamOf = (teamId: string) => world.teams.find((team) => team.id === teamId);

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
      { header: 'vs teammate', align: 'right' },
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
    `\nWon from pole: ${percent(poleWinShare, 1)} (target about 55%), ` +
      `from the front row: ${percent(frontRowWinShare, 1)}, ` +
      `finishers end ${averagePlacesMoved.toFixed(1)} places from where they started`,
  );

  // Milestone 1 balance target.
  const champions = drivers.filter((d) => d.titleShare > 0).length;
  const top = drivers[0]?.titleShare ?? 0;
  const { minChampions, maxTitleShare } = BALANCE_TARGET;
  const met = champions >= minChampions && top <= maxTitleShare;
  console.log(
    `\nBalance target (${minChampions}+ champions, none above ${percent(maxTitleShare)}): ` +
      `${met ? 'MET' : 'NOT MET'} ` +
      `(${champions} champions, top share ${percent(top, 1)})`,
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
      ],
    })),
  });

  const titles = summary.driverTitles
    .map(({ id, titles: count }) => `${nameOf(world.drivers, id)} ${count}`)
    .join(', ');
  console.log(`\nDrivers titles: ${titles}`);
}

const world = loadSeedWorld();
if (values.career) printCareer(world);
else printIndependentSeasons(world);
