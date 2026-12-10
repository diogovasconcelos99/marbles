import { Screen } from '../components/Screen';
import { TeamLink } from '../components/TeamLink';
import table from '../components/Table.module.css';
import type { DriverProfileView } from '../statsView';

interface DriverProfileProps {
  readonly profile: DriverProfileView;
  /** Returns to the screen the profile was opened from. */
  readonly onBack: () => void;
  /** Closes every open profile, back to the screen underneath. */
  readonly onClose: () => void;
  /** Opens a team's profile. */
  readonly onTeam: (teamId: string) => void;
}

export function DriverProfile({ profile, onBack, onTeam, onClose }: DriverProfileProps) {
  const { headToHead: h2h } = profile;
  return (
    <Screen
      title={profile.name}
      actions={
        <>
          <button type="button" onClick={onBack}>
            Back
          </button>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <p>
        {profile.isPlayer ? 'You. ' : ''}
        {profile.teamId ? (
          <>
            Drives for <TeamLink teamId={profile.teamId} name={profile.teamName} onTeam={onTeam} />.
          </>
        ) : (
          'Not on the grid this season.'
        )}{' '}
        <span className={table.detail}>Debug: skill {profile.skill ?? '-'}</span>
      </p>

      <table className={`${table.table} ${table.compact}`}>
        <caption>Career</caption>
        <tbody>
          {profile.totals.map(([label, value]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className={`${table.table} ${table.compact}`}>
        <caption>Against teammates</caption>
        <thead>
          <tr>
            <th scope="col">Compared by</th>
            <th scope="col" className={table.number}>
              Ahead
            </th>
            <th scope="col">Behind</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Races (both finished)</th>
            <td className={table.number}>{h2h.racesAhead}</td>
            <td>{h2h.racesBehind}</td>
          </tr>
          <tr>
            <th scope="row">Seasons (standings)</th>
            <td className={table.number}>{h2h.seasonsAhead}</td>
            <td>{h2h.seasonsBehind}</td>
          </tr>
        </tbody>
      </table>

      <table className={table.table}>
        <caption>Season by season</caption>
        <thead>
          <tr>
            <th scope="col">Year</th>
            <th scope="col">Team</th>
            <th scope="col">Teammate</th>
            <th
              scope="col"
              className={table.number}
              title="Races where both finished: ahead v behind"
            >
              H2H
            </th>
            <th scope="col" className={table.number}>
              Pos
            </th>
            <th scope="col" className={table.number}>
              Wins
            </th>
            <th scope="col" className={table.number}>
              Pod
            </th>
            <th scope="col" className={table.number}>
              DNF
            </th>
            <th scope="col" className={table.debug} title="Debug: skill that season">
              Skill
            </th>
            <th scope="col">Pts</th>
          </tr>
        </thead>
        <tbody>
          {profile.seasons.map((s) => (
            <tr key={s.year}>
              <td>{s.year}</td>
              <td>
                <TeamLink teamId={s.teamId} name={s.teamName} onTeam={onTeam} />
              </td>
              <td>{s.teammateNames}</td>
              <td className={table.number}>{s.headToHead}</td>
              <td className={table.number}>
                {s.complete ? `P${s.position}` : `P${s.position} (running)`}
              </td>
              <td className={table.number}>{s.wins}</td>
              <td className={table.number}>{s.podiums}</td>
              <td className={table.number}>{s.dnfs}</td>
              <td className={table.debug}>{s.skill}</td>
              <td>{s.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Screen>
  );
}
