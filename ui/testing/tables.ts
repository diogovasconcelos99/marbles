/** Helpers for component tests that read tables the way a user sees them. Not used by the app. */
import { screen, within } from '@testing-library/react';

const texts = (row: HTMLElement) =>
  [...row.querySelectorAll('th, td')].map((cell) => cell.textContent);

/** Every row of the table with this caption, header row included, as the text of its cells. */
export function tableRows(caption: string): (string | null)[][] {
  return within(screen.getByRole('table', { name: caption }))
    .getAllByRole('row')
    .map(texts);
}

/** The text of each cell in the one row whose accessible name matches. */
export function rowCells(name: string | RegExp): (string | null)[] {
  return texts(
    screen.getByRole('row', { name: typeof name === 'string' ? new RegExp(name) : name }),
  );
}

/**
 * How many columns each row of the table with this caption spans, header row included, counting
 * a cell's colSpan. A row that spans fewer or more columns than the others has a colSpan out of
 * step with the headers.
 */
export function rowWidths(caption: string): number[] {
  return within(screen.getByRole('table', { name: caption }))
    .getAllByRole('row')
    .map((row) =>
      [...row.querySelectorAll<HTMLTableCellElement>('th, td')].reduce(
        (width, cell) => width + cell.colSpan,
        0,
      ),
    );
}
