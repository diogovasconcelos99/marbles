// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tableRows } from '../../testing/tables';
import { History } from './History';
import type { HistoryRow } from './historyView';

afterEach(cleanup);

const rows: HistoryRow[] = [
  {
    year: 2027,
    driverId: 'bea',
    driverName: 'Bea',
    driverTeamId: 'beta',
    driverTeamName: 'Beta',
    constructorId: 'alpha',
    constructorName: 'Alpha',
    isPlayer: false,
  },
  {
    year: 2026,
    driverId: 'ana',
    driverName: 'Ana',
    driverTeamId: 'alpha',
    driverTeamName: 'Alpha',
    constructorId: 'alpha',
    constructorName: 'Alpha',
    isPlayer: true,
  },
];

describe('History', () => {
  it('lists champions in the order given', () => {
    render(
      <History rows={rows} onDriver={vi.fn()} onTeam={vi.fn()} onYear={vi.fn()} onBack={vi.fn()} />,
    );

    expect(tableRows('Champions').slice(1)).toEqual([
      ['2027', 'Bea', 'Beta', 'Alpha'],
      ['2026', 'Ana', 'Alpha', 'Alpha'],
    ]);
  });

  it("opens a champion's profile and goes back", () => {
    const onDriver = vi.fn();
    const onBack = vi.fn();
    render(
      <History rows={rows} onDriver={onDriver} onTeam={vi.fn()} onYear={vi.fn()} onBack={onBack} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Bea' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('bea');
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('says so before any season is complete', () => {
    render(
      <History rows={[]} onDriver={vi.fn()} onTeam={vi.fn()} onYear={vi.fn()} onBack={vi.fn()} />,
    );

    expect(screen.queryByText('No season has been completed yet.')).not.toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('opens team profiles from both team columns', () => {
    const onTeam = vi.fn();
    render(
      <History rows={rows} onDriver={vi.fn()} onTeam={onTeam} onYear={vi.fn()} onBack={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Beta' }));

    expect(onTeam).toHaveBeenCalledExactlyOnceWith('beta');
    expect(screen.getAllByRole('button', { name: 'Alpha' })).toHaveLength(3);
  });

  it("opens a year's standings", () => {
    const onYear = vi.fn();
    render(
      <History rows={rows} onDriver={vi.fn()} onTeam={vi.fn()} onYear={onYear} onBack={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', { name: '2026' }));

    expect(onYear).toHaveBeenCalledExactlyOnceWith(2026);
  });
});
