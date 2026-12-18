/**
 * A small, fixed world for the engine's unit tests, so they do not depend on the seed data.
 * Retuning `balance.json` or re-rating a driver on a `data/…` branch must never break a unit
 * test: a test that cares about a value sets it itself. The seed data has its own tests
 * (`world.test.ts`, the snapshots and the simulate checks).
 */
import type { Driver } from '../driver';
import type { Seat } from '../market';
import { worldSchema, type Balance, type World } from '../world';

/** The first season of the fake world, like the seed data's. */
export const FAKE_YEAR = 2026;

/** A copy of the balance as it was when this fixture was written, kept fixed on purpose. */
export const fakeBalance: Balance = {
  weights: { car: 0.7, driver: 0.3 },
  raceNoise: 2,
  qualifyingNoise: 1.5,
  qualifyingFailureShare: 0.2,
  overtakingMargin: 1.5,
  lapNoiseInSeconds: 0.15,
  start: { gapInSecondsPerGridSlot: 0.25 },
  overtaking: { gapThresholdInSeconds: 1, paceDeltaInSeconds: 0.8, followingGapInSeconds: 0.3 },
  tyres: {
    referenceLapInSeconds: 90,
    pacePointInSeconds: 0.12,
    stressWearFactor: 1.45,
    compounds: {
      soft: {
        paceOffsetInSeconds: 0,
        wearInSecondsPerLap: 0.07,
        cliffLap: 21,
        dropOffInSecondsPerLap: 0.6,
      },
      medium: {
        paceOffsetInSeconds: 0.55,
        wearInSecondsPerLap: 0.04,
        cliffLap: 34,
        dropOffInSecondsPerLap: 0.45,
      },
      hard: {
        paceOffsetInSeconds: 1,
        wearInSecondsPerLap: 0.025,
        cliffLap: 49,
        dropOffInSecondsPerLap: 0.35,
      },
    },
  },
  pitRules: { minimumDryCompounds: 2 },
  aiStrategy: { planWindowInSeconds: 2, maxStopLapShift: 1 },
  seasonForm: 2.5,
  development: {
    yearlySwing: 1,
    regulationSwing: 4,
    firstRegulationYear: 2031,
    regulationEvery: 5,
    catchUpRate: 0.1,
    newRegulationsAverage: 81.5,
    newRegulationsSpread: 9,
    newRegulationsMaxRating: 95,
    minCarRating: 60,
  },
  ageing: {
    growthReferenceAge: 18,
    growthAtReferenceAge: 3.5,
    peakFromAge: 27,
    declineFromAge: 33,
    declineReferenceAge: 48,
    declineAtReferenceAge: 2.5,
    growthReferenceGap: 20,
  },
  retirement: {
    fromAge: 33,
    referenceAge: 49,
    chanceAtReferenceAge: 0.8,
    alwaysFromAge: 50,
    skillHalvingGap: 2,
    maxChance: 0.95,
  },
  market: {
    projectionSeasons: 3,
    loyaltyBonus: 2.5,
    switchMargin: 2,
    candidateNoise: 1,
    prospectsPerYear: 4,
    seatlessOffSeasonsToRetire: 3,
  },
  contracts: { maxYears: 5, skillRange: 8, peakAge: 30, ageSpread: 5, lengthNoise: 0.4 },
  rookies: {
    youngestAge: 18,
    oldestAge: 21,
    oldestAgeOdds: 2.5,
    racePaceAverage: 78,
    racePaceSpread: 5.5,
    maxRacePace: 99,
    qualifyingPaceOffset: 3,
  },
};

const fakeDriver = (
  id: string,
  nationality: string,
  birthYear: number,
  debutYear: number,
  racePace: number,
  qualifyingPace: number,
): Driver => ({
  id,
  name: id
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' '),
  nationality,
  birthYear,
  debutYear,
  racePace,
  qualifyingPace,
});

const seat = (driverId: string, teamId: string, contractUntil: number): Seat => ({
  driverId,
  teamId,
  contractUntil,
});

/**
 * Four teams of two, from a front-runner to a backmarker, with drivers of every age and level and
 * contracts that end in different years. Three circuits keep seasons short.
 */
export const fakeWorld: World = worldSchema.parse({
  teams: [
    { id: 'alpha', name: 'Alpha', carRating: 90, reliability: 0.92 },
    { id: 'beta', name: 'Beta', carRating: 86, reliability: 0.9 },
    { id: 'gamma', name: 'Gamma', carRating: 81, reliability: 0.88 },
    { id: 'delta', name: 'Delta', carRating: 76, reliability: 0.85 },
  ],
  drivers: [
    fakeDriver('ana-alves', 'Portugal', 1998, 2018, 90, 91),
    fakeDriver('bea-brown', 'United Kingdom', 2004, 2024, 84, 86),
    fakeDriver('carl-costa', 'Portugal', 1990, 2010, 87, 85),
    fakeDriver('dan-davis', 'United Kingdom', 2001, 2021, 82, 82),
    fakeDriver('eva-evans', 'United Kingdom', 1985, 2005, 83, 80),
    fakeDriver('filipe-faria', 'Portugal', 2006, 2026, 79, 80),
    fakeDriver('gus-green', 'United Kingdom', 1995, 2016, 78, 77),
    fakeDriver('hugo-horta', 'Portugal', 2003, 2025, 76, 78),
  ],
  circuits: [
    {
      id: 'north',
      name: 'North Ring',
      country: 'Portugal',
      laps: 60,
      pitLossInSeconds: 20,
      tyreStress: 3,
    },
    {
      id: 'south',
      name: 'South Park',
      country: 'United Kingdom',
      laps: 52,
      pitLossInSeconds: 22,
      tyreStress: 5,
    },
    {
      id: 'east',
      name: 'East Loop',
      country: 'Portugal',
      laps: 70,
      pitLossInSeconds: 18,
      tyreStress: 1,
    },
  ],
  entries: [
    seat('ana-alves', 'alpha', 2028),
    seat('bea-brown', 'alpha', 2026),
    seat('carl-costa', 'beta', 2026),
    seat('dan-davis', 'beta', 2027),
    seat('eva-evans', 'gamma', 2026),
    seat('filipe-faria', 'gamma', 2027),
    seat('gus-green', 'delta', 2026),
    seat('hugo-horta', 'delta', 2028),
  ],
  balance: fakeBalance,
  points: { race: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1] },
  nationalities: [
    {
      nationality: 'United Kingdom',
      weight: 3,
      firstNames: ['Jack', 'Sam', 'Tom'],
      surnames: ['Ward', 'Hale', 'Moss'],
    },
    {
      nationality: 'Portugal',
      weight: 1,
      firstNames: ['Rui', 'Tiago', 'Nuno'],
      surnames: ['Mota', 'Reis', 'Lobo'],
    },
  ],
});
