import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deserializeGameState,
  loadSeedWorld,
  SIT_OUT,
  teamOfDriver,
  upcomingPlayerMarket,
} from '../engine';
import { createGameStore, type GameStore } from './gameStore';
import { memorySaveSlot } from './memorySaveSlot';

const world = loadSeedWorld();

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

async function loaded(slot = memorySaveSlot()) {
  const store = createGameStore(world, () => 42, slot);
  await store.load();
  return { store, slot };
}

const never = (): never => {
  throw new Error('Expected a career');
};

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
  });

  it('resumes a saved game exactly where it was left', async () => {
    const first = await loaded();
    await first.store.startCareer('oscar-piastri');
    await first.store.nextRace();

    const { store } = await loaded(memorySaveSlot(first.slot.peek()));

    expect(game(store)).toEqual(game(first.store));
  });

  it.each([
    ['malformed JSON', '{', 'The saved game is damaged.'],
    ['an unknown schema version', '{"schemaVersion":99}', 'incompatible version'],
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
  it('saves right after the driver is chosen', async () => {
    const { store, slot } = await loaded();

    await store.startCareer('oscar-piastri');

    expect(slot.writes).toBe(1);
    expect(deserializeGameState(slot.peek() ?? '')).toEqual(game(store));
  });

  it('saves after every race', async () => {
    const { store, slot } = await loaded();
    await store.startCareer('oscar-piastri');

    await store.nextRace();
    await store.nextRace();

    expect(slot.writes).toBe(3);
    expect(deserializeGameState(slot.peek() ?? '')).toEqual(game(store));
  });

  it('shows the race at once, and refuses another until the save finishes', async () => {
    const { store } = await loaded();
    await store.startCareer('oscar-piastri');

    const pending = store.nextRace();

    expect(store.getState()).toMatchObject({ status: 'ready', saving: true });
    expect(game(store)?.career?.season.results).toHaveLength(1);
    await expect(store.nextRace()).rejects.toThrow(RangeError);
    await pending;
    expect(store.getState()).toMatchObject({ saving: false, saveFailed: false });
  });

  it('keeps the game playable when a save fails, and clears the warning after a good save', async () => {
    const { store, slot } = await loaded();
    await store.startCareer('oscar-piastri');

    slot.failing = true;
    await store.nextRace();
    expect(store.getState()).toMatchObject({ saveFailed: true });
    expect(game(store)?.career?.season.results).toHaveLength(1);

    slot.failing = false;
    await store.nextRace();
    expect(store.getState()).toMatchObject({ saveFailed: false });
  });

  it('notifies subscribers on every change, and stops after unsubscribing', async () => {
    const { store } = await loaded();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    await store.startCareer('oscar-piastri');
    unsubscribe();
    await store.nextRace();

    // Once when the game changes, once when its save finishes.
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('actions', () => {
  it('starts a career as the chosen driver, before any race', async () => {
    const { store } = await loaded();

    await store.startCareer('oscar-piastri');

    expect(game(store)?.career?.playerDriverId).toBe('oscar-piastri');
    expect(game(store)?.career?.season.results).toEqual([]);
  });

  it('plays out the same for the same seed', async () => {
    const play = async () => {
      const { store } = await loaded();
      await store.startCareer('oscar-piastri');
      await store.nextRace();
      return game(store);
    };

    expect(await play()).toEqual(await play());
  });

  it('keeps the same state object between changes', async () => {
    const { store } = await loaded();

    expect(store.getState()).toBe(store.getState());
  });

  it('refuses actions before loading finishes', async () => {
    const store = createGameStore(world, () => 1, memorySaveSlot());

    await expect(store.startCareer('oscar-piastri')).rejects.toThrow(RangeError);
  });

  it('reports a refusal by rejecting, never by throwing at the caller', async () => {
    const { store } = await loaded();
    let refused: Promise<void> | undefined;

    expect(() => {
      refused = store.nextRace();
    }).not.toThrow();
    await expect(refused).rejects.toThrow(RangeError);
  });

  it('refuses to race without a career', async () => {
    const { store } = await loaded();

    await expect(store.nextRace()).rejects.toThrow(RangeError);
  });

  it('refuses to race past the end of the season, leaving the state as it was', async () => {
    const { store } = await loaded();
    await store.startCareer('oscar-piastri');
    for (let i = 0; i < world.circuits.length; i++) await store.nextRace();
    const finished = store.getState();

    await expect(store.nextRace()).rejects.toThrow(RangeError);
    expect(store.getState()).toBe(finished);
  });

  it('sims to the end of the season with one save, as if each race had been run', async () => {
    const stepped = await loaded();
    await stepped.store.startCareer('oscar-piastri');
    await stepped.store.nextRace();
    for (let i = 1; i < world.circuits.length; i++) await stepped.store.nextRace();

    const { store, slot } = await loaded();
    await store.startCareer('oscar-piastri');
    await store.nextRace();
    const writes = slot.writes;
    await store.simToSeasonEnd();

    expect(slot.writes).toBe(writes + 1);
    expect(game(store)).toEqual(game(stepped.store));
    expect(deserializeGameState(slot.peek() ?? '')).toEqual(game(store));
  });

  it('refuses to sim without a career or past the end of the season', async () => {
    const { store } = await loaded();
    await expect(store.simToSeasonEnd()).rejects.toThrow(RangeError);

    await store.startCareer('oscar-piastri');
    await store.simToSeasonEnd();
    const finished = store.getState();

    await expect(store.simToSeasonEnd()).rejects.toThrow(RangeError);
    expect(store.getState()).toBe(finished);
  });

  it('sims several seasons for debugging, saving once', async () => {
    const { store, slot } = await loaded();
    await expect(store.simSeasons(2)).rejects.toThrow(RangeError);

    await store.startCareer('oscar-piastri');
    const writes = slot.writes;
    await store.simSeasons(2);

    expect(slot.writes).toBe(writes + 1);
    expect(game(store)?.career?.history.map((s) => s.year)).toEqual([2026]);
    expect(game(store)?.career?.season.year).toBe(2027);
  });

  it('starts the next season once the current one is complete, and saves it', async () => {
    const { store, slot } = await loaded();
    await store.startCareer('oscar-piastri');
    for (let i = 0; i < world.circuits.length; i++) await store.nextRace();

    await store.nextSeason();

    expect(game(store)?.career?.season).toMatchObject({ year: 2027, results: [] });
    expect(game(store)?.career?.history).toHaveLength(1);
    expect(deserializeGameState(slot.peek() ?? '')).toEqual(game(store));
  });

  it("starts the next season with the player's choice of offer", async () => {
    const { store, slot } = await loaded();
    /* Russell's contract ends with 2027. */
    await store.startCareer('george-russell');
    await store.simSeasons(2);
    const finished = game(store);
    const offers = finished && upcomingPlayerMarket(finished)?.offers;
    const last = offers?.at(-1);
    if (!last) throw new Error('Expected Russell to get offers');
    expect(offers?.length).toBeGreaterThan(1);

    await store.nextSeason({ kind: 'sign', teamId: last.teamId });

    expect(teamOfDriver(game(store)?.career?.season ?? never(), 'george-russell')).toBe(
      last.teamId,
    );
    expect(deserializeGameState(slot.peek() ?? '')).toEqual(game(store));
  });

  it('starts the next season without the player when they sit out', async () => {
    const { store } = await loaded();
    await store.startCareer('george-russell');
    await store.simSeasons(2);

    await store.nextSeason(SIT_OUT);

    expect(teamOfDriver(game(store)?.career?.season ?? never(), 'george-russell')).toBeUndefined();
  });

  it('refuses to start the next season mid-season, leaving the state as it was', async () => {
    const { store } = await loaded();
    await expect(store.nextSeason()).rejects.toThrow(RangeError);

    await store.startCareer('oscar-piastri');
    await store.nextRace();
    const midSeason = store.getState();

    await expect(store.nextSeason()).rejects.toThrow(RangeError);
    expect(store.getState()).toBe(midSeason);
  });

  it('retires the player once the season is complete, and saves it', async () => {
    const { store, slot } = await loaded();
    await store.startCareer('oscar-piastri');
    await expect(store.retire()).rejects.toThrow(RangeError);
    for (let i = 0; i < world.circuits.length; i++) await store.nextRace();

    await store.retire();

    const player = game(store)?.career?.world.drivers.find((d) => d.id === 'oscar-piastri');
    expect(player).toMatchObject({ retiredAfter: 2026, retirementReason: 'voluntary' });
    expect(deserializeGameState(slot.peek() ?? '')).toEqual(game(store));
    await expect(store.retire()).rejects.toThrow(RangeError);
  });

  it('deletes a broken save only when asked, leaving no game', async () => {
    const { store, slot } = await loaded(memorySaveSlot('{'));

    await store.deleteSave();

    expect(slot.peek()).toBeNull();
    expect(game(store)).toBeNull();
  });
});
