/**
 * Public API of the world context. Import from here, never from its files.
 *
 * The world aggregate: the static data a season is built from, every balance knob, and the seed
 * data.
 */
export { balanceSchema, type Balance } from './balance';
export { SEED_YEAR, loadSeedWorld } from './seed';
export { worldSchema, type World } from './world';
