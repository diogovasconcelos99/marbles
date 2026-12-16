// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rowWidths, tableRows } from '../../testing/tables';
import { RetiredDrivers } from './RetiredDrivers';
import type { RetiredDriverRow } from './retiredDriversView';

afterEach(cleanup);

const row = (overrides: Partial<RetiredDriverRow>): RetiredDriverRow => ({
  driverId: 'x',
  name: 'X',
  nationality: 'Italy',
  retiredAfter: 2030,
  reason: 'age',
  age: 38,
  lastSeason: null,
  lastTeamId: '',
  lastTeamName: '',
  racePace: 80,
  qualifyingPace: 80,
  seasons: 0,
  starts: 0,
  wins: 0,
  podiums: 0,
  poles: 0,
  titles: 0,
  isPlayer: false,
  ...overrides,
});

const rows = [
  row({
    driverId: 'zoe',
    name: 'Zoe',
    nationality: 'Japan',
    retiredAfter: 2031,
    age: 39,
    lastSeason: 2029,
    lastTeamId: 'beta',
    lastTeamName: 'Beta',
    racePace: 84.04,
    qualifyingPace: 83.96,
    seasons: 12,
    starts: 270,
    wins: 31,
    podiums: 80,
    poles: 25,
    titles: 2,
  }),
  row({ driverId: 'xia', name: 'Xia', nationality: 'China', reason: 'seatless' }),
];

const renderRows = (shown: readonly RetiredDriverRow[] = rows) => {
  const handlers = { onDriver: vi.fn(), onTeam: vi.fn(), onBack: vi.fn() };
  render(<RetiredDrivers rows={shown} {...handlers} />);
  return handlers;
};

describe('RetiredDrivers', () => {
  it('lists the retired drivers in the order given', () => {
    renderRows();

    expect(tableRows('Retired')).toEqual([
      [
        'After',
        'Driver',
        'Reason',
        'Age',
        'Last raced',
        'Race',
        'Quali',
        'Seasons',
        'Starts',
        'Wins',
        'Pod',
        'Poles',
        'Titles',
      ],
      [
        '2031',
        'Zoe2× WCJapan',
        'Age',
        '39',
        '2029, Beta',
        '84.0',
        '84.0',
        '12',
        '270',
        '31',
        '80',
        '25',
        '2',
      ],
      ['2030', 'XiaChina', 'No seat', '38', '', '80.0', '80.0', '0', '0', '0', '0', '0', '0'],
    ]);
  });

  it('marks the champions among the retired drivers, and only them', () => {
    renderRows();

    expect(screen.getAllByTitle(/champion/i).map((marker) => marker.title)).toEqual([
      '2-time champion',
    ]);
  });

  it("highlights the player's row, and only theirs", () => {
    renderRows([rows[0] ?? row({}), row({ driverId: 'you', name: 'You', isPlayer: true })]);
    const [zoe, you] = screen.getAllByRole('row').slice(1);

    expect(zoe?.className).toBe('');
    expect(you?.className).not.toBe('');
  });

  it('shows a placeholder when nobody has retired', () => {
    renderRows([]);

    expect(tableRows('Retired').slice(1)).toEqual([['No retired drivers yet']]);
    const [headerWidth, ...widths] = rowWidths('Retired');
    expect(widths).toEqual(widths.map(() => headerWidth));
  });

  it('opens drivers and teams, and goes back', () => {
    const { onDriver, onTeam, onBack } = renderRows();

    fireEvent.click(screen.getByRole('button', { name: 'Zoe' }));
    fireEvent.click(screen.getByRole('button', { name: 'Beta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('zoe');
    expect(onTeam).toHaveBeenCalledExactlyOnceWith('beta');
    expect(onBack).toHaveBeenCalledOnce();
  });
});
