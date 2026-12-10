import { describe, expect, it } from 'vitest';
import { constructorStandings, driverStandings } from '../engine';
import { standingsView } from './standingsView';
import { careerAfter } from './viewTestCareer';

describe('standingsView', () => {
  const career = careerAfter(5);
  const view = standingsView(career);

  it('follows the engine standings, with names and wins', () => {
    const engine = driverStandings(career.season, career.world.points);

    expect(view.drivers.map((r) => [r.id, r.position, r.points])).toEqual(
      engine.map((r) => [r.id, r.position, r.points]),
    );
    expect(view.drivers.find((r) => r.id === 'lando-norris')).toMatchObject({
      name: 'Lando Norris',
      teamName: 'McLaren',
    });
    expect(view.constructors.map((r) => r.id)).toEqual(
      constructorStandings(career.season, career.world.points).map((r) => r.id),
    );
  });

  it('counts wins once per race in each table', () => {
    const total = (rows: readonly { wins: number }[]) => rows.reduce((sum, r) => sum + r.wins, 0);

    expect(total(view.drivers)).toBe(5);
    expect(total(view.constructors)).toBe(5);
  });

  it("marks the player's driver and the player's team, and nothing else", () => {
    expect(view.drivers.filter((r) => r.isPlayer).map((r) => r.id)).toEqual(['lando-norris']);
    expect(view.constructors.filter((r) => r.isPlayer).map((r) => r.id)).toEqual(['mclaren']);
  });

  it('adds podiums, DNFs and the debug ratings', () => {
    const norris = view.drivers.find((r) => r.id === 'lando-norris');
    const mclaren = view.constructors.find((r) => r.id === 'mclaren');
    const races = (rows: readonly { podiums: number }[]) =>
      rows.reduce((sum, r) => sum + r.podiums, 0);

    expect(races(view.drivers)).toBe(15);
    expect(races(view.constructors)).toBe(15);
    expect(norris?.debug).toMatchObject({
      rating: 91,
      form: career.season.form.drivers['lando-norris'],
    });
    expect(mclaren?.debug).toMatchObject({ rating: 88, reliability: 0.89 });
    expect(view.drivers.map((r) => r.debug.expected).sort((a, b) => a - b)).toEqual(
      view.drivers.map((_, i) => i + 1),
    );
  });

  it('is complete only after the last race', () => {
    expect(view.complete).toBe(false);
    expect(standingsView(careerAfter(23)).complete).toBe(true);
  });
});
