/**
 * A plain-text table for the command-line reports. Unlike `console.table`, cells are printed as
 * they are, without quotes, and columns or rows can be highlighted, such as the seasons raced under
 * new regulations.
 */

export interface TableColumn {
  readonly header: string;
  /** Numbers read best aligned right. Defaults to left. */
  readonly align?: 'left' | 'right';
  readonly highlight?: boolean;
}

export interface TableRow {
  /** One per column, in the same order. */
  readonly cells: readonly string[];
  readonly highlight?: boolean;
}

export interface Table {
  readonly columns: readonly TableColumn[];
  readonly rows: readonly TableRow[];
}

/** Draws text as highlighted, for example in colour. It must not change how wide the text looks. */
export type Highlight = (text: string) => string;

/**
 * The table drawn with box lines. Every highlighted cell, header included, goes through
 * `highlight` after it is padded, so colour codes never throw the columns out of line.
 */
export function renderTable(table: Table, highlight: Highlight = (text) => text): string {
  const { columns, rows } = table;
  for (const row of rows) {
    if (row.cells.length !== columns.length) {
      throw new RangeError(`Expected ${columns.length} cells, got ${row.cells.length}`);
    }
  }

  const widths = columns.map((column, index) =>
    Math.max(column.header.length, ...rows.map((row) => row.cells[index]?.length ?? 0)),
  );
  const line = (left: string, middle: string, right: string) =>
    left + widths.map((width) => '─'.repeat(width + 2)).join(middle) + right;
  const renderRow = (cells: readonly string[], rowHighlighted: boolean) => {
    const rendered = cells.map((cell, index) => {
      const column = columns[index];
      const width = widths[index] ?? 0;
      const padded = ` ${column?.align === 'right' ? cell.padStart(width) : cell.padEnd(width)} `;
      return rowHighlighted || column?.highlight ? highlight(padded) : padded;
    });
    return `│${rendered.join('│')}│`;
  };

  return [
    line('┌', '┬', '┐'),
    renderRow(
      columns.map((column) => column.header),
      false,
    ),
    line('├', '┼', '┤'),
    ...rows.map((row) => renderRow(row.cells, row.highlight ?? false)),
    line('└', '┴', '┘'),
  ].join('\n');
}
