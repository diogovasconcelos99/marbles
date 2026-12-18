/**
 * A small hand-built career for view tests, so views run on data the test controls instead of a
 * simulated one. Two teams, four drivers, three circuits. Every result is written out by hand.
 */
import type { Career, Entry, RaceResult, Season, World } from '../../engine';

export const ana: Entry = { driverId: 'ana', teamId: 'alpha' };
export const bea: Entry = { driverId: 'bea', teamId: 'alpha' };
export const carl: Entry = { driverId: 'carl', teamId: 'beta' };
export const dan: Entry = { driverId: 'dan', teamId: 'beta' };

export const fakeWorld: World = {
  teams: [
    { id: 'alpha', name: 'Alpha', carRating: 90, reliability: 0.9 },
    { id: 'beta', name: 'Beta', carRating: 80, reliability: 0.85 },
  ],
  drivers: [
    {
      id: 'ana',
      name: 'Ana',
      nationality: 'Spain',
      birthYear: 2000,
      debutYear: 2020,
      racePace: 88,
      qualifyingPace: 90,
    },
    {
      id: 'bea',
      name: 'Bea',
      nationality: 'United Kingdom',
      birthYear: 1995,
      debutYear: 2020,
      racePace: 85,
      qualifyingPace: 84,
    },
    {
      id: 'carl',
      name: 'Carl',
      nationality: 'Germany',
      birthYear: 1990,
      debutYear: 2020,
      racePace: 92,
      qualifyingPace: 91,
    },
    {
      id: 'dan',
      name: 'Dan',
      nationality: 'Italy',
      birthYear: 2004,
      debutYear: 2020,
      racePace: 80,
      qualifyingPace: 82,
    },
  ],
  circuits: [
    {
      id: 'north',
      name: 'North Ring',
      country: 'Norland',
      laps: 60,
      pitLossInSeconds: 20,
      tyreStress: 3,
    },
    {
      id: 'south',
      name: 'South Park',
      country: 'Sudland',
      laps: 52,
      pitLossInSeconds: 22,
      tyreStress: 5,
    },
    {
      id: 'east',
      name: 'East Bay',
      country: 'Estland',
      laps: 70,
      pitLossInSeconds: 18,
      tyreStress: 1,
    },
  ],
  entries: [ana, bea, carl, dan].map((entry) => ({ ...entry, contractUntil: 2027 })),
  /* Views never read the tuning; the engine functions that do are mocked in view tests. */
  balance: {} as World['balance'],
  points: { race: [10, 6, 4, 3] },
  nationalities: [],
};

export const fakeRace = (
  circuitId: string,
  grid: readonly Entry[],
  classified: readonly Entry[],
  retired: readonly Entry[] = [],
): RaceResult => ({ circuitId, grid, classified, retired });

/** A season of the fake world with the results given, raced at its three circuits in order. */
export const fakeSeason = (
  year: number,
  results: readonly RaceResult[],
  overrides: Partial<Season> = {},
): Season => ({
  year,
  calendar: ['north', 'south', 'east'],
  entries: [ana, bea, carl, dan],
  form: { drivers: { ana: 1.5, bea: -0.5, carl: 0, dan: 2 } },
  ratings: {
    cars: {
      alpha: { carRating: 90, reliability: 0.9 },
      beta: { carRating: 80, reliability: 0.85 },
    },
    race: { ana: 88, bea: 85, carl: 92, dan: 80 },
    qualifying: { ana: 90, bea: 84, carl: 91, dan: 82 },
  },
  results,
  ...overrides,
});

/** 2026: complete. */
export const pastSeason = fakeSeason(2026, [
  fakeRace('north', [ana, carl, bea, dan], [ana, carl, bea, dan]),
  fakeRace('south', [carl, ana, dan, bea], [carl, ana, dan], [bea]),
  fakeRace('east', [ana, bea, carl, dan], [bea, ana, carl, dan]),
]);

/** 2027: two races of three. Bea, the player, starts first then third. */
export const currentSeason = fakeSeason(2027, [
  fakeRace('north', [bea, ana, carl, dan], [ana, bea, carl], [dan]),
  fakeRace('south', [carl, dan, bea, ana], [carl, ana], [bea, dan]),
]);

/** A career as Bea, two races into its second season. */
export const fakeCareer = (overrides: Partial<Career> = {}): Career => ({
  playerDriverId: 'bea',
  world: fakeWorld,
  season: currentSeason,
  history: [pastSeason],
  ...overrides,
});

/**
 * A stand-in for `namesOf`: every name says what it is and whose it is, so a test can see which
 * lookup a view used without depending on the real one.
 */
export const fakeNames = {
  driver: (id: string) => `Driver ${id}`,
  team: (id: string) => `Team ${id}`,
  circuit: (id: string) => `Circuit ${id}`,
  circuitCountry: (id: string) => `Country ${id}`,
  teamOfDriver: (driverId: string) => `Team of ${driverId}`,
};
