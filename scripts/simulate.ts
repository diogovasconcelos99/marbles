/**
 * Usage: npm run simulate -- [--seasons 100] [--seed 1] [--career]
 *
 * By default every season is an independent run of the seed year. With --career, one career is
 * played for that many seasons in a row and reported season by season: driver race pace, driver
 * qualifying pace, car ratings, then the grid. Every season gets a column, and seasons under new
 * regulations are highlighted.
 */
import { parseArgs, styleText } from 'node:util';
import { loadSeedWorld, type World } from '../engine';
import { decimal, percent, signed } from '../ui/format';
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

function printIndependentSeasons(world: World) {
  const { drivers, teamTitleShare, poleWinShare, frontRowWinShare, averagePlacesMoved } = summarise(
    world,
    seasons,
    seed,
  );

  console.log(`\n${seasons} seasons from seed ${seed}\n`);
  const paceOf = (driverId: string) => world.drivers.find((driver) => driver.id === driverId);
  console.table(
    drivers.map((d) => ({
      Driver: nameOf(world.drivers, d.id),
      'Race pace': paceOf(d.id)?.racePace ?? '-',
      'Quali pace': paceOf(d.id)?.qualifyingPace ?? '-',
      Titles: percent(d.titleShare, 1),
      'Avg pts': Math.round(d.avgPoints),
      Wins: Number(d.avgWins.toFixed(1)),
      Poles: Number(d.avgPoles.toFixed(1)),
      'Avg finish': d.avgFinish === null ? '-' : Number(d.avgFinish.toFixed(1)),
      'Places +/-': d.avgPlacesGained === null ? '-' : signed(d.avgPlacesGained),
      'vs teammate': `${d.aheadOfTeammate.toFixed(1)}-${d.behindTeammate.toFixed(1)}`,
    })),
  );

  console.log('Constructors titles:');
  for (const [id, share] of teamTitleShare) {
    console.log(`  ${nameOf(world.teams, id)}: ${percent(share, 1)}`);
  }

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
