import { describe, expect, it } from 'vitest';
import { createGameState, loadSeedWorld, startCareer } from '../engine';
import { playerSeat } from './playerSeat';

describe('playerSeat', () => {
  it('names the chosen driver and their team', () => {
    const { career } = startCareer(loadSeedWorld(), createGameState(1), 'lewis-hamilton', 2026);
    if (!career) throw new Error('Expected a career');

    expect(playerSeat(career)).toEqual({ driverName: 'Lewis Hamilton', teamName: 'Ferrari' });
  });
});
