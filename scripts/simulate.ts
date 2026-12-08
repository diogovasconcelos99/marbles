/** Usage: npm run simulate -- [--seasons 100] [--seed 1] */
import { parseArgs } from 'node:util';
import { loadSeedWorld } from '../engine';
import { summarise } from './stats';

const { values } = parseArgs({
  options: {
    seasons: { type: 'string', default: '100' },
    seed: { type: 'string', default: '1' },
  },
});
const seasons = Number(values.seasons);
const seed = Number(values.seed);
if (!Number.isInteger(seasons) || seasons < 1 || !Number.isInteger(seed) || seed < 0) {
  throw new RangeError('--seasons must be a positive integer and --seed a non-negative integer');
}

const world = loadSeedWorld();
const { drivers, teamTitleShare } = summarise(world, seasons, seed);
const nameOf = (items: readonly { id: string; name: string }[], id: string) =>
  items.find((item) => item.id === id)?.name ?? id;
const percent = (share: number) => `${(share * 100).toFixed(1)}%`;

console.log(`\n${seasons} seasons from seed ${seed}\n`);
console.table(
  drivers.map((d) => ({
    Driver: nameOf(world.drivers, d.id),
    Titles: percent(d.titleShare),
    'Avg pts': Math.round(d.avgPoints),
    Wins: Number(d.avgWins.toFixed(1)),
    'Avg finish': d.avgFinish === null ? '-' : Number(d.avgFinish.toFixed(1)),
    'vs teammate': `${d.aheadOfTeammate.toFixed(1)}-${d.behindTeammate.toFixed(1)}`,
  })),
);

console.log('Constructors titles:');
for (const [id, share] of teamTitleShare) {
  console.log(`  ${nameOf(world.teams, id)}: ${percent(share)}`);
}

// Milestone 1 balance target.
const champions = drivers.filter((d) => d.titleShare > 0).length;
const top = drivers[0]?.titleShare ?? 0;
const met = champions >= 5 && top <= 0.4;
console.log(
  `\nBalance target (5+ champions, none above 40%): ${met ? 'MET' : 'NOT MET'} ` +
    `(${champions} champions, top share ${percent(top)})`,
);
