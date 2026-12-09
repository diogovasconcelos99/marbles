import { useSyncExternalStore } from 'react';
import type { GameStore } from './gameStore';

/** Re-renders the component whenever the store changes. */
export function useStoreState(store: GameStore) {
  return useSyncExternalStore(store.subscribe, store.getState);
}
