// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tableRows } from '../../testing/tables';
import { TeamProfile } from './TeamProfile';
import type { TeamProfileView } from './teamProfileView';

afterEach(cleanup);

const ana = { driverId: 'ana', name: 'Ana' };
const bea = { driverId: 'bea', name: 'Bea' };
const profile: TeamProfileView = {
  teamId: 'alpha',
  name: 'Alpha',
  isPlayerTeam: true,
  drivers: [ana, bea],
  info: [
    ['Season', '2027'],
    ['Car rating (debug)', '88'],
  ],
  totals: [
    ['Wins', '12'],
    ['One-twos', '3'],
  ],
  seasons: [
    {
      year: 2026,
      drivers: [ana, bea],
      position: 1,
      points: 600,
      wins: 12,
      podiums: 25,
      oneTwos: 3,
      dnfs: 4,
      poles: 7,
      carRating: 90.4,
      carRank: 1,
      reliability: 0.92,
      expected: 2,
      complete: true,
    },
    {
      year: 2027,
      drivers: [ana, bea],
      position: 3,
      points: 40,
      wins: 0,
      podiums: 1,
      oneTwos: 0,
      dnfs: 1,
      poles: 1,
      carRating: 88.15,
      carRank: 3,
      reliability: 0.92,
      expected: 3,
      complete: false,
    },
  ],
};

const setup = (view = profile) => {
  const callbacks = { onDriver: vi.fn(), onBack: vi.fn(), onClose: vi.fn() };
  render(<TeamProfile profile={view} {...callbacks} />);
  return callbacks;
};

describe('TeamProfile', () => {
  it("names the team and this season's drivers", () => {
    setup();

    expect(screen.queryByRole('heading', { name: 'Alpha' })).not.toBeNull();
    expect(screen.getByText(/Your team\./).textContent).toBe('Your team. Drivers: Ana, Bea.');
  });

  it('shows this season, the career totals and every season with its ratings', () => {
    setup();

    expect(tableRows('This season')).toEqual([
      ['Season', '2027'],
      ['Car rating (debug)', '88'],
    ]);
    expect(tableRows('Career')).toEqual([
      ['Wins', '12'],
      ['One-twos', '3'],
    ]);
    expect(tableRows('Season by season').slice(1)).toEqual([
      ['2026', 'Ana, Bea', 'P1', '12', '25', '3', '4', '7', '90.4 (1st)', '92%', '2', '600'],
      ['2027', 'Ana, Bea', 'P3 (running)', '0', '1', '0', '1', '1', '88.2 (3rd)', '92%', '3', '40'],
    ]);
  });

  it('opens drivers, goes back and closes', () => {
    const { onDriver, onBack, onClose } = setup();

    fireEvent.click(screen.getAllByRole('button', { name: 'Bea' })[0] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('bea');
    expect(onBack).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('says when the team is not on the grid, without a This season table', () => {
    setup({ ...profile, isPlayerTeam: false, drivers: [], info: [] });

    expect(screen.queryByText('Not on the grid this season.')).not.toBeNull();
    expect(screen.queryByRole('table', { name: 'This season' })).toBeNull();
  });
});
