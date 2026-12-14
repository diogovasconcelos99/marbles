import { DriverLink } from '../components/DriverLink';
import { DriverMarkers } from '../components/DriverMarkers';
import { Screen } from '../components/Screen';
import { TeamLink } from '../components/TeamLink';
import { Table } from '../components/Table';
import table from '../components/Table.module.css';
import { rating, RETIREMENT_REASON_LABELS } from '../format';
import type { RetiredDriverRow } from '../retiredDriversView';

interface RetiredDriversProps {
  readonly rows: readonly RetiredDriverRow[];
  readonly onDriver: (driverId: string) => void;
  readonly onTeam: (teamId: string) => void;
  readonly onBack: () => void;
}

export function RetiredDrivers({ rows, onDriver, onTeam, onBack }: RetiredDriversProps) {
  return (
    <Screen
      title="Retired drivers"
      actions={
        <button type="button" onClick={onBack}>
          Back
        </button>
      }
    >
      <p>Most recent retirements first. Totals count this career&apos;s seasons only.</p>
      <Table>
        <caption>Retired</caption>
        <thead>
          <tr>
            <th
              scope="col"
              title="The last season before retiring, raced or sat out without a seat"
            >
              After
            </th>
            <th scope="col">Driver</th>
            <th
              scope="col"
              title="Why they retired: the age roll after a season, or too many winters in a row without a seat"
            >
              Reason
            </th>
            <th scope="col" className={table.number} title="Age in the last season before retiring">
              Age
            </th>
            <th scope="col">Last raced</th>
            <th scope="col" className={table.debug} title="Debug: race pace when they retired">
              Race
            </th>
            <th
              scope="col"
              className={table.debug}
              title="Debug: qualifying pace when they retired"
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
              <td colSpan={13} className={table.empty}>
                No retired drivers yet
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.driverId} className={row.isPlayer ? table.highlight : undefined}>
                <td>{row.retiredAfter}</td>
                <td>
                  <DriverLink driverId={row.driverId} name={row.name} onDriver={onDriver} />
                  <DriverMarkers rookie={false} titles={row.titles} />
                  <span className={table.detail}>{row.nationality}</span>
                </td>
                <td>{RETIREMENT_REASON_LABELS[row.reason]}</td>
                <td className={table.number}>{row.age}</td>
                <td>
                  {row.lastSeason !== null && row.lastTeamId && (
                    <>
                      {row.lastSeason},{' '}
                      <TeamLink teamId={row.lastTeamId} name={row.lastTeamName} onTeam={onTeam} />
                    </>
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
