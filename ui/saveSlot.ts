import { openDB } from 'idb';

/**
 * Where the single saved game lives, as serialized JSON. Validation and migrations are the
 * engine's job (`deserializeGameState`), so a slot only stores and returns text.
 */
export interface SaveSlot {
  /** Null when nothing is saved. */
  load(): Promise<string | null>;
  save(json: string): Promise<void>;
  clear(): Promise<void>;
}

const STORE = 'saves';
const KEY = 'current';

export function indexedDbSaveSlot(databaseName = 'marbles'): SaveSlot {
  // Opened on first use, not at import time, so a browser without IndexedDB fails in load().
  let db: ReturnType<typeof open> | undefined;
  const open = () =>
    openDB(databaseName, 1, {
      upgrade(database) {
        database.createObjectStore(STORE);
      },
    });
  const database = () => (db ??= open());

  return {
    async load() {
      const value: unknown = await (await database()).get(STORE, KEY);
      if (value === undefined) return null;
      if (typeof value !== 'string') throw new TypeError('The saved game is not text');
      return value;
    },
    async save(json) {
      await (await database()).put(STORE, json, KEY);
    },
    async clear() {
      await (await database()).delete(STORE, KEY);
    },
  };
}
