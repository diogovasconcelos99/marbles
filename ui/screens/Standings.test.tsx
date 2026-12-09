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
  const callbacks = { onCalendar: vi.fn(), onNewGame: vi.fn() };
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

  it('names no champion and offers no New game mid-season', () => {
    const { onCalendar } = setup();

    expect(screen.queryByText(/Champion/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'New game' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Calendar' }));
    expect(onCalendar).toHaveBeenCalledOnce();
  });

  it('names both champions and offers New game once the season is complete', () => {
    const { onNewGame } = setup({ ...standings, complete: true });

    expect(screen.getByRole('heading', { name: 'Final standings' })).toBeTruthy();
    expect(screen.getByText(/^Champion:/).textContent).toBe(
      "Champion: Ana. Constructors' champion: Alpha.",
    );
    fireEvent.click(screen.getByRole('button', { name: 'New game' }));
    expect(onNewGame).toHaveBeenCalledOnce();
  });
});
