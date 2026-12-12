import { describe, expect, it } from 'vitest';
import { calendarView } from './calendarView';
import { careerAfter, careerInSecondSeason } from './testing/careers';

describe('calendarView', () => {
  it('lists every round, with only the first one next before any race', () => {
    const rounds = calendarView(careerAfter(0));

    expect(rounds).toHaveLength(23);
    expect(rounds.map((r) => r.status)).toEqual(['next', ...Array<string>(22).fill('upcoming')]);
    expect(
      rounds.every(
        (r) =>
          r.winnerId === null &&
          r.winnerName === null &&
          r.playerGrid === null &&
          r.playerFinish === null,
      ),
    ).toBe(true);
  });

  it('fills in the races already run, then marks the next one', () => {
    const career = careerAfter(3);
    const rounds = calendarView(career);
    const [first] = career.season.results;
    const winnerId = first?.classified[0]?.driverId;

    expect(rounds.slice(0, 5).map((r) => r.status)).toEqual([
      'done',
      'done',
      'done',
      'next',
      'upcoming',
    ]);
    expect(rounds[0]?.country).toBe(career.world.circuits[0]?.country);
    expect(rounds[0]?.winnerId).toBe(winnerId);
    expect(rounds[0]?.winnerName).toBe(career.world.drivers.find((d) => d.id === winnerId)?.name);
  });

  it("gives the player's finish as a position, or DNF", () => {
    const career = careerAfter(23);
    const finishes = calendarView(career).map((r) => r.playerFinish);
    const expected = career.season.results.map((result) => {
      const index = result.classified.findIndex((e) => e.driverId === career.playerDriverId);
      return index < 0 ? 'DNF' : `P${index + 1}`;
    });

    expect(finishes).toEqual(expected);
    expect(finishes.every((f) => /^(P\d+|DNF)$/.test(f ?? ''))).toBe(true);
  });

  it("gives the player's starting position in every race run", () => {
    const career = careerAfter(5);
    const grids = calendarView(career).map((r) => r.playerGrid);
    const expected = career.season.results.map((result) => {
      const index = result.grid.findIndex((e) => e.driverId === career.playerDriverId);
      return `P${index + 1}`;
    });

    expect(grids.slice(0, 5)).toEqual(expected);
    expect(grids.slice(5).every((grid) => grid === null)).toBe(true);
  });

  it('has no next round once the season is complete', () => {
    expect(calendarView(careerAfter(23)).every((r) => r.status === 'done')).toBe(true);
  });
});

describe('calendarView of a past season', () => {
  it('shows that season, every round done', () => {
    const career = careerInSecondSeason();
    const [past] = career.history;
    if (!past) throw new Error('Expected a past season');
    const rounds = calendarView(career, past);

    expect(rounds.every((r) => r.status === 'done')).toBe(true);
    expect(rounds[0]?.winnerId).toBe(past.results[0]?.classified[0]?.driverId);
    expect(calendarView(career)[0]?.status).toBe('done');
    expect(calendarView(career)[1]?.status).toBe('next');
  });
});
