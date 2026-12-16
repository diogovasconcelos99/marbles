import { ArrowIcon } from '../../shared/components/ArrowIcon';
import { DriverLink } from '../../shared/components/DriverLink';
import { DriverMarkers } from '../../shared/components/DriverMarkers';
import { Screen } from '../../shared/components/Screen';
import { Table } from '../../shared/components/Table';
import table from '../../shared/components/Table.module.css';
import { TeamLink } from '../../shared/components/TeamLink';
import { ordinal, rating } from '../../shared/format';
import type { TransferRow } from './transfersView';

interface TransfersProps {
  readonly rows: readonly TransferRow[];
  readonly onDriver: (driverId: string) => void;
  readonly onTeam: (teamId: string) => void;
  readonly onBack: () => void;
}

/** The note under the transfer for a driver who sat seasons out before the move. */
function timeOut({ fromYear, seasonsOut }: TransferRow): string {
  return `last raced ${fromYear}, ${seasonsOut} ${seasonsOut === 1 ? 'season' : 'seasons'} out`;
}

export function Transfers({ rows, onDriver, onTeam, onBack }: TransfersProps) {
  return (
    <Screen
      title="Transfers"
      actions={
        <button type="button" onClick={onBack}>
          Back
        </button>
      }
    >
      <p>
        Every driver who moved to a new team in this career, most recent first, including drivers
        coming back after time out. Debuts and renewals are not listed.
      </p>
      <Table>
        <caption>Transfers</caption>
        <thead>
          <tr>
            <th scope="col" title="The season raced for the new team">
              Season
            </th>
            <th scope="col">Driver</th>
            <th scope="col" className={table.number} title="Age in the season of the move">
              Age
            </th>
            <th scope="col" title="From the team last raced for to the new team">
              Transfer
            </th>
            <th
              scope="col"
              className={table.debug}
              title="Debug: the old team's car rating, and its rank, in the season last raced for it"
            >
              From car
            </th>
            <th
              scope="col"
              className={table.debug}
              title="Debug: the new team's car rating, and its rank, in the season of the move"
            >
              To car
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className={table.empty}>
                No transfers yet
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={`${row.driverId}-${row.year}`}
                className={row.isPlayer ? table.highlight : undefined}
              >
                <td>{row.year}</td>
                <td>
                  <DriverLink driverId={row.driverId} name={row.name} onDriver={onDriver} />
                  <DriverMarkers rookie={false} titles={row.titles} />
                  <span className={table.detail}>{row.nationality}</span>
                </td>
                <td className={table.number}>{row.age}</td>
                <td>
                  <TeamLink teamId={row.fromTeamId} name={row.fromTeamName} onTeam={onTeam} />
                  <ArrowIcon label="to" />
                  <TeamLink teamId={row.toTeamId} name={row.toTeamName} onTeam={onTeam} />
                  {row.seasonsOut > 0 && <span className={table.detail}>{timeOut(row)}</span>}
                </td>
                <td className={table.debug}>
                  {rating(row.fromCarRating)}{' '}
                  <span className={table.rank}>({ordinal(row.fromCarRank)})</span>
                </td>
                <td className={table.debug}>
                  {rating(row.toCarRating)}{' '}
                  <span className={table.rank}>({ordinal(row.toCarRank)})</span>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </Screen>
  );
}
