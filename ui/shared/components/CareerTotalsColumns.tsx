import type { CareerTotals } from '../careerTotals';
import table from './Table.module.css';

/** How many columns the career totals take, for an empty row that spans the whole table. */
export const CAREER_TOTALS_COLUMNS = 6;

/** The headers of a driver's career totals, for the end of a table row. */
export function CareerTotalsHeaders() {
  return (
    <>
      <th scope="col" className={table.number}>
        Seasons
      </th>
      <th scope="col" className={table.number}>
        Starts
      </th>
      <th scope="col" className={table.number}>
        Wins
      </th>
      <th scope="col" className={table.number}>
        Pod
      </th>
      <th scope="col" className={table.number}>
        Poles
      </th>
      <th scope="col">Titles</th>
    </>
  );
}

/** The cells under `CareerTotalsHeaders`, in the same order. */
export function CareerTotalsCells({ totals }: { readonly totals: CareerTotals }) {
  return (
    <>
      <td className={table.number}>{totals.seasons}</td>
      <td className={table.number}>{totals.starts}</td>
      <td className={table.number}>{totals.wins}</td>
      <td className={table.number}>{totals.podiums}</td>
      <td className={table.number}>{totals.poles}</td>
      <td>{totals.titles}</td>
    </>
  );
}
