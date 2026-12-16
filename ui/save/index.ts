/**
 * Public API of the save layer. Import from here, never from its files.
 *
 * Persistence of the single save slot, and the screens and warnings about it.
 */
export { BrokenSave } from './BrokenSave';
export { indexedDbSaveSlot, type SaveSlot } from './saveSlot';
export { SaveWarning } from './SaveWarning';
