// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StandingsView } from '../standingsView';
import { Standings } from './Standings';

afterEach(cleanup);

const standings: StandingsView = {
  drivers: [
    {
      id: 'ana',
      position: 1,
      name: 'Ana',
      teamName: 'Alpha',
      points: 43,
      wins: 1,
      isPlayer: false,
    },
    {
      id: 'bruno',
      position: 2,
      name: 'Bruno',
      teamName: 'Beta',
      points: 25,
      wins: 1,
      isPlayer: true,
    },
  ],
  constructors: [
    { id: 'alpha', position: 1, name: 'Alpha', points: 43, wins: 1, isPlayer: false },
    { id: 'beta', position: 2, name: 'Beta', points: 25, wins: 1, isPlayer: true },
  ],
  complete: false,
};

const setup = (view = standings) => {
  const callbacks = { onCalendar: vi.fn(), onNextSeason: vi.fn() };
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
  it('shows both tables, in the order given', () => {
    setup();

    expect(rows('Drivers')).toEqual([
      ['1', 'Ana', 'Alpha', '1', '43'],
      ['2', 'Bruno', 'Beta', '1', '25'],
    ]);
    expect(rows('Constructors')).toEqual([
      ['1', 'Alpha', '1', '43'],
      ['2', 'Beta', '1', '25'],
    ]);
  });

  it('names no champion and offers no Next season mid-season', () => {
    const { onCalendar } = setup();

    expect(screen.queryByText(/Champion/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next season' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Calendar' }));
    expect(onCalendar).toHaveBeenCalledOnce();
  });

  it('names both champions and offers Next season once the season is complete', () => {
    const { onNextSeason } = setup({ ...standings, complete: true });

    expect(screen.getByRole('heading', { name: 'Final standings' })).toBeTruthy();
    expect(screen.getByText(/^Champion:/).textContent).toBe(
      "Champion: Ana. Constructors' champion: Alpha.",
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next season' }));
    expect(onNextSeason).toHaveBeenCalledOnce();
  });
});
