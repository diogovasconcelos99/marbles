// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rowWidths, tableRows } from '../../testing/tables';
import type { RecordTable } from './historyView';
import { Records } from './Records';

afterEach(cleanup);

const tables: RecordTable[] = [
  {
    title: 'Wins',
    kind: 'driver',
    rows: [
      { id: 'ana', name: 'Ana', value: 12, isPlayer: false },
      { id: 'bea', name: 'Bea', value: 7, isPlayer: true },
    ],
  },
  {
    title: 'One-twos',
    kind: 'team',
    rows: [{ id: 'alpha', name: 'Alpha', value: 4, isPlayer: false }],
  },
  { title: 'Consecutive titles', kind: 'driver', rows: [] },
];

describe('Records', () => {
  it('ranks each table, with a placeholder when empty', () => {
    render(<Records tables={tables} onDriver={vi.fn()} onTeam={vi.fn()} onBack={vi.fn()} />);

    expect(tableRows('Wins')).toEqual([
      ['1', 'Ana', '12'],
      ['2', 'Bea', '7'],
    ]);
    expect(tableRows('One-twos')).toEqual([['1', 'Alpha', '4']]);
    expect(tableRows('Consecutive titles')).toEqual([['None yet']]);
    /* The placeholder spans as many columns as a record does. */
    expect(rowWidths('Consecutive titles')).toEqual([rowWidths('Wins')[0]]);
  });

  it('opens drivers and teams, and goes back', () => {
    const onDriver = vi.fn();
    const onBack = vi.fn();
    const onTeam = vi.fn();
    render(<Records tables={tables} onDriver={onDriver} onTeam={onTeam} onBack={onBack} />);

    fireEvent.click(screen.getByRole('button', { name: 'Ana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(onDriver).toHaveBeenCalledExactlyOnceWith('ana');
    expect(onBack).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Alpha' }));
    expect(onTeam).toHaveBeenCalledExactlyOnceWith('alpha');
  });
});
