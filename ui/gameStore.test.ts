import { describe, expect, it, vi } from 'vitest';
import { loadSeedWorld } from '../engine';
import { createGameStore } from './gameStore';

const world = loadSeedWorld();
const newStore = () => createGameStore(world, () => 42);

describe('gameStore', () => {
  it('starts with no game', () => {
    expect(newStore().getState()).toBeNull();
  });

  it('starts a career as the chosen driver, before any race', () => {
    const store = newStore();

    store.startCareer('oscar-piastri');

    expect(store.getState()?.career?.playerDriverId).toBe('oscar-piastri');
    expect(store.getState()?.career?.season.results).toEqual([]);
  });

  it('adds one result per race', () => {
    const store = newStore();
    store.startCareer('oscar-piastri');

    store.nextRace();
    store.nextRace();

    expect(store.getState()?.career?.season.results).toHaveLength(2);
  });

  it('plays out the same for the same seed', () => {
    const play = () => {
      const store = newStore();
      store.startCareer('oscar-piastri');
      store.nextRace();
      return store.getState();
    };

    expect(play()).toEqual(play());
  });

  it('notifies subscribers on every change, and stops after unsubscribing', () => {
    const store = newStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.startCareer('oscar-piastri');
    store.nextRace();
    unsubscribe();
    store.nextRace();

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('keeps the same state object between changes', () => {
    const store = newStore();
    store.startCareer('oscar-piastri');

    expect(store.getState()).toBe(store.getState());
  });

  it('refuses to race without a career', () => {
    expect(() => newStore().nextRace()).toThrow(RangeError);
  });

  it('refuses to race past the end of the season, leaving the state as it was', () => {
    const store = newStore();
    store.startCareer('oscar-piastri');
    for (let i = 0; i < world.circuits.length; i++) store.nextRace();
    const finished = store.getState();

    expect(() => store.nextRace()).toThrow(RangeError);
    expect(store.getState()).toBe(finished);
  });
});
