import { describe, expect, it } from 'vitest';
import { MAX_OPEN_PROFILES, openProfile, profileKey, type Profile } from './profileStack';

const driver = (id: string): Profile => ({ kind: 'driver', id });
const team = (id: string): Profile => ({ kind: 'team', id });

describe('openProfile', () => {
  it('stacks a new profile on top', () => {
    expect(openProfile([driver('ana')], team('alpha'))).toEqual([driver('ana'), team('alpha')]);
  });

  it('returns to a profile already open instead of looping', () => {
    const open = [driver('ana'), team('alpha')];

    expect(openProfile(open, driver('ana'))).toEqual([driver('ana')]);
    expect(openProfile(open, team('alpha'))).toEqual(open);
  });

  it('tells a driver and a team with the same id apart', () => {
    expect(openProfile([driver('x')], team('x'))).toEqual([driver('x'), team('x')]);
  });

  it(`keeps at most ${MAX_OPEN_PROFILES} open, dropping the oldest`, () => {
    let open: Profile[] = [];
    for (const id of ['a', 'b', 'c', 'd', 'e']) open = openProfile(open, driver(id));

    expect(open).toEqual([driver('c'), driver('d'), driver('e')]);
  });
});

describe('profileKey', () => {
  it('differs between two profiles of the same kind', () => {
    expect(profileKey(driver('ana'))).not.toBe(profileKey(driver('bea')));
  });

  it('differs between a driver and a team with the same id', () => {
    expect(profileKey(driver('x'))).not.toBe(profileKey(team('x')));
  });

  it('is the same for the same profile', () => {
    expect(profileKey(driver('ana'))).toBe(profileKey(driver('ana')));
  });
});
