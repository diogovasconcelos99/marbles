/**
 * Vitest's 5-second default is too short for tests that run the real engine at length, above all
 * on a busy CI runner. They use this instead.
 */
export const LONG_TEST_TIMEOUT_MS = 30_000;
