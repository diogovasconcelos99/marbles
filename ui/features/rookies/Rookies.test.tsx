// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rowWidths, tableRows } from '../../testing/tables';
import { Rookies } from './Rookies';
import type { RookieRow } from './rookiesView';

afterEach(cleanup);

const row = (overrides: Partial<RookieRow>): RookieRow => ({
  driverId: 'x',
  name: 'X',
  nationality: 'Italy',
  debutYear: null,
  prospectSince: null,
  age: 20,
  debutTeamId: '',
  debutTeamName: '',
  racePace: 75,
  qualifyingPace: 75,
  seasons: 0,
  starts: 0,
  wins: 0,
  podiums: 0,
  poles: 0,
  titles: 0,
  retiredAfter: null,
  ...overrides,
});

const rows = [
  row({ driverId: 'pia', name: 'Pia', nationality: 'Brazil', prospectSince: 2031, age: 19 }),
  row({
    driverId: 'gen',
    name: 'Gen',
    nationality: 'Japan',
    debutYear: 2030,
    prospectSince: 2029,
    age: 21,
    debutTeamId: 'beta',
    debutTeamName: 'Beta',
    racePace: 79.04,
    qualifyingPace: 80.96,
    seasons: 2,
    starts: 46,
    wins: 3,
    podiums: 9,
    poles: 2,
    titles: 1,
  }),
  row({ driverId: 'sid', name: 'Sid', debutYear: 2026, retiredAfter: 2028 }),
];

const renderRows = (shown: readonly RookieRow[] = rows) => {
  const handlers = { onDriver: vi.fn(), onTeam: vi.fn(), onBack: vi.fn() };
  render(<Rookies rows={shown} {...handlers} />);
  return handlers;
};

describe('Rookies', () => {
  it('lists the rows in the order given, with waiting prospects and retirements marked', () => {
    renderRows();

    expect(tableRows('Debuts')).toEqual([
      [
        'Debut',
        'Driver',
        'Age',
        'Debut team',
        'Race',
        'Quali',
        'Seasons',
        'Starts',
        'Wins',
        'Pod',
        'Poles',
        'Titles',
      ],
      ['Waiting', 'PiaBrazil', '19', '', '75.0', '75.0', '0', '0', '0', '0', '0', '0'],
      ['2030', 'GenJapan', '21', 'Beta', '79.0', '81.0', '2', '46', '3', '9', '2', '1'],
      [
        '2026',
        'SidItaly, retired after 2028',
        '20',
        '',
        '75.0',
        '75.0',
        '0',
        '0',
        '0',
        '0',
        '0',
        '0',
      ],
    ]);
  });

  it('shows a placeholder when there are no rookies', () => {
    renderRows([]);

    expect(tableRows('Debuts').slice(1)).toEqual([['No rookies yet']]);
    const [headerWidth, ...widths] = rowWidths('Debuts');
    expect(widths).toEqual(widths.map(() => headerWidth));
  });

  it('opens drivers and teams, and goes back', () => {
    const { onDriver, onTeam, onBack } = renderRows();

    fireEvent.click(screen.getByRole('button', { name: 'Gen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Beta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('gen');
    expect(onTeam).toHaveBeenCalledExactlyOnceWith('beta');
    expect(onBack).toHaveBeenCalledOnce();
  });
});
