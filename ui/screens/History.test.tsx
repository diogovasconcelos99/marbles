// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryRow } from '../statsView';
import { History } from './History';

afterEach(cleanup);

const rows: HistoryRow[] = [
  {
    year: 2027,
    driverId: 'bea',
    driverName: 'Bea',
    driverTeamName: 'Beta',
    constructorName: 'Alpha',
    isPlayer: false,
  },
  {
    year: 2026,
    driverId: 'ana',
    driverName: 'Ana',
    driverTeamName: 'Alpha',
    constructorName: 'Alpha',
    isPlayer: true,
  },
];

describe('History', () => {
  it('lists champions in the order given', () => {
    render(<History rows={rows} onDriver={vi.fn()} onBack={vi.fn()} />);

    const cells = within(screen.getByRole('table', { name: 'Champions' }))
      .getAllByRole('row')
      .slice(1)
      .map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent),
      );
    expect(cells).toEqual([
      ['2027', 'Bea', 'Beta', 'Alpha'],
      ['2026', 'Ana', 'Alpha', 'Alpha'],
    ]);
  });

  it("opens a champion's profile and goes back", () => {
    const onDriver = vi.fn();
    const onBack = vi.fn();
    render(<History rows={rows} onDriver={onDriver} onBack={onBack} />);

    fireEvent.click(screen.getByRole('button', { name: 'Bea' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('bea');
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('says so before any season is complete', () => {
    render(<History rows={[]} onDriver={vi.fn()} onBack={vi.fn()} />);

    expect(screen.getByText('No season has been completed yet.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
