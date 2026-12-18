import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Season } from '../season';
import { fakeBalance } from '../testing/fakeWorld';
import { simulateRace, type RaceInput } from './race';
import { createRace, raceResultOf, runToFlag } from './raceState';
import type { Circuit, Entry, RaceResult, RaceState, Strategy } from './schema';
import { aiStrategies } from './strategyOptions';

vi.mock('./raceState', () => ({
  createRace: vi.fn(),
  runToFlag: vi.fn(),
  raceResultOf: vi.fn(),
}));
vi.mock('./strategyOptions', () => ({ aiStrategies: vi.fn() }));

const circuit: Circuit = {
  id: 'test-ring',
  name: 'Test Ring',
  country: 'Nowhere',
  laps: 10,
  pitLossInSeconds: 20,
  tyreStress: 3,
};
const entries: Entry[] = [
  { driverId: 'a', teamId: 'team-a' },
  { driverId: 'b', teamId: 'team-b' },
  { driverId: 'c', teamId: 'team-c' },
];
const ratings: Season['ratings'] = { cars: {}, race: {}, qualifying: {}, freeAgents: {} };
const form: Season['form'] = { drivers: { a: 1 } };

/* Stand-ins for what the race state and the AI give back, so the test can follow them through. */
const strategies: Record<string, Strategy> = {
  a: { startingCompound: 'soft', stops: [{ lap: 5, compound: 'hard' }] },
};
const startingRace = { lapsCompleted: 0 } as RaceState;
const finishedRace = { lapsCompleted: 10 } as RaceState;
const result = { circuitId: 'test-ring' } as RaceResult;

const input = (overrides: Partial<RaceInput> = {}): RaceInput => ({
  seed: 7,
  circuit,
  balance: fakeBalance,
  entries,
  form,
  ratings,
  grid: [entries[2], entries[0], entries[1]] as Entry[],
  qualifyingFailures: [entries[1]] as Entry[],
  ...overrides,
});

beforeEach(() => {
  vi.mocked(aiStrategies).mockReset().mockReturnValue(strategies);
  vi.mocked(createRace).mockReset().mockReturnValue(startingRace);
  vi.mocked(runToFlag).mockReset().mockReturnValue(finishedRace);
  vi.mocked(raceResultOf).mockReset().mockReturnValue(result);
});

describe('simulateRace', () => {
  it('races the grid on AI strategies to the flag, and returns the finished race as its result', () => {
    const race = input();

    expect(simulateRace(race)).toBe(result);
    expect(aiStrategies).toHaveBeenCalledExactlyOnceWith({
      seed: 7,
      circuit,
      grid: race.grid,
      balance: fakeBalance,
    });
    expect(createRace).toHaveBeenCalledExactlyOnceWith({
      seed: 7,
      circuit,
      grid: race.grid,
      strategies,
      balance: fakeBalance,
      form,
      ratings,
    });
    expect(runToFlag).toHaveBeenCalledExactlyOnceWith(startingRace, fakeBalance);
    expect(raceResultOf).toHaveBeenCalledExactlyOnceWith(finishedRace, race.qualifyingFailures);
  });

  it('refuses a grid that does not hold every entry once, without racing', () => {
    const [first, second] = entries as [Entry, Entry];

    expect(() => simulateRace(input({ grid: [first, second] }))).toThrow(RangeError);
    expect(() => simulateRace(input({ grid: [first, second, second] }))).toThrow(RangeError);
    expect(createRace).not.toHaveBeenCalled();
  });
});
