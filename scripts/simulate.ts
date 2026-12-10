/**
 * Usage: npm run simulate -- [--seasons 100] [--seed 1] [--career]
 *
 * By default every season is an independent run of the seed year. With --career, one career is
 * played for that many seasons in a row and reported season by season, driver skill first.
 */
import { parseArgs } from 'node:util';
import { loadSeedWorld, type World } from '../engine';
import { decimal, percent, signed } from '../ui/format';
import { summariseCareer, yearsToShow } from './career';
import { summarise } from './stats';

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
  const { drivers, teamTitleShare } = summarise(world, seasons, seed);

  console.log(`\n${seasons} seasons from seed ${seed}\n`);
  console.table(
    drivers.map((d) => ({
      Driver: nameOf(world.drivers, d.id),
      Titles: percent(d.titleShare, 1),
      'Avg pts': Math.round(d.avgPoints),
      Wins: Number(d.avgWins.toFixed(1)),
      'Avg finish': d.avgFinish === null ? '-' : Number(d.avgFinish.toFixed(1)),
      'vs teammate': `${d.aheadOfTeammate.toFixed(1)}-${d.behindTeammate.toFixed(1)}`,
    })),
  );

  console.log('Constructors titles:');
  for (const [id, share] of teamTitleShare) {
    console.log(`  ${nameOf(world.teams, id)}: ${percent(share, 1)}`);
  }

  // Milestone 1 balance target.
  const champions = drivers.filter((d) => d.titleShare > 0).length;
  const top = drivers[0]?.titleShare ?? 0;
  const met = champions >= 5 && top <= 0.4;
  console.log(
    `\nBalance target (5+ champions, none above 40%): ${met ? 'MET' : 'NOT MET'} ` +
      `(${champions} champions, top share ${percent(top, 1)})`,
  );
}

/** The most year columns in a career table, so it fits a terminal however long the career. */
const MAX_YEAR_COLUMNS = 15;

function printCareer(seedWorld: World) {
  const summary = summariseCareer(seedWorld, seasons, seed);
  const { world } = summary;
  const years = yearsToShow(
    summary.seasons.map((s) => s.year),
    MAX_YEAR_COLUMNS,
  );
  const byYear = (values: ReadonlyMap<number, number>, write: (value: number) => string) =>
    Object.fromEntries(
      years.map((year) => {
        const value = values.get(year);
        return [year, value === undefined ? '' : write(value)];
      }),
    );

  console.log(`\nOne career of ${seasons} seasons from seed ${seed}`);

  console.log('\nDriver skill by season:');
  console.table(
    Object.fromEntries(
      summary.driverSkills.map((d) => [
        nameOf(world.drivers, d.driverId),
        {
          Age: d.lastAge,
          ...byYear(d.skillByYear, decimal),
          Peak: `${decimal(d.peakSkill)} (${d.peakYear})`,
          Change: signed(d.lastSkill - d.firstSkill),
        },
      ]),
    ),
  );

  console.log('\nGrid by season:');
  console.table(
    summary.seasons.map((s) => ({
      Year: s.regulationYear ? `${s.year} (new rules)` : String(s.year),
      'Avg skill': decimal(s.averageSkill),
      'Avg age': decimal(s.averageAge),
      'Skill spread': decimal(s.skillSpread),
      'Best driver': `${nameOf(world.drivers, s.bestDriverId)} ${decimal(s.bestDriverSkill)}`,
      Champion: `${nameOf(world.drivers, s.driverChampionId)} (${nameOf(world.teams, s.driverChampionTeamId)})`,
      Constructors: nameOf(world.teams, s.constructorChampionId),
    })),
  );

  console.log('\nCar rating by season:');
  console.table(
    Object.fromEntries(
      summary.carRatings.map((c) => [
        nameOf(world.teams, c.teamId),
        byYear(c.ratingByYear, String),
      ]),
    ),
  );

  const titles = summary.driverTitles
    .map(({ id, titles: count }) => `${nameOf(world.drivers, id)} ${count}`)
    .join(', ');
  console.log(`\nDrivers titles: ${titles}`);
}

const world = loadSeedWorld();
if (values.career) printCareer(world);
else printIndependentSeasons(world);
