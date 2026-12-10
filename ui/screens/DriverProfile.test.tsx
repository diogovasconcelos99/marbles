// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DriverProfileView } from '../statsView';
import { DriverProfile } from './DriverProfile';

afterEach(cleanup);

const profile: DriverProfileView = {
  driverId: 'ana',
  name: 'Ana',
  teamId: 'alpha',
  teamName: 'Alpha',
  isPlayer: true,
  skill: 90,
  totals: [
    ['Wins', '3'],
    ['Titles', '1'],
  ],
  headToHead: { racesAhead: 30, racesBehind: 10, seasonsAhead: 2, seasonsBehind: 0 },
  seasons: [
    {
      year: 2026,
      teamId: 'alpha',
      teamName: 'Alpha',
      skill: 90,
      position: 1,
      points: 300,
      wins: 3,
      podiums: 8,
      dnfs: 1,
      teammateNames: 'Bea',
      headToHead: '13v10',
      complete: true,
    },
    {
      year: 2027,
      teamId: 'alpha',
      teamName: 'Alpha',
      skill: 91,
      position: 4,
      points: 20,
      wins: 0,
      podiums: 1,
      dnfs: 0,
      teammateNames: 'Bea',
      headToHead: '2v1',
      complete: false,
    },
  ],
};

const rows = (caption: string) =>
  within(screen.getByRole('table', { name: caption }))
    .getAllByRole('row')
    .map((row) => [...row.querySelectorAll('th, td')].map((cell) => cell.textContent));

describe('DriverProfile', () => {
  it('shows the name, team and debug skill', () => {
    render(<DriverProfile profile={profile} onBack={vi.fn()} onTeam={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Ana' })).toBeTruthy();
    expect(screen.getByText(/Drives for/).textContent).toMatch(/^You\. Drives for Alpha\./);
    expect(screen.getByText('Debug: skill 90')).toBeTruthy();
  });

  it('shows totals, head-to-head and every season, marking the running one', () => {
    render(<DriverProfile profile={profile} onBack={vi.fn()} onTeam={vi.fn()} onClose={vi.fn()} />);

    expect(rows('Career')).toEqual([
      ['Wins', '3'],
      ['Titles', '1'],
    ]);
    expect(rows('Against teammates').slice(1)).toEqual([
      ['Races (both finished)', '30', '10'],
      ['Seasons (standings)', '2', '0'],
    ]);
    expect(rows('Season by season').slice(1)).toEqual([
      ['2026', 'Alpha', 'Bea', '13v10', 'P1', '3', '8', '1', '90', '300'],
      ['2027', 'Alpha', 'Bea', '2v1', 'P4 (running)', '0', '1', '0', '91', '20'],
    ]);
  });

  it('says when the driver has no seat this season', () => {
    render(
      <DriverProfile
        profile={{ ...profile, teamId: '', teamName: '' }}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/Not on the grid this season/)).toBeTruthy();
  });

  it('Back calls onBack', () => {
    const onBack = vi.fn();
    render(<DriverProfile profile={profile} onBack={onBack} onTeam={vi.fn()} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onBack).toHaveBeenCalledOnce();
  });

  it("opens the team's profile from the current team and from each season", () => {
    const onTeam = vi.fn();
    render(<DriverProfile profile={profile} onBack={vi.fn()} onTeam={onTeam} onClose={vi.fn()} />);

    for (const button of screen.getAllByRole('button', { name: 'Alpha' })) fireEvent.click(button);

    expect(onTeam).toHaveBeenCalledTimes(3);
    expect(onTeam).toHaveBeenCalledWith('alpha');
  });

  it('Close calls onClose', () => {
    const onClose = vi.fn();
    render(<DriverProfile profile={profile} onBack={vi.fn()} onTeam={vi.fn()} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledOnce();
  });
});
