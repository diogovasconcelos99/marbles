// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rowWidths, tableRows } from '../../testing/tables';
import { DriverProfile } from './DriverProfile';
import type { DriverProfileView } from './driverProfileView';

afterEach(cleanup);

const profile: DriverProfileView = {
  driverId: 'ana',
  name: 'Ana',
  teamId: 'alpha',
  teamName: 'Alpha',
  isPlayer: true,
  nationality: 'Spain',
  retiredAfter: null,
  retirementReason: null,
  prospect: false,
  debutYear: 2020,
  prospectSince: null,
  rookie: false,
  titleYears: [],
  age: 25,
  birthYear: 2002,
  racePace: 90.3,
  qualifyingPace: 92.6,
  totals: [
    ['Wins', '3'],
    ['Titles', '1'],
  ],
  headToHead: {
    racesAhead: 30,
    racesBehind: 10,
    qualifyingAhead: 25,
    qualifyingBehind: 21,
    seasonsAhead: 2,
    seasonsBehind: 0,
  },
  seasons: [
    {
      kind: 'raced',
      year: 2026,
      age: 24,
      teamId: 'alpha',
      teamName: 'Alpha',
      carRating: 91.4,
      carRank: 1,
      racePace: 90,
      qualifyingPace: 92,
      position: 1,
      points: 300,
      wins: 3,
      podiums: 8,
      dnfs: 1,
      poles: 5,
      teammates: [{ driverId: 'bea', name: 'Bea' }],
      raceHeadToHead: '13 - 10',
      qualifyingHeadToHead: '15 - 8',
      complete: true,
    },
    {
      kind: 'raced',
      year: 2027,
      age: 25,
      teamId: 'alpha',
      teamName: 'Alpha',
      carRating: 88.2,
      carRank: 3,
      racePace: 90.6,
      qualifyingPace: 92.4,
      position: 4,
      points: 20,
      wins: 0,
      podiums: 1,
      dnfs: 0,
      poles: 0,
      teammates: [{ driverId: 'bea', name: 'Bea' }],
      raceHeadToHead: '2 - 1',
      qualifyingHeadToHead: '1 - 2',
      complete: false,
    },
  ],
};

describe('DriverProfile', () => {
  it('shows the name, team, age and debug paces', () => {
    render(
      <DriverProfile
        profile={profile}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByRole('heading', { name: 'Ana' })).not.toBeNull();
    expect(screen.getByText(/Drives for/).textContent).toMatch(
      /^You\. Spain\. Drives for Alpha\. Debut in 2020\. Age 25 \(born 2002\)\./,
    );
    expect(screen.queryByText('Debug: race pace 90.3, qualifying pace 92.6')).not.toBeNull();
  });

  it('shows totals, head-to-head and every season, marking the running one', () => {
    render(
      <DriverProfile
        profile={profile}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(tableRows('Career')).toEqual([
      ['Wins', '3'],
      ['Titles', '1'],
    ]);
    expect(tableRows('Against teammates').slice(1)).toEqual([
      ['Races (both finished)', '30', '10'],
      ['Qualifying', '25', '21'],
      ['Seasons (standings)', '2', '0'],
    ]);
    expect(tableRows('Season by season').slice(1)).toEqual([
      [
        '2026',
        '24',
        'Alpha',
        '91.4 (1st)',
        'Bea',
        '15 - 8',
        '13 - 10',
        'P1',
        '5',
        '3',
        '8',
        '1',
        '90.0',
        '92.0',
        '300',
      ],
      [
        '2027',
        '25',
        'Alpha',
        '88.2 (3rd)',
        'Bea',
        '1 - 2',
        '2 - 1',
        'P4 (running)',
        '0',
        '0',
        '1',
        '0',
        '90.6',
        '92.4',
        '20',
      ],
    ]);
  });

  it('says when the driver has no seat this season', () => {
    render(
      <DriverProfile
        profile={{ ...profile, teamId: '', teamName: '' }}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByText(/Not on the grid this season: a free agent\./)).not.toBeNull();
  });

  it('says when a generated driver joined the pool and debuted', () => {
    render(
      <DriverProfile
        profile={{ ...profile, prospectSince: 2027, debutYear: 2028 }}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByText(/Prospect since 2027, debut in 2028\./)).not.toBeNull();
  });

  it('shows a season without a seat as "No team", with the debug paces when recorded', () => {
    render(
      <DriverProfile
        profile={{
          ...profile,
          seasons: [
            { kind: 'seatless', year: 2029, age: 27, racePace: null, qualifyingPace: null },
            { kind: 'seatless', year: 2028, age: 26, racePace: 79.4, qualifyingPace: 81.2 },
            ...profile.seasons,
          ],
        }}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const rows = tableRows('Season by season').slice(1);
    expect(rows[0]).toEqual(['2029', '27', 'No team', '-', '-', '']);
    expect(rows[1]).toEqual(['2028', '26', 'No team', '79.4', '81.2', '']);
    expect(rows).toHaveLength(4);
    /* Seasons without a seat line up with the seasons raced and the headers. */
    const [headerWidth, ...widths] = rowWidths('Season by season');
    expect(widths).toEqual(widths.map(() => headerWidth));
  });

  it('says when the driver is a prospect who has never raced', () => {
    render(
      <DriverProfile
        profile={{ ...profile, teamId: '', teamName: '', prospect: true }}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByText(/Prospect, yet to race: a free agent\./)).not.toBeNull();
    expect(screen.queryByText(/Not on the grid/)).toBeNull();
  });

  it('shows the nationality', () => {
    render(
      <DriverProfile
        profile={profile}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByText(/Spain\./)).not.toBeNull();
    expect(screen.queryByText(/Rookie season/)).toBeNull();
    expect(screen.queryByText(/champion/i)).toBeNull();
  });

  it('says when the driver retired instead of having no seat', () => {
    render(
      <DriverProfile
        profile={{
          ...profile,
          teamId: '',
          teamName: '',
          retiredAfter: 2031,
          retirementReason: 'age',
        }}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByText(/Retired after 2031\./)).not.toBeNull();
    expect(screen.queryByText(/Not on the grid/)).toBeNull();
  });

  it('says when the driver retired after too long without a seat', () => {
    render(
      <DriverProfile
        profile={{
          ...profile,
          teamId: '',
          teamName: '',
          retiredAfter: 2031,
          retirementReason: 'seatless',
        }}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(
      screen.queryByText(/Retired after 2031, after too many winters without a seat\./),
    ).not.toBeNull();
  });

  it('marks a rookie season and lists the title years of a champion', () => {
    render(
      <DriverProfile
        profile={{ ...profile, rookie: true, titleYears: [2028, 2031] }}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByText(/Rookie season\./)).not.toBeNull();
    expect(screen.queryByText(/2-time champion \(2028, 2031\)\./)).not.toBeNull();
  });

  it('Back calls onBack', () => {
    const onBack = vi.fn();
    render(
      <DriverProfile
        profile={profile}
        onBack={onBack}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onBack).toHaveBeenCalledOnce();
  });

  it("opens the team's profile from the current team and from each season", () => {
    const onTeam = vi.fn();
    render(
      <DriverProfile
        profile={profile}
        onBack={vi.fn()}
        onTeam={onTeam}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    for (const button of screen.getAllByRole('button', { name: 'Alpha' })) fireEvent.click(button);

    expect(onTeam).toHaveBeenCalledTimes(3);
    expect(onTeam).toHaveBeenCalledWith('alpha');
  });

  it("opens a teammate's profile from each season's teammate column", () => {
    const onDriver = vi.fn();
    render(
      <DriverProfile
        profile={profile}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={onDriver}
        onYear={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    for (const button of screen.getAllByRole('button', { name: 'Bea' })) fireEvent.click(button);

    expect(onDriver).toHaveBeenCalledTimes(2);
    expect(onDriver).toHaveBeenCalledWith('bea');
  });

  it("opens a season's standings from its year, seasons without a seat included", () => {
    const onYear = vi.fn();
    render(
      <DriverProfile
        profile={{
          ...profile,
          seasons: [
            { kind: 'seatless', year: 2028, age: 26, racePace: null, qualifyingPace: null },
            ...profile.seasons,
          ],
        }}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={onYear}
        onClose={vi.fn()}
      />,
    );

    for (const year of ['2028', '2026', '2027']) {
      fireEvent.click(screen.getByRole('button', { name: year }));
    }

    expect(onYear.mock.calls).toEqual([[2028], [2026], [2027]]);
  });

  it('Close calls onClose', () => {
    const onClose = vi.fn();
    render(
      <DriverProfile
        profile={profile}
        onBack={vi.fn()}
        onTeam={vi.fn()}
        onDriver={vi.fn()}
        onYear={vi.fn()}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledOnce();
  });
});
