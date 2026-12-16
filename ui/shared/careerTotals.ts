import type { DriverStats } from '../../engine';

/** A driver's career totals, counting the career's seasons only. */
export interface CareerTotals {
  readonly seasons: number;
  readonly starts: number;
  readonly wins: number;
  readonly podiums: number;
  readonly poles: number;
  readonly titles: number;
}

export function careerTotalsOf(stats: DriverStats): CareerTotals {
  const { seasons, starts, wins, podiums, poles, titles } = stats;
  return { seasons, starts, wins, podiums, poles, titles };
}
