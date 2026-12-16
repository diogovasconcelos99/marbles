import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  constructorStandings,
  overallPace,
  teamOfDriver,
  type ContractOffer,
} from '../../../engine';
import { namesOf } from '../../shared/names';
import { stubById } from '../../testing/engineStubs';
import { fakeCareer, fakeNames } from '../../testing/fakeCareer';
import { offersView } from './offersView';

vi.mock('../../../engine');
vi.mock('../../shared/names');

const career = fakeCareer();
const market = (offers: readonly ContractOffer[], lastChance = false) => ({ offers, lastChance });
const offer = (overrides: Partial<ContractOffer>): ContractOffer => ({
  teamId: 'alpha',
  contractUntil: 2028,
  carRating: 91.4,
  carRank: 1,
  reliability: 0.93,
  teammateIds: [],
  ...overrides,
});

beforeEach(() => {
  stubById();
  vi.mocked(namesOf).mockReturnValue(fakeNames);
  vi.mocked(teamOfDriver).mockReturnValue('beta');
  vi.mocked(overallPace).mockReturnValue(87.5);
  vi.mocked(constructorStandings).mockReturnValue([
    { id: 'alpha', position: 1, points: 30, finishes: [2] },
    { id: 'beta', position: 2, points: 20, finishes: [1] },
  ]);
});

describe('offersView', () => {
  it('is for the season after the finished one, naming the player', () => {
    const view = offersView(career, market([]));

    expect(view).toEqual({
      year: career.season.year + 1,
      driverName: 'Driver bea',
      lastChance: false,
      rows: [],
    });
    expect(teamOfDriver).toHaveBeenCalledWith(career.season, 'bea');
  });

  it("shows each offer with the team's new car and reliability, and its last season", () => {
    const year = career.season.year + 1;
    const [row] = offersView(career, market([offer({ contractUntil: year + 1 })])).rows;

    expect(row).toEqual({
      teamId: 'alpha',
      teamName: 'Team alpha',
      isCurrentTeam: false,
      carRating: 91.4,
      carRank: 1,
      reliability: 0.93,
      lastPosition: 1,
      teammates: [],
      seasons: 2,
      contractUntil: year + 1,
    });
    expect(constructorStandings).toHaveBeenCalledWith(career.season, career.world.points);
  });

  it("marks the player's current team", () => {
    const [row] = offersView(career, market([offer({ teamId: 'beta', carRank: 2 })])).rows;

    expect(row).toMatchObject({ isCurrentTeam: true, lastPosition: 2 });
  });

  it("takes the reliability from the offer, not the finished season's world", () => {
    const [row] = offersView(career, market([offer({ teamId: 'beta', reliability: 0.7 })])).rows;

    expect(row?.reliability).toBe(0.7);
  });

  it('has no last position for a team that did not race the finished season', () => {
    const [row] = offersView(career, market([offer({ teamId: 'newcomer' })])).rows;

    expect(row?.lastPosition).toBeNull();
  });

  it('names the teammates who stay, with their overall pace', () => {
    const [row] = offersView(career, market([offer({ teammateIds: ['ana'] })])).rows;

    expect(row?.teammates).toEqual([{ driverId: 'ana', name: 'Driver ana', overallPace: 87.5 }]);
    expect(overallPace).toHaveBeenCalledWith(career.world.drivers[0]);
  });

  it('refuses a teammate missing from the world, instead of rating them 0', () => {
    expect(() => offersView(career, market([offer({ teammateIds: ['nobody'] })]))).toThrow(
      RangeError,
    );
  });

  it('keeps the order of the offers, best car first', () => {
    const rows = offersView(
      career,
      market([offer({ teamId: 'alpha', carRank: 1 }), offer({ teamId: 'beta', carRank: 2 })]),
    ).rows;

    expect(rows.map((row) => row.teamId)).toEqual(['alpha', 'beta']);
  });

  it("passes on whether it is the player's last chance to find a seat", () => {
    expect(offersView(career, market([], true)).lastChance).toBe(true);
  });
});
