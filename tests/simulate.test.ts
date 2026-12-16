import { describe, expect, it } from 'vitest';
import {
  careerSeasons,
  careerStats,
  constructorStandings,
  createGameState,
  createRng,
  loadSeedWorld,
  SEED_YEAR,
  simulateSeason,
  simulateSeasons,
  startCareer,
  teamOfDriver,
} from '../engine';
import { STAR_RACE_PACE, summariseCareer, summariseCareers } from '../scripts/career';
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

  it("takes each driver's race and qualifying head-to-head with their teammate from the engine's stats", () => {
    const oneSeason = summarise(world, 1, 7);
    const { season } = simulateSeason(world, 2026, createRng(7));
    const stats = careerStats([season], world.points);

    for (const driver of oneSeason.drivers) {
      const headToHead = stats.drivers.get(driver.id)?.headToHead;
      expect(driver.aheadOfTeammate).toBe(headToHead?.racesAhead);
      expect(driver.behindTeammate).toBe(headToHead?.racesBehind);
      expect(driver.qualifyingAheadOfTeammate).toBe(headToHead?.qualifyingAhead);
      expect(driver.qualifyingBehindTeammate).toBe(headToHead?.qualifyingBehind);
    }
  });

  it('lists every team, most constructors titles first, with one title, win and pole per race between them', () => {
    expect(summary.teams.map((t) => t.id).sort()).toEqual(world.teams.map((t) => t.id).sort());
    const titleShares = summary.teams.map((t) => t.titleShare);
    expect(titleShares).toEqual([...titleShares].sort((a, b) => b - a));

    const sum = (pick: (team: (typeof summary.teams)[number]) => number) =>
      summary.teams.reduce((total, team) => total + pick(team), 0);
    expect(sum((t) => t.titleShare)).toBeCloseTo(1);
    expect(sum((t) => t.avgWins)).toBeCloseTo(world.circuits.length);
    expect(sum((t) => t.avgPoles)).toBeCloseTo(world.circuits.length);
  });

  it("counts each team's points and retirements from its cars", () => {
    const oneSeason = summarise(world, 1, 7);
    const { season } = simulateSeason(world, 2026, createRng(7));

    for (const team of oneSeason.teams) {
      const retirements = season.results.flatMap(({ retired }) =>
        retired.filter((car) => car.teamId === team.id),
      );
      const standing = constructorStandings(season, world.points).find((row) => row.id === team.id);

      expect(team.avgDnfs).toBe(retirements.length);
      expect(team.avgPoints).toBe(standing?.points ?? 0);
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

  /* The same career played the plain way, as the truth the summary is checked against. */
  const playerDriverId = world.entries[0]?.driverId ?? '';
  const played = simulateSeasons(
    startCareer(world, createGameState(1), playerDriverId, SEED_YEAR),
    seasonCount,
  ).career;
  if (!played) throw new Error('Expected a career');
  const seasons = careerSeasons(played);
  /** The years a driver was entered. */
  const yearsRacedBy = (driverId: string) =>
    seasons
      .filter((season) => teamOfDriver(season, driverId) !== undefined)
      .map((season) => season.year);
  const racedIds = [...new Set(seasons.flatMap((s) => s.entries.map((e) => e.driverId)))];

  it('plays the same career as simulateSeasons', () => {
    expect(summary.world).toEqual(played.world);
  });

  it('follows every driver who raced through every season they were on the grid', () => {
    expect(summary.driverRacePaces.map((d) => d.driverId).sort()).toEqual(racedIds.sort());
    for (const driver of summary.driverRacePaces) {
      expect([...driver.paceByYear.keys()]).toEqual(yearsRacedBy(driver.driverId));
    }
  });

  it.each([
    ['race', 'driverRacePaces'],
    ['qualifying', 'driverQualifyingPaces'],
  ] as const)('lists drivers by their last %s pace, highest first', (_session, key) => {
    const lastPaces = summary[key].map((d) => d.lastPace);
    expect(lastPaces).toEqual([...lastPaces].sort((a, b) => b - a));
  });

  it.each([
    ['race', 'driverRacePaces'],
    ['qualifying', 'driverQualifyingPaces'],
  ] as const)("records each driver's first, last and peak %s pace", (_session, key) => {
    for (const driver of summary[key]) {
      const paces = [...driver.paceByYear.values()];
      expect(driver.firstPace).toBe(paces[0]);
      expect(driver.lastPace).toBe(paces.at(-1));
      expect(driver.peakPace).toBe(Math.max(...paces));
      expect(driver.paceByYear.get(driver.peakYear)).toBe(driver.peakPace);
    }
  });

  it('takes qualifying pace from the qualifying ratings of each season', () => {
    const [first] = summary.driverQualifyingPaces;
    if (!first) throw new Error('Expected a driver');
    const seeded = world.drivers.find((d) => d.id === first.driverId);

    expect(first.paceByYear.get(SEED_YEAR)).toBe(seeded?.qualifyingPace);
  });

  it('follows every car through every season', () => {
    const teamIds = (ids: readonly string[]) => [...ids].sort();
    expect(teamIds(summary.carRatings.map((c) => c.teamId))).toEqual(
      teamIds(world.teams.map((t) => t.id)),
    );
    for (const car of summary.carRatings) {
      expect([...car.ratingByYear.keys()]).toEqual(years);
    }
  });

  it('summarises the grid of each season', () => {
    expect(summary.seasons.map((s) => s.year)).toEqual(years);
    const pacesIn = (histories: typeof summary.driverRacePaces, year: number) =>
      histories.flatMap((d) => {
        const pace = d.paceByYear.get(year);
        return pace === undefined ? [] : [pace];
      });
    for (const season of summary.seasons) {
      const racePaces = pacesIn(summary.driverRacePaces, season.year);
      expect(racePaces).toHaveLength(world.entries.length);
      expect(season.averageRacePace).toBeCloseTo(
        racePaces.reduce((a, b) => a + b, 0) / racePaces.length,
      );
      expect(season.bestDriverRacePace).toBe(Math.max(...racePaces));

      const qualifyingPaces = pacesIn(summary.driverQualifyingPaces, season.year);
      expect(season.averageQualifyingPace).toBeCloseTo(
        qualifyingPaces.reduce((a, b) => a + b, 0) / qualifyingPaces.length,
      );
      expect(season.bestQualifierPace).toBe(Math.max(...qualifyingPaces));
    }
  });

  it("gives each driver's age in every season and the grid's average age", () => {
    const birthYearOf = (id: string) =>
      summary.world.drivers.find((d) => d.id === id)?.birthYear ?? 0;

    for (const driver of summary.driverRacePaces) {
      expect([...driver.ageByYear]).toEqual(
        yearsRacedBy(driver.driverId).map((year) => [year, year - birthYearOf(driver.driverId)]),
      );
    }
    const firstSeasonAges = world.entries.map((e) => SEED_YEAR - birthYearOf(e.driverId));
    expect(summary.seasons[0]?.averageAge).toBeCloseTo(
      firstSeasonAges.reduce((a, b) => a + b, 0) / firstSeasonAges.length,
    );
  });

  it('lists every retirement as the driver raced their last season, and counts them by season', () => {
    const retired = summary.world.drivers.filter((d) => d.retiredAfter !== undefined);
    expect(summary.retirements.map((r) => r.driverId).sort()).toEqual(
      retired.map((d) => d.id).sort(),
    );
    for (const retirement of summary.retirements) {
      const pace = summary.driverRacePaces.find((d) => d.driverId === retirement.driverId);
      expect(retirement.racePace).toBe(pace?.paceByYear.get(retirement.lastSeason));
      expect(retirement.age).toBe(pace?.ageByYear.get(retirement.lastSeason));
    }
    for (const season of summary.seasons) {
      const inOffSeasonAfter = summary.retirements.filter(
        (r) => r.offSeasonBefore === season.year + 1,
      );
      expect(season.retirements).toBe(inOffSeasonAfter.filter((r) => !r.withoutSeat).length);
      expect(season.seatlessRetirements).toBe(inOffSeasonAfter.filter((r) => r.withoutSeat).length);
    }
    for (const r of summary.retirements) {
      expect(r.seasonsOut).toBe(r.offSeasonBefore - 1 - r.lastSeason);
      if (r.withoutSeat)
        expect(r.seasonsOut).toBe(world.balance.market.seatlessOffSeasonsToRetire - 1);
    }
  });

  it('lists every rookie with their debut and peak, and counts them by season', () => {
    expect(summary.rookies.length).toBeGreaterThan(0);
    for (const rookie of summary.rookies) {
      const pace = summary.driverRacePaces.find((d) => d.driverId === rookie.driverId);
      expect(rookie.racePace).toBe(pace?.paceByYear.get(rookie.debutYear));
      expect(rookie.peakRacePace).toBe(pace?.peakPace);
    }
    for (const season of summary.seasons) {
      expect(season.rookies).toBe(
        summary.rookies.filter((r) => r.debutYear === season.year).length,
      );
    }
    expect(summary.seasons[0]?.rookies).toBe(0);
  });

  it('lists every signing of every winter by kind, with its length', () => {
    const offSeasonYears = years.slice(1);
    expect([...new Set(summary.signings.map((x) => x.year))]).toEqual(
      expect.arrayContaining(offSeasonYears),
    );
    for (const signing of summary.signings) {
      const season = seasons.find((x) => x.year === signing.year);
      const before = seasons.find((x) => x.year === signing.year - 1);
      expect(season && teamOfDriver(season, signing.driverId)).toBe(signing.teamId);
      expect(signing.years).toBeGreaterThanOrEqual(1);
      const lastTeam = before && teamOfDriver(before, signing.driverId);
      const debut = played.world.drivers.find((d) => d.id === signing.driverId)?.debutYear;
      const expected =
        debut === signing.year
          ? 'rookie'
          : lastTeam === undefined
            ? 'return'
            : lastTeam === signing.teamId
              ? 'renewal'
              : 'move';
      expect(signing.kind).toBe(expected);
    }
  });

  it('gives the contract length of every AI seat raced on a contract signed in the career', () => {
    const covered = seasons.flatMap((season) =>
      season.entries.flatMap(({ driverId, teamId }) => {
        const signing = summary.signings.findLast(
          (x) => x.driverId === driverId && x.teamId === teamId && x.year <= season.year,
        );
        return signing && signing.year + signing.years > season.year ? [signing.years] : [];
      }),
    );
    expect(summary.seatContractYears).toEqual(covered);
    expect(summary.seatContractYears.length).toBeGreaterThan(0);
  });

  it('counts team changes, drops and free agents of each season', () => {
    for (const season of summary.seasons.slice(1)) {
      const raced = seasons.find((x) => x.year === season.year);
      const before = seasons.find((x) => x.year === season.year - 1);
      if (!raced || !before) throw new Error('Expected both seasons');
      const dropped = summary.seatLosses.filter((loss) => loss.year === season.year);
      expect(season.dropped).toBe(dropped.length);
      for (const loss of dropped) {
        expect(teamOfDriver(before, loss.driverId)).toBe(loss.fromTeamId);
        expect(teamOfDriver(raced, loss.driverId)).toBeUndefined();
      }
      const changes = summary.signings.filter(
        (x) =>
          x.year === season.year &&
          (x.kind === 'move' || (x.kind === 'return' && x.fromTeamId !== x.teamId)),
      );
      expect(season.teamChanges).toBe(changes.length);
    }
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

describe('careers summary', () => {
  const seasonCount = 20;
  const seeds = [1, 2, 3];
  const careers = seeds.map((seed) => summariseCareer(world, seasonCount, seed));
  const summary = summariseCareers(world, seasonCount, seeds);

  it('counts every retirement and rookie of every career by age', () => {
    const total = (counts: ReadonlyMap<number, number>) =>
      [...counts.values()].reduce((a, b) => a + b, 0);
    expect(total(summary.retirementsByAge)).toBe(
      careers.reduce((sum, c) => sum + c.retirements.length, 0),
    );
    expect(total(summary.rookiesByAge)).toBe(careers.reduce((sum, c) => sum + c.rookies.length, 0));
    expect(total(summary.seatlessRetirementsByAge)).toBe(
      careers.reduce((sum, c) => sum + c.retirements.filter((r) => r.withoutSeat).length, 0),
    );
  });

  it('counts every move by car rating gain, each once', () => {
    const moves = careers.flatMap((c) => c.signings).filter((x) => x.kind === 'move');
    const counted = summary.movesByCarRatingGain.reduce((sum, range) => sum + range.moves, 0);
    expect(counted).toBe(moves.length);
    const [worse] = summary.movesByCarRatingGain;
    expect(worse?.moves).toBe(moves.filter((x) => (x.carRatingGain ?? 0) < 0).length);
  });

  it('counts every AI contract by length and by age on signing', () => {
    const signings = careers.flatMap((c) => c.signings);
    const total = (counts: ReadonlyMap<number, number>) =>
      [...counts.values()].reduce((a, b) => a + b, 0);
    expect(total(summary.contractsByYears)).toBe(signings.length);
    expect(total(summary.seatsByContractYears)).toBe(
      careers.reduce((sum, c) => sum + c.seatContractYears.length, 0),
    );
    expect(summary.contractsByAge.reduce((sum, range) => sum + range.signings, 0)).toBe(
      signings.length,
    );
    const [youngest] = summary.contractsByAge;
    const young = signings.filter((x) => x.age <= 22);
    expect(youngest?.averageYears).toBeCloseTo(
      young.reduce((sum, x) => sum + x.years, 0) / young.length,
    );
  });

  it('only judges debut decades whose rookies all reach their peak age before the end', () => {
    /* Rookies of 2027-2036 arrive at 18 at the youngest and peak at 27, by 2045 at the latest. */
    expect(summary.starYears.map((d) => [d.firstYear, d.lastYear])).toEqual([[2027, 2036]]);
    const [firstStarYears] = summary.starYears;
    const starsPerCareer = careers.map(
      (c) =>
        c.rookies.filter((r) => r.debutYear <= 2036 && r.peakRacePace >= STAR_RACE_PACE).length,
    );
    expect(firstStarYears?.starsPerCareer).toBeCloseTo(
      starsPerCareer.reduce((a, b) => a + b, 0) / seeds.length,
    );
    expect(firstStarYears?.fewestStars).toBe(Math.min(...starsPerCareer));
    expect(firstStarYears?.mostStars).toBe(Math.max(...starsPerCareer));
  });

  it('averages the grid of each season over the careers', () => {
    expect(summary.grid.map((g) => g.year)).toEqual(careers[0]?.seasons.map((s) => s.year));
    const [first] = summary.grid;
    const firstSeasons = careers.map((c) => c.seasons[0]);
    expect(first?.averageAge).toBeCloseTo(
      firstSeasons.reduce((sum, s) => sum + (s?.averageAge ?? 0), 0) / seeds.length,
    );
  });
});
