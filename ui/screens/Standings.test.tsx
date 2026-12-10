// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StandingsView } from '../standingsView';
import { Standings } from './Standings';

afterEach(cleanup);

const standings: StandingsView = {
  year: 2027,
  drivers: [
    {
      id: 'ana',
      position: 1,
      name: 'Ana',
      teamId: 'alpha',
      teamName: 'Alpha',
      points: 43,
      wins: 1,
      podiums: 2,
      dnfs: 0,
      debug: { rating: 90, form: 1.25, expected: 2 },
      isPlayer: false,
    },
    {
      id: 'bruno',
      position: 2,
      name: 'Bruno',
      teamId: 'beta',
      teamName: 'Beta',
      points: 25,
      wins: 1,
      podiums: 1,
      dnfs: 1,
      debug: { rating: 85, form: -0.5, expected: 1 },
      isPlayer: true,
    },
  ],
  constructors: [
    {
      id: 'alpha',
      position: 1,
      name: 'Alpha',
      points: 43,
      wins: 1,
      podiums: 2,
      dnfs: 0,
      debug: { rating: 88, reliability: 0.92, form: 0, expected: 1 },
      isPlayer: false,
    },
    {
      id: 'beta',
      position: 2,
      name: 'Beta',
      points: 25,
      wins: 1,
      podiums: 1,
      dnfs: 3,
      debug: { rating: 80, reliability: 0.885, form: -2, expected: 2 },
      isPlayer: true,
    },
  ],
  complete: false,
};

const setup = (view = standings) => {
  const callbacks = {
    onCalendar: vi.fn(),
    onDriver: vi.fn(),
    onTeam: vi.fn(),
    onNextSeason: vi.fn(),
  };
  render(<Standings standings={view} {...callbacks} />);
  return callbacks;
};

const rows = (caption: string) =>
  within(screen.getByRole('table', { name: caption }))
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );

describe('Standings', () => {
  it('shows both tables in the order given, with stats and debug columns', () => {
    setup();

    expect(rows('Drivers')).toEqual([
      ['1', 'Ana', 'Alpha', '1', '2', '0', '90', '+1.3', '2', '43'],
      ['2', 'Bruno', 'Beta', '1', '1', '1', '85', '-0.5', '1', '25'],
    ]);
    expect(rows('Constructors')).toEqual([
      ['1', 'Alpha', '1', '2', '0', '88', '92%', '+0.0', '1', '43'],
      ['2', 'Beta', '1', '1', '3', '80', '89%', '-2.0', '2', '25'],
    ]);
  });

  it('opens drivers from the drivers table and teams from both tables', () => {
    const { onDriver, onTeam } = setup();

    fireEvent.click(screen.getByRole('button', { name: 'Bruno' }));
    for (const button of screen.getAllByRole('button', { name: 'Beta' })) fireEvent.click(button);

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('bruno');
    expect(onTeam).toHaveBeenCalledTimes(2);
    expect(onTeam).toHaveBeenCalledWith('beta');
  });

  it('names no champion and offers no Next season mid-season', () => {
    const { onCalendar } = setup();

    expect(screen.getByRole('heading', { name: '2027 standings' })).toBeTruthy();
    expect(screen.queryByText(/Champion/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next season' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Calendar' }));
    expect(onCalendar).toHaveBeenCalledOnce();
  });

  it('names both champions and offers Next season once the season is complete', () => {
    const { onNextSeason } = setup({ ...standings, complete: true });

    expect(screen.getByRole('heading', { name: '2027 final standings' })).toBeTruthy();
    expect(screen.getByText(/^Champion:/).textContent).toBe(
      "Champion: Ana. Constructors' champion: Alpha.",
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next season' }));
    expect(onNextSeason).toHaveBeenCalledOnce();
  });
});
