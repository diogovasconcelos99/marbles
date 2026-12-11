import { describe, expect, it } from 'vitest';
import { renderTable, type Table } from '../scripts/table';

const table: Table = {
  columns: [
    { header: 'Team' },
    { header: '2030', align: 'right' },
    { header: '2031 ★', highlight: true },
  ],
  rows: [{ cells: ['McLaren', '88', '81'] }, { cells: ['Williams', '80', '90'], highlight: true }],
};

/** Brackets stand in for colour, so the tests can see what is highlighted. */
const bracket = (text: string) => `[${text}]`;

describe('renderTable', () => {
  it('draws the cells as they are, padded to the widest in each column', () => {
    expect(renderTable(table)).toBe(
      [
        '┌──────────┬──────┬────────┐',
        '│ Team     │ 2030 │ 2031 ★ │',
        '├──────────┼──────┼────────┤',
        '│ McLaren  │   88 │ 81     │',
        '│ Williams │   80 │ 90     │',
        '└──────────┴──────┴────────┘',
      ].join('\n'),
    );
  });

  it('highlights whole columns, header included, and whole rows', () => {
    const lines = renderTable(table, bracket).split('\n');

    expect(lines[1]).toBe('│ Team     │ 2030 │[ 2031 ★ ]│');
    expect(lines[3]).toBe('│ McLaren  │   88 │[ 81     ]│');
    expect(lines[4]).toBe('│[ Williams ]│[   80 ]│[ 90     ]│');
  });

  it('needs one cell per column', () => {
    expect(() => renderTable({ columns: table.columns, rows: [{ cells: ['McLaren'] }] })).toThrow(
      RangeError,
    );
  });
});
