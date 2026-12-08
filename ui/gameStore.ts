import {
  advanceRace,
  createGameState,
  isSeasonComplete,
  SEED_YEAR,
  startCareer,
  type GameState,
  type World,
} from '../engine';

/**
 * The single source of game state. Plain TypeScript with no React, so it can be tested in Node.
 * Every action replaces the state with the engine's next one and notifies subscribers. Save/load
 * will hook in here later.
 */
export interface GameStore {
  /** The same object until an action changes it, as `useSyncExternalStore` requires. */
  getState(): GameState | null;
  subscribe(listener: () => void): () => void;
  /** Starts a new career as this driver, replacing any current one. */
  startCareer(driverId: string): void;
  /** Runs the next race. Throws without a career or when the season is complete. */
  nextRace(): void;
}

export function createGameStore(world: World, newSeed: () => number): GameStore {
  let state: GameState | null = null;
  const listeners = new Set<() => void>();

  const set = (next: GameState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    startCareer(driverId) {
      set(startCareer(world, createGameState(newSeed()), driverId, SEED_YEAR));
    },
    nextRace() {
      if (!state?.career) throw new RangeError('No career has been started');
      if (isSeasonComplete(state.career.season)) {
        throw new RangeError('The season is already complete');
      }
      set(advanceRace(state));
    },
  };
}
