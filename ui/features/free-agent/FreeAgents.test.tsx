// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rowWidths, tableRows } from '../../testing/tables';
import { FreeAgents } from './FreeAgents';
import type { FreeAgentRow, FreeAgentsView } from './freeAgentsView';

afterEach(cleanup);

const row = (overrides: Partial<FreeAgentRow>): FreeAgentRow => ({
  driverId: 'x',
  name: 'X',
  nationality: 'Italy',
  age: 25,
  titles: 0,
  racePace: 80,
  qualifyingPace: 80,
  ratedPace: 80,
  lastSeason: null,
  lastTeamId: null,
  lastTeamName: '',
  prospectSince: null,
  seatlessWintersLeft: 3,
  isPlayer: false,
  ...overrides,
});

const view: FreeAgentsView = {
  year: 2027,
  rows: [
    row({
      driverId: 'vic',
      name: 'Vic',
      nationality: 'France',
      age: 36,
      titles: 2,
      racePace: 84.04,
      qualifyingPace: 83,
      ratedPace: 83.52,
      lastSeason: 2026,
      lastTeamId: 'beta',
      lastTeamName: 'Beta',
      seatlessWintersLeft: 2,
    }),
    row({ driverId: 'pia', name: 'Pia', nationality: 'Brazil', age: 19, prospectSince: 2027 }),
  ],
};

const renderView = (shown: FreeAgentsView = view) => {
  const handlers = { onDriver: vi.fn(), onTeam: vi.fn(), onBack: vi.fn() };
  render(<FreeAgents view={shown} {...handlers} />);
  return handlers;
};

describe('FreeAgents', () => {
  it('lists the pool in the order given, with the season it sits out', () => {
    renderView();

    expect(screen.queryByText(/without a seat in 2027/)).not.toBeNull();
    expect(tableRows('Pool')).toEqual([
      ['#', 'Driver', 'Age', 'Race', 'Quali', 'Rated', 'Last raced', 'Winters left'],
      ['1', 'Vic2× WCFrance', '36', '84.0', '83.0', '83.5', '2026, Beta', '2'],
      ['2', 'PiaBrazil', '19', '80.0', '80.0', '80.0', 'Prospect since 2027', '3'],
    ]);
  });

  it('says "Never" for a driver who never raced and is no prospect', () => {
    renderView({ year: 2027, rows: [row({ name: 'Old' })] });

    expect(tableRows('Pool')[1]?.[6]).toBe('Never');
  });

  it("highlights the player's row, and only theirs", () => {
    renderView({
      ...view,
      rows: [view.rows[0] ?? row({}), row({ driverId: 'you', isPlayer: true })],
    });
    const [vic, you] = screen.getAllByRole('row').slice(1);

    expect(vic?.className).toBe('');
    expect(you?.className).not.toBe('');
  });

  it('shows a placeholder for an empty pool', () => {
    renderView({ year: 2027, rows: [] });

    expect(tableRows('Pool').slice(1)).toEqual([['No free agents']]);
    const [headerWidth, ...widths] = rowWidths('Pool');
    expect(widths).toEqual(widths.map(() => headerWidth));
  });

  it('opens drivers and teams, and goes back', () => {
    const { onDriver, onTeam, onBack } = renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Pia' }));
    fireEvent.click(screen.getByRole('button', { name: 'Beta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('pia');
    expect(onTeam).toHaveBeenCalledExactlyOnceWith('beta');
    expect(onBack).toHaveBeenCalledOnce();
  });
});
