// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rowWidths, tableRows } from '../../testing/tables';
import { Transfers } from './Transfers';
import type { TransferRow } from './transfersView';

afterEach(cleanup);

const row = (overrides: Partial<TransferRow>): TransferRow => ({
  driverId: 'x',
  name: 'X',
  nationality: 'Italy',
  year: 2030,
  age: 25,
  titles: 0,
  fromTeamId: 'alpha',
  fromTeamName: 'Alpha',
  fromYear: 2029,
  seasonsOut: 0,
  toTeamId: 'beta',
  toTeamName: 'Beta',
  fromCarRating: 90,
  fromCarRank: 1,
  toCarRating: 85,
  toCarRank: 2,
  isPlayer: false,
  ...overrides,
});

const rows = [
  row({
    driverId: 'gen',
    name: 'Gen',
    nationality: 'Japan',
    age: 23,
    fromCarRating: 82.96,
    fromCarRank: 4,
  }),
  row({
    driverId: 'sid',
    name: 'Sid',
    year: 2030,
    fromTeamId: 'beta',
    fromTeamName: 'Beta',
    toTeamId: 'alpha',
    toTeamName: 'Alpha',
    fromYear: 2027,
    seasonsOut: 2,
    fromCarRating: 71,
    fromCarRank: 11,
    toCarRating: 88.04,
    toCarRank: 3,
  }),
  row({ driverId: 'ola', name: 'Ola', year: 2029, fromYear: 2027, seasonsOut: 1 }),
];

const renderRows = (shown: readonly TransferRow[] = rows) => {
  const handlers = { onDriver: vi.fn(), onTeam: vi.fn(), onBack: vi.fn() };
  render(<Transfers rows={shown} {...handlers} />);
  return handlers;
};

describe('Transfers', () => {
  it('lists the rows in the order given, noting the seasons sat out before a move', () => {
    renderRows();

    expect(tableRows('Transfers')).toEqual([
      ['Season', 'Driver', 'Age', 'Transfer', 'From car', 'To car'],
      ['2030', 'GenJapan', '23', 'AlphaBeta', '83.0 (4th)', '85.0 (2nd)'],
      [
        '2030',
        'SidItaly',
        '25',
        'BetaAlphalast raced 2027, 2 seasons out',
        '71.0 (11th)',
        '88.0 (3rd)',
      ],
      [
        '2029',
        'OlaItaly',
        '25',
        'AlphaBetalast raced 2027, 1 season out',
        '90.0 (1st)',
        '85.0 (2nd)',
      ],
    ]);
  });

  it('puts an arrow icon between the old and new team', () => {
    renderRows([rows[0] as TransferRow]);

    expect(screen.queryByRole('img', { name: 'to' })).not.toBeNull();
  });

  it('shows a placeholder when there are no transfers', () => {
    renderRows([]);

    expect(tableRows('Transfers').slice(1)).toEqual([['No transfers yet']]);
    const [headerWidth, ...widths] = rowWidths('Transfers');
    expect(widths).toEqual(widths.map(() => headerWidth));
  });

  it('opens drivers and both teams, and goes back', () => {
    const { onDriver, onTeam, onBack } = renderRows([rows[0] as TransferRow]);

    fireEvent.click(screen.getByRole('button', { name: 'Gen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Alpha' }));
    fireEvent.click(screen.getByRole('button', { name: 'Beta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('gen');
    expect(onTeam.mock.calls).toEqual([['alpha'], ['beta']]);
    expect(onBack).toHaveBeenCalledOnce();
  });
});
