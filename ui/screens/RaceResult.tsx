import { DriverLink } from '../components/DriverLink';
import { Screen } from '../components/Screen';
import { TeamLink } from '../components/TeamLink';
import type { RaceResultView } from '../raceResultView';
import table from '../components/Table.module.css';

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
      <table className={table.table}>
        <thead>
          <tr>
            <th scope="col">Pos</th>
            <th scope="col">Driver</th>
            <th scope="col">Team</th>
            <th scope="col">Pts</th>
          </tr>
        </thead>
        <tbody>
          {race.rows.map((row) => (
            <tr key={row.driverId} className={row.isPlayer ? table.highlight : undefined}>
              <td>{row.position ?? 'DNF'}</td>
              <td>
                <DriverLink driverId={row.driverId} name={row.driverName} onDriver={onDriver} />
              </td>
              <td>
                <TeamLink teamId={row.teamId} name={row.teamName} onTeam={onTeam} />
              </td>
              <td>{row.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Screen>
  );
}
