import { DriverLink } from '../../shared/components/DriverLink';
import { DriverMarkers } from '../../shared/components/DriverMarkers';
import { Screen } from '../../shared/components/Screen';
import { SeasonEndActions } from '../../shared/components/SeasonEndActions';
import { SeasonPicker } from '../../shared/components/SeasonPicker';
import { Table } from '../../shared/components/Table';
import table from '../../shared/components/Table.module.css';
import { TeamLink } from '../../shared/components/TeamLink';
import { percent, rating, signed } from '../../shared/format';
import type { StandingRow, StandingsView } from './standingsView';

interface StandingsProps {
  readonly standings: StandingsView;
  /** Every season of the career, oldest first, for the season picker. */
  readonly years: readonly number[];
  /** False for a past season: Next season is then not offered. */
  readonly currentYear: boolean;
  /** Shows another season of the career. */
  readonly onYear: (year: number) => void;
  readonly onCalendar: () => void;
  /** Opens a driver's profile. */
  readonly onDriver: (driverId: string) => void;
  /** Opens a team's profile. */
  readonly onTeam: (teamId: string) => void;
  /** Offered once the season is complete. */
  readonly onNextSeason: () => void;
  /** The player's driver, named when asking to confirm retiring. */
  readonly driverName: string;
  /** Offers Retire: the current season is complete and the player has not retired. */
  readonly canRetire?: boolean;
  readonly onRetire: () => void;
  /** Next season is disabled while true, for example while the last race is being saved. */
  readonly busy?: boolean;
}

function StandingsTable({
  caption,
  rows,
  onDriver,
  onTeam,
}: {
  caption: string;
  rows: readonly StandingRow[];
  /** Set for the drivers' table: names open driver profiles and a team column is shown. */
  onDriver?: (driverId: string) => void;
  onTeam: (teamId: string) => void;
}) {
  const drivers = onDriver !== undefined;
  return (
    <Table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Pos</th>
          <th scope="col">{drivers ? 'Driver' : 'Team'}</th>
          {drivers && <th scope="col">Team</th>}
          <th scope="col" className={table.number}>
            Wins
          </th>
          <th scope="col" className={table.number}>
            Poles
          </th>
          <th scope="col" className={table.number}>
            Pod
          </th>
          <th scope="col" className={table.number}>
            DNF
          </th>
          {drivers && (
            <th scope="col" className={table.debug} title="Debug: driver qualifying pace">
              Quali
            </th>
          )}
          <th scope="col" className={table.debug} title="Debug: driver race pace or car rating">
            {drivers ? 'Race' : 'Car'}
          </th>
          {!drivers && (
            <th scope="col" className={table.debug} title="Debug: chance a car finishes">
              Rel
            </th>
          )}
          {drivers && (
            <th scope="col" className={table.debug} title="Debug: driver season form offset">
              Form
            </th>
          )}
          <th scope="col" className={table.debug} title="Debug: position on pace alone">
            Exp
          </th>
          <th scope="col">Pts</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className={row.isPlayer ? table.highlight : undefined}>
            <td>{row.position}</td>
            <td>
              {onDriver ? (
                <>
                  <DriverLink driverId={row.id} name={row.name} onDriver={onDriver} />
                  {row.markers && <DriverMarkers {...row.markers} />}
                </>
              ) : (
                <TeamLink teamId={row.id} name={row.name} onTeam={onTeam} />
              )}
            </td>
            {drivers && (
              <td>
                {row.teamId && row.teamName ? (
                  <TeamLink teamId={row.teamId} name={row.teamName} onTeam={onTeam} />
                ) : null}
              </td>
            )}
            <td className={table.number}>{row.wins}</td>
            <td className={table.number}>{row.poles}</td>
            <td className={table.number}>{row.podiums}</td>
            <td className={table.number}>{row.dnfs}</td>
            {drivers && <td className={table.debug}>{rating(row.debug.qualifying ?? 0)}</td>}
            <td className={table.debug}>{rating(row.debug.race)}</td>
            {!drivers && <td className={table.debug}>{percent(row.debug.reliability ?? 0)}</td>}
            {drivers && <td className={table.debug}>{signed(row.debug.form ?? 0)}</td>}
            <td className={table.debug}>{row.debug.expected}</td>
            <td>{row.points}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export function Standings({
  standings,
  years,
  currentYear,
  onYear,
  onCalendar,
  onDriver,
  onTeam,
  onNextSeason,
  driverName,
  canRetire = false,
  onRetire,
  busy = false,
}: StandingsProps) {
  const { year, drivers, constructors, complete } = standings;
  const [champion] = drivers;
  const [constructorsChampion] = constructors;
  return (
    <Screen
      title={complete ? `${year} final standings` : `${year} standings`}
      actions={
        <>
          <button type="button" onClick={onCalendar}>
            Calendar
          </button>
          {currentYear && complete && (
            <SeasonEndActions
              driverName={driverName}
              canRetire={canRetire}
              onRetire={onRetire}
              onNextSeason={onNextSeason}
              busy={busy}
            />
          )}
        </>
      }
    >
      <p>
        <SeasonPicker year={year} years={years} onYear={onYear} />
      </p>
      {complete && champion && constructorsChampion && (
        <p>
          Champion: <strong>{champion.name}</strong>. Constructors' champion:{' '}
          <strong>{constructorsChampion.name}</strong>.
        </p>
      )}
      <StandingsTable caption="Drivers" rows={drivers} onDriver={onDriver} onTeam={onTeam} />
      <StandingsTable caption="Constructors" rows={constructors} onTeam={onTeam} />
    </Screen>
  );
}
