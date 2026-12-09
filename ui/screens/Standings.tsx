import { Screen } from '../components/Screen';
import table from '../components/Table.module.css';
import type { StandingRow, StandingsView } from '../standingsView';

interface StandingsProps {
  readonly standings: StandingsView;
  readonly onCalendar: () => void;
  /** Offered once the season is complete. */
  readonly onNextSeason: () => void;
  /** Next season is disabled while true, for example while the last race is being saved. */
  readonly busy?: boolean;
}

function StandingsTable({
  caption,
  rows,
  withTeam,
}: {
  caption: string;
  rows: readonly StandingRow[];
  withTeam: boolean;
}) {
  return (
    <table className={table.table}>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Pos</th>
          <th scope="col">{withTeam ? 'Driver' : 'Team'}</th>
          {withTeam && <th scope="col">Team</th>}
          <th scope="col" className={table.number}>
            Wins
          </th>
          <th scope="col">Pts</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className={row.isPlayer ? table.highlight : undefined}>
            <td>{row.position}</td>
            <td>{row.name}</td>
            {withTeam && <td>{row.teamName}</td>}
            <td className={table.number}>{row.wins}</td>
            <td>{row.points}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Standings({ standings, onCalendar, onNextSeason, busy = false }: StandingsProps) {
  const { drivers, constructors, complete } = standings;
  const [champion] = drivers;
  const [constructorsChampion] = constructors;
  return (
    <Screen
      title={complete ? 'Final standings' : 'Standings'}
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
      <StandingsTable caption="Drivers" rows={drivers} withTeam />
      <StandingsTable caption="Constructors" rows={constructors} withTeam={false} />
    </Screen>
  );
}
