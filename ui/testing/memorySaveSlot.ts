import type { SaveSlot } from '../saveSlot';

/** A save slot in memory, for tests. Set `failing` to make every call reject. */
export function memorySaveSlot(initial: string | null = null) {
  let saved = initial;
  const slot = {
    failing: false,
    writes: 0,
    peek: () => saved,
    async load() {
      if (slot.failing) throw new Error('Storage unavailable');
      return saved;
    },
    async save(json: string) {
      if (slot.failing) throw new Error('Storage unavailable');
      slot.writes++;
      saved = json;
    },
    async clear() {
      if (slot.failing) throw new Error('Storage unavailable');
      saved = null;
    },
  } satisfies SaveSlot & Record<string, unknown>;
  return slot;
}
