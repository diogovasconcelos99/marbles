// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RaceResultView } from '../raceResultView';
import { RaceResult } from './RaceResult';

afterEach(cleanup);

const race: RaceResultView = {
  circuitName: 'Test Ring',
  country: 'Testland',
  round: 4,
  rounds: 20,
  rows: [
    {
      position: 1,
      driverId: 'ana',
      driverName: 'Ana',
      teamId: 'alpha',
      teamName: 'Alpha',
      points: 25,
      isPlayer: false,
    },
    {
      position: 2,
      driverId: 'bruno',
      driverName: 'Bruno',
      teamId: 'beta',
      teamName: 'Beta',
      points: 18,
      isPlayer: true,
    },
    {
      position: null,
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

const cells = (driverName: string) =>
  within(screen.getByRole('row', { name: new RegExp(driverName) }))
    .getAllByRole('cell')
    .map((cell) => cell.textContent);

describe('RaceResult', () => {
  it('names the race and its round', () => {
    setup();

    expect(screen.getByRole('heading', { name: 'Test Ring' })).toBeTruthy();
    expect(screen.getByText('Round 4 of 20, Testland')).toBeTruthy();
  });

  it('shows every row it is given, in order, with retirements as DNF', () => {
    setup();

    expect(cells('Ana')).toEqual(['1', 'Ana', 'Alpha', '25']);
    expect(cells('Bruno')).toEqual(['2', 'Bruno', 'Beta', '18']);
    expect(cells('Carla')).toEqual(['DNF', 'Carla', 'Alpha', '0']);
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
