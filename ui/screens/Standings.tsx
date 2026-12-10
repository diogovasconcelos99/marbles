import { DriverLink } from '../components/DriverLink';
import { Screen } from '../components/Screen';
import table from '../components/Table.module.css';
import type { StandingRow, StandingsView } from '../standingsView';

interface StandingsProps {
  readonly standings: StandingsView;
  readonly onCalendar: () => void;
  /** Opens a driver's profile. */
  readonly onDriver: (driverId: string) => void;
  /** Offered once the season is complete. */
  readonly onNextSeason: () => void;
  /** Next season is disabled while true, for example while the last race is being saved. */
  readonly busy?: boolean;
}

const signed = (value: number) => (value >= 0 ? '+' : '') + value.toFixed(1);

function StandingsTable({
  caption,
  rows,
  onDriver,
}: {
  caption: string;
  rows: readonly StandingRow[];
  /** Set for the drivers' table: names open profiles and a team column is shown. */
  onDriver?: (driverId: string) => void;
}) {
  const drivers = onDriver !== undefined;
  return (
    <table className={table.table}>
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
            Pod
          </th>
          <th scope="col" className={table.number}>
            DNF
          </th>
          <th scope="col" className={table.debug} title="Debug: driver skill or car rating">
            {drivers ? 'Skill' : 'Car'}
          </th>
          {!drivers && (
            <th scope="col" className={table.debug} title="Debug: chance a car finishes">
              Rel
            </th>
          )}
          <th scope="col" className={table.debug} title="Debug: season form offset">
            Form
          </th>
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
                <DriverLink driverId={row.id} name={row.name} onDriver={onDriver} />
              ) : (
                row.name
              )}
            </td>
            {drivers && <td>{row.teamName}</td>}
            <td className={table.number}>{row.wins}</td>
            <td className={table.number}>{row.podiums}</td>
            <td className={table.number}>{row.dnfs}</td>
            <td className={table.debug}>{row.debug.rating}</td>
            {!drivers && (
              <td className={table.debug}>{((row.debug.reliability ?? 0) * 100).toFixed(0)}%</td>
            )}
            <td className={table.debug}>{signed(row.debug.form)}</td>
            <td className={table.debug}>{row.debug.expected}</td>
            <td>{row.points}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Standings({
  standings,
  onCalendar,
  onDriver,
  onNextSeason,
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
          {complete && (
            <button type="button" onClick={onNextSeason} disabled={busy}>
              Next season
            </button>
          )}
        </>
      }
    >
      {complete && champion && constructorsChampion && (
        <p>
          Champion: <strong>{champion.name}</strong>. Constructors' champion:{' '}
          <strong>{constructorsChampion.name}</strong>.
        </p>
      )}
      <StandingsTable caption="Drivers" rows={drivers} onDriver={onDriver} />
      <StandingsTable caption="Constructors" rows={constructors} />
    </Screen>
  );
}
