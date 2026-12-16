import { beforeEach, describe, expect, it, vi } from 'vitest';
import { teamOfDriver } from '../../engine';
import { stubById } from '../testing/engineStubs';
import { fakeCareer } from '../testing/fakeCareer';
import { namesOf } from './names';

vi.mock('../../engine');

const career = fakeCareer();

beforeEach(() => {
  stubById();
  vi.mocked(teamOfDriver).mockImplementation((_season, driverId) =>
    driverId === 'bea' ? 'beta' : undefined,
  );
});

describe('namesOf', () => {
  const names = namesOf(career);

  it("looks up drivers, teams and circuits in the career's world", () => {
    expect(names.driver('carl')).toBe('Carl');
    expect(names.team('alpha')).toBe('Alpha');
    expect(names.circuit('south')).toBe('South Park');
    expect(names.circuitCountry('south')).toBe('Sudland');
  });

  it('falls back to the id, or no country, for anything unknown', () => {
    expect(names.driver('zed')).toBe('zed');
    expect(names.team('omega')).toBe('omega');
    expect(names.circuit('west')).toBe('west');
    expect(names.circuitCountry('west')).toBe('');
  });

  it("names a driver's team from the engine's line-up for the season", () => {
    expect(names.teamOfDriver('bea')).toBe('Beta');
    expect(teamOfDriver).toHaveBeenCalledWith(career.season, 'bea');
  });

  it('is empty for a driver without a seat', () => {
    expect(names.teamOfDriver('ana')).toBe('');
  });
});
