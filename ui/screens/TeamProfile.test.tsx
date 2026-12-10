// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TeamProfileView } from '../statsView';
import { TeamProfile } from './TeamProfile';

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
      carRating: 90,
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
      carRating: 88,
      reliability: 0.92,
      expected: 3,
      complete: false,
    },
  ],
};

const rows = (caption: string) =>
  within(screen.getByRole('table', { name: caption }))
    .getAllByRole('row')
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));

const setup = (view = profile) => {
  const callbacks = { onDriver: vi.fn(), onBack: vi.fn(), onClose: vi.fn() };
  render(<TeamProfile profile={view} {...callbacks} />);
  return callbacks;
};

describe('TeamProfile', () => {
  it("names the team and this season's drivers", () => {
    setup();

    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeTruthy();
    expect(screen.getByText(/Your team\./).textContent).toBe('Your team. Drivers: Ana, Bea.');
  });

  it('shows this season, the career totals and every season with its ratings', () => {
    setup();

    expect(rows('This season')).toEqual([
      ['Season', '2027'],
      ['Car rating (debug)', '88'],
    ]);
    expect(rows('Career')).toEqual([
      ['Wins', '12'],
      ['One-twos', '3'],
    ]);
    expect(rows('Season by season').slice(1)).toEqual([
      ['2026', 'Ana, Bea', 'P1', '12', '25', '3', '4', '90', '92%', '2', '600'],
      ['2027', 'Ana, Bea', 'P3 (running)', '0', '1', '0', '1', '88', '92%', '3', '40'],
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

    expect(screen.getByText('Not on the grid this season.')).toBeTruthy();
    expect(screen.queryByRole('table', { name: 'This season' })).toBeNull();
  });
});
