import { beforeEach, describe, expect, it, vi } from 'vitest';
import { namesOf } from '../../shared/names';
import { fakeCareer, fakeNames, pastSeason } from '../../testing/fakeCareer';
import { calendarView } from './calendarView';

vi.mock('../../shared/names');

beforeEach(() => {
  vi.mocked(namesOf).mockReturnValue(fakeNames);
});

describe('calendarView', () => {
  const career = fakeCareer();

  it("lists every round: those run with the polesitter, the winner and the player's grid and finish", () => {
    expect(calendarView(career)).toEqual([
      {
        round: 1,
        circuitName: 'Circuit north',
        country: 'Country north',
        status: 'done',
        winnerId: 'ana',
        winnerName: 'Driver ana',
        poleId: 'bea',
        poleName: 'Driver bea',
        playerGrid: 'P1',
        playerFinish: 'P2',
      },
      {
        round: 2,
        circuitName: 'Circuit south',
        country: 'Country south',
        status: 'done',
        winnerId: 'carl',
        winnerName: 'Driver carl',
        poleId: 'carl',
        poleName: 'Driver carl',
        playerGrid: 'P3',
        playerFinish: 'DNF',
      },
      {
        round: 3,
        circuitName: 'Circuit east',
        country: 'Country east',
        status: 'next',
        winnerId: null,
        winnerName: null,
        poleId: null,
        poleName: null,
        playerGrid: null,
        playerFinish: null,
      },
    ]);
  });

  it('gives no grid or finish for races the player was not entered in', () => {
    const benched = fakeCareer({ playerDriverId: 'nobody' });

    for (const round of calendarView(benched)) {
      expect(round.playerGrid).toBeNull();
      expect(round.playerFinish).toBeNull();
    }
  });

  it('marks only the first round next before any race, the rest upcoming', () => {
    const fresh = fakeCareer({ season: { ...career.season, results: [] } });

    expect(calendarView(fresh).map((r) => r.status)).toEqual(['next', 'upcoming', 'upcoming']);
  });

  it('shows a past season, complete with no next round, named from that season', () => {
    const rounds = calendarView(career, pastSeason);

    expect(
      rounds.map((r) => [r.status, r.poleId, r.winnerId, r.playerGrid, r.playerFinish]),
    ).toEqual([
      ['done', 'ana', 'ana', 'P3', 'P3'],
      ['done', 'carl', 'carl', 'P4', 'DNF'],
      ['done', 'ana', 'bea', 'P2', 'P1'],
    ]);
    expect(namesOf).toHaveBeenCalledWith({ world: career.world, season: pastSeason });
  });
});
