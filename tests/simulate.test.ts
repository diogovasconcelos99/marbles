import { describe, expect, it } from 'vitest';
import { createRng, loadSeedWorld, SEED_YEAR, simulateSeason } from '../engine';
import { summariseCareer } from '../scripts/career';
import { summarise } from '../scripts/stats';

const world = loadSeedWorld();

describe('season summary', () => {
  const summary = summarise(world, 20, 1);

  it('hands out exactly one title and one win per race', () => {
    const titles = summary.drivers.reduce((sum, d) => sum + d.titleShare, 0);
    const wins = summary.drivers.reduce((sum, d) => sum + d.avgWins, 0);

    expect(titles).toBeCloseTo(1);
    expect(wins).toBeCloseTo(world.circuits.length);
  });

  it('counts wins from pole and the front row as shares of all races', () => {
    expect(summary.poleWinShare).toBeGreaterThan(0);
    expect(summary.frontRowWinShare).toBeGreaterThanOrEqual(summary.poleWinShare);
    expect(summary.frontRowWinShare).toBeLessThanOrEqual(1);
    expect(summary.averagePlacesMoved).toBeGreaterThan(0);
  });

  it('hands out one pole per race', () => {
    const poles = summary.drivers.reduce((sum, d) => sum + d.avgPoles, 0);

    expect(poles).toBeCloseTo(world.circuits.length);
  });

  it("averages each driver's places gained from the grid over their finishes", () => {
    const oneSeason = summarise(world, 1, 7);
    const { season } = simulateSeason(world, 2026, createRng(7));

    for (const driver of oneSeason.drivers) {
      const gains = season.results.flatMap(({ grid, classified }) => {
        const finish = classified.findIndex((car) => car.driverId === driver.id);
        const start = grid.findIndex((car) => car.driverId === driver.id);
        return finish === -1 ? [] : [start - finish];
      });
      const expected =
        gains.length === 0 ? null : gains.reduce((sum, gain) => sum + gain, 0) / gains.length;

      expect(driver.avgPlacesGained).toBe(expected);
    }
  });

  it('is reproducible', () => {
    expect(summarise(world, 20, 1)).toEqual(summary);
  });
});

describe('career summary', () => {
  const seasonCount = 6;
  const summary = summariseCareer(world, seasonCount, 1);
  const years = Array.from({ length: seasonCount }, (_, index) => SEED_YEAR + index);

  it('follows every driver on the grid through every season', () => {
    expect(summary.driverSkills.map((d) => d.driverId).sort()).toEqual(
      world.entries.map((e) => e.driverId).sort(),
    );
    for (const driver of summary.driverSkills) {
      expect([...driver.skillByYear.keys()]).toEqual(years);
    }
  });

  it('lists drivers by their last skill, highest first', () => {
    const lastSkills = summary.driverSkills.map((d) => d.lastSkill);
    expect(lastSkills).toEqual([...lastSkills].sort((a, b) => b - a));
  });

  it("records each driver's first, last and peak skill", () => {
    for (const driver of summary.driverSkills) {
      const skills = [...driver.skillByYear.values()];
      expect(driver.firstSkill).toBe(skills[0]);
      expect(driver.lastSkill).toBe(skills.at(-1));
      expect(driver.peakSkill).toBe(Math.max(...skills));
      expect(driver.skillByYear.get(driver.peakYear)).toBe(driver.peakSkill);
    }
  });

  it('follows every car through every season', () => {
    expect(summary.carRatings.map((c) => c.teamId)).toEqual(world.teams.map((t) => t.id));
    for (const car of summary.carRatings) {
      expect([...car.ratingByYear.keys()]).toEqual(years);
    }
  });

  it('summarises the grid of each season', () => {
    expect(summary.seasons.map((s) => s.year)).toEqual(years);
    for (const season of summary.seasons) {
      const skills = summary.driverSkills.map((d) => d.skillByYear.get(season.year) ?? 0);
      expect(season.averageSkill).toBeCloseTo(skills.reduce((a, b) => a + b, 0) / skills.length);
      expect(season.bestDriverSkill).toBe(Math.max(...skills));
    }
  });

  it("gives each driver's age in every season and the grid's average age", () => {
    const birthYearOf = (id: string) => world.drivers.find((d) => d.id === id)?.birthYear ?? 0;

    for (const driver of summary.driverSkills) {
      expect([...driver.ageByYear]).toEqual(
        years.map((year) => [year, year - birthYearOf(driver.driverId)]),
      );
    }
    const firstSeasonAges = world.entries.map((e) => SEED_YEAR - birthYearOf(e.driverId));
    expect(summary.seasons[0]?.averageAge).toBeCloseTo(
      firstSeasonAges.reduce((a, b) => a + b, 0) / firstSeasonAges.length,
    );
  });

  it('marks the first season under new regulations', () => {
    const regulationYears = summary.seasons.filter((season) => season.regulationYear);
    expect(regulationYears.map((season) => season.year)).toEqual([2031]);
  });

  it('hands out one drivers title per season, most successful champion first', () => {
    const titles = summary.driverTitles.map((count) => count.titles);
    expect(titles.reduce((a, b) => a + b, 0)).toBe(seasonCount);
    expect(titles).toEqual([...titles].sort((a, b) => b - a));
  });

  it('is reproducible', () => {
    expect(summariseCareer(world, seasonCount, 1)).toEqual(summary);
  });
});
