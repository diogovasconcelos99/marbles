import { DriverLink } from '../components/DriverLink';
import { Screen } from '../components/Screen';
import { TeamLink } from '../components/TeamLink';
import { Table } from '../components/Table';
import table from '../components/Table.module.css';
import { rating } from '../format';
import type { RookieRow } from '../rookiesView';

interface RookiesProps {
  readonly rows: readonly RookieRow[];
  readonly onDriver: (driverId: string) => void;
  readonly onTeam: (teamId: string) => void;
  readonly onBack: () => void;
}

export function Rookies({ rows, onDriver, onTeam, onBack }: RookiesProps) {
  return (
    <Screen
      title="Rookies"
      actions={
        <button type="button" onClick={onBack}>
          Back
        </button>
      }
    >
      <p>
        Every driver who debuted in this career, newest first, after the prospects still waiting for
        a seat. Totals count this career&apos;s seasons only.
      </p>
      <Table>
        <caption>Debuts</caption>
        <thead>
          <tr>
            <th scope="col" title="The first season raced">
              Debut
            </th>
            <th scope="col">Driver</th>
            <th
              scope="col"
              className={table.number}
              title="Age in the debut season, or now while waiting"
            >
              Age
            </th>
            <th scope="col">Debut team</th>
            <th
              scope="col"
              className={table.debug}
              title="Debug: race pace at debut, or now while waiting"
            >
              Race
            </th>
            <th
              scope="col"
              className={table.debug}
              title="Debug: qualifying pace at debut, or now while waiting"
            >
              Quali
            </th>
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
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={12} className={table.empty}>
                No rookies yet
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.driverId}>
                <td>{row.debutYear ?? 'Waiting'}</td>
                <td>
                  <DriverLink driverId={row.driverId} name={row.name} onDriver={onDriver} />
                  <span className={table.detail}>
                    {row.nationality}
                    {row.retiredAfter !== null && `, retired after ${row.retiredAfter}`}
                  </span>
                </td>
                <td className={table.number}>{row.age}</td>
                <td>
                  {row.debutTeamId && (
                    <TeamLink teamId={row.debutTeamId} name={row.debutTeamName} onTeam={onTeam} />
                  )}
                </td>
                <td className={table.debug}>{rating(row.racePace)}</td>
                <td className={table.debug}>{rating(row.qualifyingPace)}</td>
                <td className={table.number}>{row.seasons}</td>
                <td className={table.number}>{row.starts}</td>
                <td className={table.number}>{row.wins}</td>
                <td className={table.number}>{row.podiums}</td>
                <td className={table.number}>{row.poles}</td>
                <td>{row.titles}</td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </Screen>
  );
}
