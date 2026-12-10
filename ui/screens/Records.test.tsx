// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RecordTable } from '../statsView';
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

const cells = (caption: string) =>
  within(screen.getByRole('table', { name: caption }))
    .getAllByRole('row')
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );

describe('Records', () => {
  it('ranks each table, with a placeholder when empty', () => {
    render(<Records tables={tables} onDriver={vi.fn()} onTeam={vi.fn()} onBack={vi.fn()} />);

    expect(cells('Wins')).toEqual([
      ['1', 'Ana', '12'],
      ['2', 'Bea', '7'],
    ]);
    expect(cells('One-twos')).toEqual([['1', 'Alpha', '4']]);
    expect(cells('Consecutive titles')).toEqual([['None yet']]);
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
