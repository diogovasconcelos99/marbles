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
import type { SaveSlot } from '../save';

export type StoreState =
  /** Reading the save at startup. */
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      /** Null when there is no saved game. */
      readonly game: GameState | null;
      /** A save is being written. Actions that change the game wait until it finishes. */
      readonly saving: boolean;
      /** The last save or load failed, so progress may not be kept. */
      readonly saveFailed: boolean;
    }
  /** A save exists but cannot be used. Nothing is deleted until the player asks. */
  | { readonly status: 'broken'; readonly reason: string };

/**
 * The single source of game state. Plain TypeScript with no React, so it can be tested in Node.
 * Every action replaces the state with a new object and notifies subscribers.
 *
 * The game is updated at once, then saved. Actions that change the game are refused while a save
 * is being written, so saves cannot overtake each other.
 *
 * Every action reports a refusal the same way: its promise rejects with a `RangeError` and the state
 * stays as it was. An accepted action has already updated the state when it returns, before its
 * save finishes, so a caller can tell the two apart at once (see `runAction`). A failed save does
 * not reject; it shows as `saveFailed`.
 */
export interface GameStore {
  /** The same object until something changes, as `useSyncExternalStore` requires. */
  getState(): StoreState;
  subscribe(listener: () => void): () => void;
  /** Reads the save. Call once at startup. Never rejects: a broken save shows as `broken`. */
  load(): Promise<void>;
  /** Starts a new career as this driver, replacing any current one, and saves it. */
  startCareer(driverId: string): Promise<void>;
  /**
   * Runs the next race and saves. With a `strategy`, the player's car races that plan; without
   * one, its own AI strategy (see `advanceRace`). Rejects without a career, after the last race,
   * for a plan the engine refuses or while saving.
   */
  nextRace(strategy?: Strategy): Promise<void>;
  /** Runs every remaining race of the season, then saves once. Same guards as `nextRace`. */
  simToSeasonEnd(): Promise<void>;
  /**
   * Debug: completes the next `count` seasons, rolling over between them, then saves once. An
   * unfinished season counts as the first. Rejects without a career or while saving.
   */
  simSeasons(count: number): Promise<void>;
  /**
   * Starts the next season of the career and saves. Rejects unless the current one is complete.
   * If the player is on the market, `choice` is what they do with their offers (see
   * `upcomingPlayerMarket`); without one they sign the offer from the best car, as in simulations.
   */
  nextSeason(choice?: PlayerChoice): Promise<void>;
  /**
   * The player retires by choice after the finished season, and saves. Rejects mid-season, once
   * already retired, without a career or while saving.
   */
  retire(): Promise<void>;
  /** Deletes the save, broken or not, leaving no game. */
  deleteSave(): Promise<void>;
}

export function createGameStore(world: World, newSeed: () => number, slot: SaveSlot): GameStore {
  let state: StoreState = { status: 'loading' };
  const listeners = new Set<() => void>();

  const set = (next: StoreState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  const ready = () => {
    if (state.status !== 'ready') throw new RangeError(`The store is ${state.status}`);
    if (state.saving) throw new RangeError('A save is still being written');
    return state;
  };

  /** The game to act on. Throws while the store is busy, or before any game exists. */
  const playing = () => {
    const { game } = ready();
    if (!game) throw new RangeError('No career has been started');
    return game;
  };

  /** Shows the new game at once, then writes it. A failed write is reported, not thrown. */
  const commit = async (game: GameState) => {
    set({ status: 'ready', game, saving: true, saveFailed: false });
    let saveFailed = false;
    try {
      await slot.save(serializeGameState(game));
    } catch (error) {
      console.error('Could not save the game', error);
      saveFailed = true;
    }
    set({ status: 'ready', game, saving: false, saveFailed });
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async load() {
      let json: string | null;
      try {
        json = await slot.load();
      } catch (error) {
        // Storage is unavailable, for example blocked by the browser. Play on without saving.
        console.error('Could not read the saved game', error);
        set({ status: 'ready', game: null, saving: false, saveFailed: true });
        return;
      }
      if (json === null) {
        set({ status: 'ready', game: null, saving: false, saveFailed: false });
        return;
      }
      try {
        set({
          status: 'ready',
          game: deserializeGameState(json),
          saving: false,
          saveFailed: false,
        });
      } catch (error) {
        console.error('The saved game cannot be loaded', error);
        set({
          status: 'broken',
          reason:
            error instanceof SyntaxError
              ? 'The saved game is damaged.'
              : 'The saved game is damaged or from an incompatible version of Parc Fermé.',
        });
      }
    },
    /*
     * Async, so a refusal by the store or the engine (no career, a season already complete or not
     * yet complete) rejects the promise instead of throwing at the caller. It happens before
     * anything is committed or saved, and `commit` updates the state before its first await.
     */
    async startCareer(driverId) {
      ready();
      await commit(startCareer(world, createGameState(newSeed()), driverId, SEED_YEAR));
    },
    async nextRace(strategy) {
      await commit(advanceRace(playing(), strategy));
    },
    async simToSeasonEnd() {
      await commit(advanceToSeasonEnd(playing()));
    },
    async simSeasons(count) {
      await commit(simulateSeasons(playing(), count));
    },
    async nextSeason(choice) {
      await commit(startNextSeason(playing(), choice && (() => choice)));
    },
    async retire() {
      await commit(retirePlayer(playing()));
    },
    async deleteSave() {
      if (state.status === 'ready') ready();
      let saveFailed = false;
      try {
        await slot.clear();
      } catch (error) {
        console.error('Could not delete the saved game', error);
        saveFailed = true;
      }
      set({ status: 'ready', game: null, saving: false, saveFailed });
    },
  };
}
