import { DriverLink } from '../../shared/components/DriverLink';
import { Screen } from '../../shared/components/Screen';
import { Table } from '../../shared/components/Table';
import table from '../../shared/components/Table.module.css';
import { TeamLink } from '../../shared/components/TeamLink';
import type { HistoryRow } from './historyView';

interface HistoryProps {
  /** Newest first. */
  readonly rows: readonly HistoryRow[];
  readonly onDriver: (driverId: string) => void;
  readonly onTeam: (teamId: string) => void;
  /** Opens that season's final standings. */
  readonly onYear: (year: number) => void;
  readonly onBack: () => void;
}

export function History({ rows, onDriver, onTeam, onYear, onBack }: HistoryProps) {
  return (
    <Screen
      title="History"
      actions={
        <button type="button" onClick={onBack}>
          Back
        </button>
      }
    >
      {rows.length === 0 ? (
        <p>No season has been completed yet.</p>
      ) : (
        <Table>
          <caption>Champions</caption>
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col">Drivers' champion</th>
              <th scope="col">Driving for</th>
              <th scope="col">Constructors' champion</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.year} className={row.isPlayer ? table.highlight : undefined}>
                <td>
                  <button type="button" className={table.link} onClick={() => onYear(row.year)}>
                    {row.year}
                  </button>
                </td>
                <td>
                  <DriverLink driverId={row.driverId} name={row.driverName} onDriver={onDriver} />
                </td>
                <td>
                  <TeamLink teamId={row.driverTeamId} name={row.driverTeamName} onTeam={onTeam} />
                </td>
                <td>
                  <TeamLink teamId={row.constructorId} name={row.constructorName} onTeam={onTeam} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Screen>
  );
}
