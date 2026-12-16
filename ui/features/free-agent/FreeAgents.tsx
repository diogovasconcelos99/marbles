import { DriverLink } from '../../shared/components/DriverLink';
import { DriverMarkers } from '../../shared/components/DriverMarkers';
import { Screen } from '../../shared/components/Screen';
import { Table } from '../../shared/components/Table';
import table from '../../shared/components/Table.module.css';
import { TeamLink } from '../../shared/components/TeamLink';
import { rating } from '../../shared/format';
import type { FreeAgentRow, FreeAgentsView } from './freeAgentsView';

interface FreeAgentsProps {
  readonly view: FreeAgentsView;
  readonly onDriver: (driverId: string) => void;
  readonly onTeam: (teamId: string) => void;
  readonly onBack: () => void;
}

function LastRaced({ row, onTeam }: { row: FreeAgentRow; onTeam: (teamId: string) => void }) {
  if (row.lastSeason !== null && row.lastTeamId !== null) {
    return (
      <>
        {row.lastSeason},{' '}
        <TeamLink teamId={row.lastTeamId} name={row.lastTeamName} onTeam={onTeam} />
      </>
    );
  }
  return row.prospectSince !== null ? `Prospect since ${row.prospectSince}` : 'Never';
}

export function FreeAgents({ view, onDriver, onTeam, onBack }: FreeAgentsProps) {
  return (
    <Screen
      title="Free agents"
      actions={
        <button type="button" onClick={onBack}>
          Back
        </button>
      }
    >
      <p>
        Drivers without a seat in {view.year}, best rated first. Teams sign from this pool each
        winter, together with the drivers whose contract ends and new prospects.
      </p>
      <Table>
        <caption>Pool</caption>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Driver</th>
            <th scope="col" className={table.number}>
              Age
            </th>
            <th scope="col" className={table.debug} title="Debug: race pace">
              Race
            </th>
            <th scope="col" className={table.debug} title="Debug: qualifying pace">
              Quali
            </th>
            <th
              scope="col"
              className={table.debug}
              title="Debug: the overall pace teams rate the driver at, projected ahead while still improving"
            >
              Rated
            </th>
            <th scope="col">Last raced</th>
            <th
              scope="col"
              title="Winters in a row the driver can still go unsigned, the coming one included, before retiring"
            >
              Winters left
            </th>
          </tr>
        </thead>
        <tbody>
          {view.rows.length === 0 ? (
            <tr>
              <td colSpan={8} className={table.empty}>
                No free agents
              </td>
            </tr>
          ) : (
            view.rows.map((row, index) => (
              <tr key={row.driverId} className={row.isPlayer ? table.highlight : undefined}>
                <td>{index + 1}</td>
                <td>
                  <DriverLink driverId={row.driverId} name={row.name} onDriver={onDriver} />
                  <DriverMarkers rookie={false} titles={row.titles} />
                  <span className={table.detail}>{row.nationality}</span>
                </td>
                <td className={table.number}>{row.age}</td>
                <td className={table.debug}>{rating(row.racePace)}</td>
                <td className={table.debug}>{rating(row.qualifyingPace)}</td>
                <td className={table.debug}>{rating(row.ratedPace)}</td>
                <td>
                  <LastRaced row={row} onTeam={onTeam} />
                </td>
                <td>{row.seatlessWintersLeft}</td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </Screen>
  );
}
