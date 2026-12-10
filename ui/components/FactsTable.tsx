import type { Fact } from '../statsView';
import table from './Table.module.css';

interface FactsTableProps {
  readonly caption: string;
  /** In display order. */
  readonly rows: readonly Fact[];
}

/** A short label-and-value table, such as a profile's career totals. */
export function FactsTable({ caption, rows }: FactsTableProps) {
  return (
    <table className={`${table.table} ${table.compact}`}>
      <caption>{caption}</caption>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
