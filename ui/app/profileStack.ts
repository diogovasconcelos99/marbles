/** A driver or team profile, opened over the current screen. */
export interface Profile {
  readonly kind: 'driver' | 'team';
  readonly id: string;
}

/** The most profiles kept open, so Back always returns to the screen underneath quickly. */
export const MAX_OPEN_PROFILES = 3;

const same = (a: Profile, b: Profile) => a.kind === b.kind && a.id === b.id;

/**
 * A React key that differs between any two profiles. Rendering a profile with it makes React
 * mount a fresh screen when another profile of the same kind opens, or Back returns to one, so
 * the new page starts at the top with focus on its heading, as every other screen does.
 */
export function profileKey(profile: Profile): string {
  return `${profile.kind}:${profile.id}`;
}

/**
 * Opens `profile` on top of the open ones, without loops or an endless trail:
 * - a profile that is already open is returned to, closing the ones opened after it, so
 *   driver → team → same driver goes back to the first driver page instead of stacking a copy;
 * - past `MAX_OPEN_PROFILES`, the oldest is dropped.
 */
export function openProfile(open: readonly Profile[], profile: Profile): Profile[] {
  const existing = open.findIndex((p) => same(p, profile));
  if (existing >= 0) return open.slice(0, existing + 1);
  return [...open, profile].slice(-MAX_OPEN_PROFILES);
}
