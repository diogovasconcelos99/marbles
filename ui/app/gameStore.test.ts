import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  advanceRace,
  advanceToSeasonEnd,
  createGameState,
  deserializeGameState,
  retirePlayer,
  SEED_YEAR,
  serializeGameState,
  simulateSeasons,
  startCareer,
  startNextSeason,
  type GameState,
  type PlayerChoice,
  type Strategy,
  type World,
} from '../../engine';
import { memorySaveSlot } from '../testing/memorySaveSlot';
import { createGameStore, type GameStore } from './gameStore';

/*
 * The engine is mocked: these tests cover what the store does around it (loading, saving,
 * refusing and notifying), not how a race or a season plays out. The engine's own tests do that.
 */
vi.mock('../../engine');

const world = { label: 'world' } as unknown as World;
const SEED = 42;

/** A stand-in for a game state, told apart by its label. */
const fakeGame = (label: string) => ({ label, career: { label } }) as unknown as GameState;
const newGame = fakeGame('new');
const afterStart = fakeGame('started');
const playerPlan: Strategy = { startingCompound: 'soft', stops: [{ lap: 20, compound: 'hard' }] };
const afterRace = fakeGame('raced');
/** What the store saves for a game: its label, so a test can read back which one was saved. */
const savedAs = (game: GameState) => `saved:${(game as unknown as { label: string }).label}`;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.mocked(createGameState).mockReturnValue(newGame);
  vi.mocked(startCareer).mockReturnValue(afterStart);
  vi.mocked(advanceRace).mockReturnValue(afterRace);
  vi.mocked(serializeGameState).mockImplementation(savedAs);
  vi.mocked(deserializeGameState).mockImplementation((json) => {
    if (json === savedAs(afterRace)) return afterRace;
    if (json === '{') throw new SyntaxError('Unexpected end of JSON input');
    throw new RangeError('Unknown schema version');
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

async function loaded(slot = memorySaveSlot()) {
  const store = createGameStore(world, () => SEED, slot);
  await store.load();
  return { store, slot };
}

/** A store with a career started, its save finished. */
async function playing(slot = memorySaveSlot()) {
  const result = await loaded(slot);
  await result.store.startCareer('ana');
  return result;
}

const game = (store: GameStore) => {
  const state = store.getState();
  if (state.status !== 'ready') throw new Error(`Expected ready, got ${state.status}`);
  return state.game;
};

describe('loading', () => {
  it('starts out loading', () => {
    expect(createGameStore(world, () => 1, memorySaveSlot()).getState()).toEqual({
      status: 'loading',
    });
  });

  it('is ready with no game when nothing is saved', async () => {
    const { store } = await loaded();

    expect(store.getState()).toEqual({
      status: 'ready',
      game: null,
      saving: false,
      saveFailed: false,
    });
    expect(deserializeGameState).not.toHaveBeenCalled();
  });

  it('resumes the game the engine reads from the save', async () => {
    const { store } = await loaded(memorySaveSlot(savedAs(afterRace)));

    expect(deserializeGameState).toHaveBeenCalledExactlyOnceWith(savedAs(afterRace));
    expect(store.getState()).toEqual({
      status: 'ready',
      game: afterRace,
      saving: false,
      saveFailed: false,
    });
  });

  it.each([
    ['malformed JSON', '{', 'The saved game is damaged.'],
    ['a save the engine rejects', '{"schemaVersion":99}', 'incompatible version'],
  ])('reports %s as broken, keeping the save', async (_label, json, reason) => {
    const { store, slot } = await loaded(memorySaveSlot(json));

    expect(store.getState()).toMatchObject({ status: 'broken' });
    expect(store.getState()).toHaveProperty('reason', expect.stringContaining(reason));
    expect(slot.peek()).toBe(json);
  });

  it('plays on without a game when storage cannot be read', async () => {
    const slot = memorySaveSlot();
    slot.failing = true;

    const { store } = await loaded(slot);

    expect(store.getState()).toMatchObject({ status: 'ready', game: null, saveFailed: true });
  });
});

describe('saving', () => {
  it('starts the career from a new game with a fresh seed, and saves it', async () => {
    const { store, slot } = await loaded();

    await store.startCareer('ana');

    expect(createGameState).toHaveBeenCalledExactlyOnceWith(SEED);
    expect(startCareer).toHaveBeenCalledExactlyOnceWith(world, newGame, 'ana', SEED_YEAR);
    expect(game(store)).toBe(afterStart);
    expect(slot.writes).toBe(1);
    expect(slot.peek()).toBe(savedAs(afterStart));
  });

  it('saves after every action', async () => {
    const { store, slot } = await playing();

    await store.nextRace();

    expect(serializeGameState).toHaveBeenLastCalledWith(afterRace);
    expect(slot.writes).toBe(2);
    expect(slot.peek()).toBe(savedAs(afterRace));
  });

  it('shows the new game at once, and refuses another action until the save finishes', async () => {
    const slot = memorySaveSlot();
    const { store } = await playing(slot);
    /* Hold the next save open until the test lets it finish. */
    let finishSave = () => {};
    const save = slot.save;
    slot.save = (json) =>
      new Promise<void>((resolve) => {
        finishSave = () => void save(json).then(resolve);
      });

    const pending = store.nextRace();

    expect(store.getState()).toEqual({
      status: 'ready',
      game: afterRace,
      saving: true,
      saveFailed: false,
    });
    await expect(store.nextRace()).rejects.toThrow(RangeError);
    await expect(store.startCareer('bea')).rejects.toThrow(RangeError);
    finishSave();
    await pending;
    expect(store.getState()).toMatchObject({ saving: false, saveFailed: false });
    expect(advanceRace).toHaveBeenCalledOnce();
  });

  it('keeps the game playable when a save fails, and clears the warning after a good save', async () => {
    const { store, slot } = await playing();

    slot.failing = true;
    await store.nextRace();
    expect(store.getState()).toMatchObject({ game: afterRace, saveFailed: true });

    slot.failing = false;
    await store.nextRace();
    expect(store.getState()).toMatchObject({ saveFailed: false });
  });

  it('notifies subscribers on every change, and stops after unsubscribing', async () => {
    const { store } = await loaded();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    await store.startCareer('ana');
    unsubscribe();
    await store.nextRace();

    /* Once when the game changes, once when its save finishes. */
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('actions', () => {
  it('runs each action on the current game and keeps what the engine returns', async () => {
    const actions: [string, (store: GameStore) => Promise<void>, () => void][] = [
      [
        'nextRace',
        (s) => s.nextRace(),
        () => expect(advanceRace).toHaveBeenCalledWith(afterStart, undefined),
      ],
      [
        'nextRace with a plan',
        (s) => s.nextRace(playerPlan),
        () => expect(advanceRace).toHaveBeenCalledWith(afterStart, playerPlan),
      ],
      [
        'simToSeasonEnd',
        (s) => s.simToSeasonEnd(),
        () => expect(advanceToSeasonEnd).toHaveBeenCalledWith(afterStart),
      ],
      [
        'simSeasons',
        (s) => s.simSeasons(3),
        () => expect(simulateSeasons).toHaveBeenCalledWith(afterStart, 3),
      ],
      [
        'nextSeason',
        (s) => s.nextSeason(),
        () => expect(startNextSeason).toHaveBeenCalledWith(afterStart, undefined),
      ],
      ['retire', (s) => s.retire(), () => expect(retirePlayer).toHaveBeenCalledWith(afterStart)],
    ];
    const result = fakeGame('after');
    for (const engineFunction of [advanceRace, advanceToSeasonEnd, startNextSeason, retirePlayer]) {
      vi.mocked(engineFunction).mockReturnValue(result);
    }
    vi.mocked(simulateSeasons).mockReturnValue(result);

    for (const [name, act, calledTheEngine] of actions) {
      const { store, slot } = await playing();

      await act(store);

      calledTheEngine();
      expect(game(store), name).toBe(result);
      expect(slot.peek(), name).toBe(savedAs(result));
    }
  });

  it("passes the player's choice of offer on to the engine", async () => {
    const { store } = await playing();
    const choice: PlayerChoice = { kind: 'sign', teamId: 'alpha' };
    vi.mocked(startNextSeason).mockReturnValue(fakeGame('next'));

    await store.nextSeason(choice);

    const choose = vi.mocked(startNextSeason).mock.calls[0]?.[1];
    expect(choose?.([])).toBe(choice);
  });

  it('keeps the same state object between changes', async () => {
    const { store } = await loaded();

    expect(store.getState()).toBe(store.getState());
  });

  it('refuses actions before loading finishes', async () => {
    const store = createGameStore(world, () => 1, memorySaveSlot());

    await expect(store.startCareer('ana')).rejects.toThrow(RangeError);
    expect(startCareer).not.toHaveBeenCalled();
  });

  it('refuses to play without a career, without asking the engine', async () => {
    const { store, slot } = await loaded();

    await expect(store.nextRace()).rejects.toThrow(RangeError);
    await expect(store.simToSeasonEnd()).rejects.toThrow(RangeError);
    await expect(store.simSeasons(2)).rejects.toThrow(RangeError);
    await expect(store.nextSeason()).rejects.toThrow(RangeError);
    await expect(store.retire()).rejects.toThrow(RangeError);
    expect(advanceRace).not.toHaveBeenCalled();
    expect(slot.writes).toBe(0);
  });

  it('reports a refusal by rejecting, never by throwing at the caller', async () => {
    const { store } = await loaded();
    let refused: Promise<void> | undefined;

    expect(() => {
      refused = store.nextRace();
    }).not.toThrow();
    await expect(refused).rejects.toThrow(RangeError);
  });

  it('passes on a refusal by the engine, leaving the state and the save as they were', async () => {
    const { store, slot } = await playing();
    const before = store.getState();
    const refusal = new RangeError('The season is complete');
    vi.mocked(advanceRace).mockImplementation(() => {
      throw refusal;
    });

    await expect(store.nextRace()).rejects.toBe(refusal);

    expect(store.getState()).toBe(before);
    expect(slot.writes).toBe(1);
  });

  it('deletes a broken save only when asked, leaving no game', async () => {
    const { store, slot } = await loaded(memorySaveSlot('{'));

    await store.deleteSave();

    expect(slot.peek()).toBeNull();
    expect(game(store)).toBeNull();
  });

  it('reports a failed delete, still leaving no game', async () => {
    const { store, slot } = await loaded(memorySaveSlot('{'));
    slot.failing = true;

    await store.deleteSave();

    expect(store.getState()).toEqual({
      status: 'ready',
      game: null,
      saving: false,
      saveFailed: true,
    });
  });
});
