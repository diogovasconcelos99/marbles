// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Table } from './Table';

afterEach(cleanup);

const rows = (
  <tbody>
    <tr>
      <td>Ana</td>
    </tr>
  </tbody>
);

describe('Table', () => {
  it('puts the table inside its own container, so a wide one scrolls there', () => {
    render(<Table>{rows}</Table>);
    const table = screen.getByRole('table');

    expect(table.parentElement?.tagName).toBe('DIV');
    expect(table.parentElement?.className).not.toBe('');
    expect(screen.queryByRole('cell', { name: 'Ana' })).not.toBeNull();
  });

  it('adds the variant to the base table class', () => {
    render(<Table>{rows}</Table>);
    const base = screen.getByRole('table').className;
    cleanup();

    render(<Table variant="dense">{rows}</Table>);
    const dense = screen.getByRole('table').className;

    expect(dense.startsWith(`${base} `)).toBe(true);
  });
});
