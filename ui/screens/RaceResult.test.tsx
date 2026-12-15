// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rowCells } from '../testing/tables';
import type { RaceResultView } from '../raceResultView';
import { RaceResult } from './RaceResult';

afterEach(cleanup);

const race: RaceResultView = {
  year: 2027,
  circuitName: 'Test Ring',
  country: 'Testland',
  round: 4,
  rounds: 20,
  rows: [
    {
      position: 1,
      grid: 3,
      placesGained: 2,
      driverId: 'ana',
      driverName: 'Ana',
      teamId: 'alpha',
      teamName: 'Alpha',
      points: 25,
      isPlayer: false,
    },
    {
      position: 2,
      grid: 2,
      placesGained: 0,
      driverId: 'bruno',
      driverName: 'Bruno',
      teamId: 'beta',
      teamName: 'Beta',
      points: 18,
      isPlayer: true,
    },
    {
      position: null,
      grid: 1,
      placesGained: null,
      driverId: 'carla',
      driverName: 'Carla',
      teamId: 'alpha',
      teamName: 'Alpha',
      points: 0,
      isPlayer: false,
    },
  ],
};

const setup = () => {
  const callbacks = {
    onCalendar: vi.fn(),
    onStandings: vi.fn(),
    onDriver: vi.fn(),
    onTeam: vi.fn(),
  };
  render(<RaceResult race={race} {...callbacks} />);
  return callbacks;
};

describe('RaceResult', () => {
  it('names the race and its round', () => {
    setup();

    expect(screen.queryByRole('heading', { name: 'Test Ring' })).not.toBeNull();
    expect(screen.queryByText('2027, round 4 of 20, Testland')).not.toBeNull();
  });

  it('shows every row it is given, in order, with grid, places gained and retirements as DNF', () => {
    setup();

    expect(rowCells('Ana')).toEqual(['1', 'Ana', 'Alpha', '3', '+2', '25']);
    expect(rowCells('Bruno')).toEqual(['2', 'Bruno', 'Beta', '2', '0', '18']);
    expect(rowCells('Carla')).toEqual(['DNF', 'Carla', 'Alpha', '1', '-', '0']);
  });

  it.each([
    ['Calendar', 'onCalendar'],
    ['Standings', 'onStandings'],
  ] as const)('%s calls %s and nothing else', (button, expected) => {
    const callbacks = setup();

    fireEvent.click(screen.getByRole('button', { name: button }));

    for (const [name, callback] of Object.entries(callbacks)) {
      expect(callback).toHaveBeenCalledTimes(name === expected ? 1 : 0);
    }
  });

  it("opens a driver's profile from their name", () => {
    const { onDriver } = setup();

    fireEvent.click(screen.getByRole('button', { name: 'Carla' }));

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('carla');
  });

  it("opens a team's profile from its name", () => {
    const { onTeam } = setup();

    fireEvent.click(screen.getByRole('button', { name: 'Beta' }));

    expect(onTeam).toHaveBeenCalledExactlyOnceWith('beta');
  });
});
