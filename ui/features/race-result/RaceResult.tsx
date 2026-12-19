import { DriverLink } from '../../shared/components/DriverLink';
import { Screen } from '../../shared/components/Screen';
import { Table } from '../../shared/components/Table';
import table from '../../shared/components/Table.module.css';
import { TeamLink } from '../../shared/components/TeamLink';
import {
  NO_QUALIFYING_TIME_MARK,
  NO_QUALIFYING_TIME_TITLE,
  placesChange,
} from '../../shared/format';
import type { RaceResultView } from './raceResultView';

interface RaceResultProps {
  readonly race: RaceResultView;
  readonly onCalendar: () => void;
  readonly onStandings: () => void;
  /** Opens a driver's profile. */
  readonly onDriver: (driverId: string) => void;
  /** Opens a team's profile. */
  readonly onTeam: (teamId: string) => void;
}

export function RaceResult({ race, onCalendar, onStandings, onDriver, onTeam }: RaceResultProps) {
  return (
    <Screen
      title={race.circuitName}
      actions={
        <>
          <button type="button" onClick={onCalendar}>
            Calendar
          </button>
          <button type="button" onClick={onStandings}>
            Standings
          </button>
        </>
      }
    >
      <p>
        {race.year}, round {race.round} of {race.rounds}, {race.country}
      </p>
      <Table>
        <thead>
          <tr>
            <th scope="col">Pos</th>
            <th scope="col">Driver</th>
            <th scope="col">Team</th>
            <th scope="col" className={table.number}>
              Grid
            </th>
            <th scope="col" className={table.number} title="Places gained from the grid">
              +/-
            </th>
            <th scope="col" title="Each set of tyres: its compound and the laps completed on it">
              Tyres
            </th>
            <th
              scope="col"
              className={table.number}
              title="Behind the winner; for a car that did not finish, the lap it broke down on"
            >
              Gap
            </th>
            <th scope="col">Pts</th>
          </tr>
        </thead>
        <tbody>
          {race.rows.map((row) => (
            <tr key={row.driverId} className={row.isPlayer ? table.highlight : undefined}>
              <td>{row.position ?? 'DNF'}</td>
              <td>
                <DriverLink driverId={row.driverId} name={row.driverName} onDriver={onDriver} />
                {row.noQualifyingTime && (
                  <span className={table.marker} title={NO_QUALIFYING_TIME_TITLE}>
                    {NO_QUALIFYING_TIME_MARK}
                  </span>
                )}
              </td>
              <td>
                <TeamLink teamId={row.teamId} name={row.teamName} onTeam={onTeam} />
              </td>
              <td className={table.number}>{row.grid}</td>
              <td className={table.number}>{placesChange(row.placesGained)}</td>
              <td>{row.tyres}</td>
              <td className={table.number}>{row.gap}</td>
              <td>{row.points}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Screen>
  );
}
