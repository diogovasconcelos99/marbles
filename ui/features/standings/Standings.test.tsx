// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tableRows } from '../../testing/tables';
import { Standings } from './Standings';
import type { StandingsView } from './standingsView';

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
      poles: 3,
      podiums: 2,
      dnfs: 0,
      debug: { race: 90.4, qualifying: 91.2, form: 1.25, expected: 2 },
      isPlayer: false,
      markers: { rookie: false, titles: 2 },
    },
    {
      id: 'bruno',
      position: 2,
      name: 'Bruno',
      teamId: 'beta',
      teamName: 'Beta',
      points: 25,
      wins: 1,
      poles: 0,
      podiums: 1,
      dnfs: 1,
      debug: { race: 85, qualifying: 84, form: -0.5, expected: 1 },
      isPlayer: true,
      markers: { rookie: true, titles: 0 },
    },
  ],
  constructors: [
    {
      id: 'alpha',
      position: 1,
      name: 'Alpha',
      points: 43,
      wins: 1,
      poles: 3,
      podiums: 2,
      dnfs: 0,
      debug: { race: 88.3, reliability: 0.92, form: 0, expected: 1 },
      isPlayer: false,
    },
    {
      id: 'beta',
      position: 2,
      name: 'Beta',
      points: 25,
      wins: 1,
      poles: 1,
      podiums: 1,
      dnfs: 3,
      debug: { race: 80, reliability: 0.885, form: -2, expected: 2 },
      isPlayer: true,
    },
  ],
  complete: false,
};

const setup = (view = standings, currentYear = true, canRetire = false) => {
  const callbacks = {
    onCalendar: vi.fn(),
    onDriver: vi.fn(),
    onTeam: vi.fn(),
    onNextSeason: vi.fn(),
    onRetire: vi.fn(),
    onYear: vi.fn(),
  };
  render(
    <Standings
      standings={view}
      years={[2026, 2027]}
      currentYear={currentYear}
      driverName="Bea"
      canRetire={canRetire}
      {...callbacks}
    />,
  );
  return callbacks;
};

describe('Standings', () => {
  it('tags rookies and champions after their names, with what each tag means', () => {
    setup();

    expect(screen.getByTitle('2-time champion').textContent).toBe('2× WC');
    expect(screen.getByTitle('Rookie').textContent).toBe('R');
    expect(screen.queryByTitle('Champion')).toBeNull();
  });

  it('shows both tables in the order given, with stats and debug columns', () => {
    setup();

    expect(tableRows('Drivers').slice(1)).toEqual([
      ['1', 'Ana2× WC', 'Alpha', '1', '3', '2', '0', '91.2', '90.4', '+1.3', '2', '43'],
      ['2', 'BrunoR', 'Beta', '1', '0', '1', '1', '84.0', '85.0', '-0.5', '1', '25'],
    ]);
    expect(tableRows('Constructors').slice(1)).toEqual([
      ['1', 'Alpha', '1', '3', '2', '0', '88.3', '92%', '+0.0', '1', '43'],
      ['2', 'Beta', '1', '1', '1', '3', '80.0', '89%', '-2.0', '2', '25'],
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

    expect(screen.queryByRole('heading', { name: '2027 standings' })).not.toBeNull();
    expect(screen.queryByText(/Champion/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next season' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Calendar' }));
    expect(onCalendar).toHaveBeenCalledOnce();
  });

  it('names both champions and offers Next season once the season is complete', () => {
    const { onNextSeason } = setup({ ...standings, complete: true });

    expect(screen.queryByRole('heading', { name: '2027 final standings' })).not.toBeNull();
    expect(screen.getByText(/^Champion:/).textContent).toBe(
      "Champion: Ana. Constructors' champion: Alpha.",
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next season' }));
    expect(onNextSeason).toHaveBeenCalledOnce();
  });

  it('picks another season of the career', () => {
    const { onYear } = setup();

    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '2026' },
    });

    expect(onYear).toHaveBeenCalledExactlyOnceWith(2026);
  });

  it('does not offer Next season for a past season', () => {
    setup({ ...standings, complete: true }, false);

    expect(screen.queryByRole('heading', { name: '2027 final standings' })).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Next season' })).toBeNull();
  });

  it('offers Retire once the season is complete, if the player may retire', () => {
    const { onRetire } = setup({ ...standings, complete: true }, true, true);

    fireEvent.click(screen.getByRole('button', { name: 'Retire' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, retire' }));
    expect(onRetire).toHaveBeenCalledOnce();
  });

  it('offers no Retire when the player may not retire, or mid-season', () => {
    setup({ ...standings, complete: true });
    expect(screen.queryByRole('button', { name: 'Retire' })).toBeNull();
    cleanup();

    setup(standings, true, true);
    expect(screen.queryByRole('button', { name: 'Retire' })).toBeNull();
  });
});
