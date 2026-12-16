import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoreState } from './gameStore';
import { runAction } from './storeAction';

const loading: StoreState = { status: 'loading' };
const ready: StoreState = { status: 'ready', game: null, saving: false, saveFailed: false };

/** A store whose state an action can change, as an accepted store action does before saving. */
const fakeStore = () => {
  let state: StoreState = loading;
  return {
    getState: () => state,
    accept: () => {
      state = ready;
    },
  };
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('runAction', () => {
  it('moves on at once when the action changes the state, before its save finishes', () => {
    const store = fakeStore();
    const onAccepted = vi.fn();
    /* A save that never finishes. */
    const action = vi.fn(() => {
      store.accept();
      return new Promise<void>(() => undefined);
    });

    runAction(store, action, onAccepted);

    expect(action).toHaveBeenCalledOnce();
    expect(onAccepted).toHaveBeenCalledOnce();
  });

  it('stays put and reports the error when the action is refused', async () => {
    const store = fakeStore();
    const onAccepted = vi.fn();
    const refusal = new RangeError('No career has been started');

    runAction(store, () => Promise.reject(refusal), onAccepted);
    await Promise.resolve();

    expect(onAccepted).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('The game refused an action', refusal);
  });

  it('works without a follow-up', async () => {
    const store = fakeStore();

    expect(() =>
      runAction(store, () => {
        store.accept();
        return Promise.resolve();
      }),
    ).not.toThrow();
    await Promise.resolve();
    expect(console.error).not.toHaveBeenCalled();
  });
});
