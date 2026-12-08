// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Calendar, type NextRace } from './Calendar';

afterEach(cleanup);

const setup = (nextRace: NextRace | null = { circuitName: 'Test Ring', round: 3, rounds: 20 }) => {
  const callbacks = { onNextRace: vi.fn(), onStandings: vi.fn(), onMenu: vi.fn() };
  render(<Calendar driverName="Ana" teamName="Alpha" nextRace={nextRace} {...callbacks} />);
  return callbacks;
};

describe('Calendar', () => {
  it.each([
    ['Next race', 'onNextRace'],
    ['Standings', 'onStandings'],
    ['Main menu', 'onMenu'],
  ] as const)('%s calls %s and nothing else', (button, expected) => {
    const callbacks = setup();

    fireEvent.click(screen.getByRole('button', { name: button }));

    for (const [name, callback] of Object.entries(callbacks)) {
      expect(callback).toHaveBeenCalledTimes(name === expected ? 1 : 0);
    }
  });

  it('names the next race', () => {
    setup();

    expect(screen.getByText('Next: Test Ring, round 3 of 20')).toBeTruthy();
  });

  it('offers no Next race once the season is complete', () => {
    setup(null);

    expect(screen.queryByRole('button', { name: 'Next race' })).toBeNull();
    expect(screen.getByText('The season is complete.')).toBeTruthy();
  });
});
