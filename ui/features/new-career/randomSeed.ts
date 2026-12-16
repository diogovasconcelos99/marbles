/** A fresh seed for a new game. Randomness starts here: the engine itself is deterministic. */
export function randomSeed(): number {
  const [seed = 0] = crypto.getRandomValues(new Uint32Array(1));
  return seed;
}
