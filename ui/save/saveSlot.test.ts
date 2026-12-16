import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { indexedDbSaveSlot } from './saveSlot';

let databases = 0;
const freshSlot = () => indexedDbSaveSlot(`test-${++databases}`);

describe('indexedDbSaveSlot', () => {
  it('is empty at first', async () => {
    expect(await freshSlot().load()).toBeNull();
  });

  it('returns what was saved last, also to a new connection', async () => {
    const name = `test-${++databases}`;
    await indexedDbSaveSlot(name).save('{"a":1}');
    await indexedDbSaveSlot(name).save('{"a":2}');

    expect(await indexedDbSaveSlot(name).load()).toBe('{"a":2}');
  });

  it('is empty again after clearing', async () => {
    const slot = freshSlot();
    await slot.save('{}');

    await slot.clear();

    expect(await slot.load()).toBeNull();
  });
});
