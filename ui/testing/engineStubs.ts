import { vi } from 'vitest';
import { byId } from '../../engine';

/**
 * For tests that mock the engine: makes its id lookup a plain search of the list, so those tests
 * can keep building worlds by hand.
 */
export function stubById() {
  vi.mocked(byId).mockImplementation((items, id) => items.find((item) => item.id === id));
}
