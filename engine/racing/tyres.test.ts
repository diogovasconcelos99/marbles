import { describe, expect, it } from 'vitest';
import { MAX_RATING } from '../shared';
import type { TyreBalance } from './balance';
import { lapTime, wearMultiplier, type LapInput } from './tyres';

/*
 * Round tyre values set here, so retuning balance.json cannot break these tests and each expected
 * time can be worked out by hand.
 */
const tyres: TyreBalance = {
  referenceLapInSeconds: 90,
  pacePointInSeconds: 0.1,
  stressWearFactor: 2,
  compounds: {
    soft: {
      paceOffsetInSeconds: 0,
      wearInSecondsPerLap: 0.1,
      cliffLap: 10,
      dropOffInSecondsPerLap: 1,
    },
    medium: {
      paceOffsetInSeconds: 0.5,
      wearInSecondsPerLap: 0.05,
      cliffLap: 20,
      dropOffInSecondsPerLap: 0.5,
    },
    hard: {
      paceOffsetInSeconds: 1,
      wearInSecondsPerLap: 0.02,
      cliffLap: 40,
      dropOffInSecondsPerLap: 0.25,
    },
  },
};

/** A fresh soft at a circuit of the reference stress (wear multiplier 1), on the top pace and with no noise. */
const lap = (overrides: Partial<LapInput> = {}) =>
  lapTime(
    {
      pace: MAX_RATING,
      compound: 'soft',
      tyreAge: 0,
      circuitWearMultiplier: 1,
      noise: 0,
      ...overrides,
    },
    tyres,
  );

/** Lap times over a stint, from tyre age 0. */
const stint = (laps: number, overrides: Partial<LapInput> = {}) =>
  Array.from({ length: laps }, (_, tyreAge) => lap({ ...overrides, tyreAge }));

/** How much each lap is slower than the one before it. */
const lapToLap = (times: readonly number[]) =>
  times.slice(1).map((time, i) => time - (times[i] ?? 0));

describe('lapTime', () => {
  it('is the reference lap for the top pace on fresh softs with no noise', () => {
    expect(lap()).toBe(90);
  });

  it('adds the pace point value for each point of pace below the top', () => {
    expect(lap({ pace: MAX_RATING - 10 })).toBeCloseTo(91);
    expect(lap({ pace: 80 }) - lap({ pace: 81 })).toBeCloseTo(0.1);
  });

  it('adds the compound pace offset on fresh tyres, so softer compounds start faster', () => {
    expect(lap({ compound: 'medium' })).toBeCloseTo(90.5);
    expect(lap({ compound: 'hard' })).toBeCloseTo(91);
  });

  it('adds the noise as it is', () => {
    expect(lap({ noise: -0.3 })).toBeCloseTo(89.7);
  });

  it('slows by the same wear every lap before the cliff', () => {
    for (const step of lapToLap(stint(11))) expect(step).toBeCloseTo(0.1);
  });

  it('slows by the wear plus the drop-off every lap past the cliff', () => {
    expect(lap({ tyreAge: 15 })).toBeCloseTo(90 + 0.1 * 15 + 1 * 5);
    for (const step of lapToLap(stint(20)).slice(10)) expect(step).toBeCloseTo(1.1);
  });

  it('never gets faster as the tyres age', () => {
    for (const compound of ['soft', 'medium', 'hard'] as const) {
      for (const step of lapToLap(stint(60, { compound }))) expect(step).toBeGreaterThanOrEqual(0);
    }
  });

  it('lets a harder compound overtake a softer one once both have worn', () => {
    expect(lap({ compound: 'soft', tyreAge: 15 })).toBeGreaterThan(
      lap({ compound: 'medium', tyreAge: 15 }),
    );
    expect(lap({ compound: 'medium', tyreAge: 30 })).toBeGreaterThan(
      lap({ compound: 'hard', tyreAge: 30 }),
    );
  });

  it('wears tyres faster and reaches the cliff sooner at a circuit harder on tyres', () => {
    /* At stress 4 the wear doubles, so the soft's cliff of 10 worn laps comes at tyre age 5. */
    const harsh = { circuitWearMultiplier: wearMultiplier(4, tyres) };
    expect(lap({ ...harsh, tyreAge: 4 })).toBeCloseTo(90 + 0.1 * 8);
    expect(lap({ ...harsh, tyreAge: 6 })).toBeCloseTo(90 + 0.1 * 12 + 1 * 2);
    expect(lap({ ...harsh, tyreAge: 6 })).toBeGreaterThan(lap({ tyreAge: 6 }));
  });
});

describe('wearMultiplier', () => {
  it('is 1 at the reference stress', () => {
    expect(wearMultiplier(3, tyres)).toBe(1);
  });

  it('multiplies by the factor for each step above it and divides for each step below', () => {
    expect([1, 2, 3, 4, 5].map((stress) => wearMultiplier(stress, tyres))).toEqual([
      0.25, 0.5, 1, 2, 4,
    ]);
  });
});
