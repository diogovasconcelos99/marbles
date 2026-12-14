import { DriverListLink } from '../components/DriverListLink';
import { FactsTable } from '../components/FactsTable';
import { Screen } from '../components/Screen';
import { TeamLink } from '../components/TeamLink';
import table from '../components/Table.module.css';
import {
  championTitle,
  debutLine,
  NO_VALUE,
  ordinal,
  position,
  rating,
  RETIREMENT_DETAILS,
} from '../format';
import type { DriverProfileView } from '../statsView';

interface DriverProfileProps {
  readonly profile: DriverProfileView;
  /** Returns to the screen the profile was opened from. */
  readonly onBack: () => void;
  /** Closes every open profile, back to the screen underneath. */
  readonly onClose: () => void;
  /** Opens a team's profile. */
  readonly onTeam: (teamId: string) => void;
  /** Opens another driver's profile, such as a teammate's. */
  readonly onDriver: (driverId: string) => void;
  /** Opens a season's standings. */
  readonly onYear: (year: number) => void;
}

export function DriverProfile({
  profile,
  onBack,
  onTeam,
  onDriver,
  onYear,
  onClose,
}: DriverProfileProps) {
  const { headToHead: h2h } = profile;
  const yearLink = (year: number) => (
    <button type="button" className={table.link} onClick={() => onYear(year)}>
      {year}
    </button>
  );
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
        {profile.nationality}.{' '}
        {profile.teamId ? (
          <>
            Drives for <TeamLink teamId={profile.teamId} name={profile.teamName} onTeam={onTeam} />.
          </>
        ) : profile.retiredAfter !== null ? (
          `Retired after ${profile.retiredAfter}${profile.retirementReason === null ? '' : RETIREMENT_DETAILS[profile.retirementReason]}.`
        ) : profile.prospect ? (
          'Prospect, yet to race: a free agent.'
        ) : (
          'Not on the grid this season: a free agent.'
        )}{' '}
        {profile.rookie ? 'Rookie season. ' : ''}
        {debutLine(profile.prospectSince, profile.debutYear)}{' '}
        {profile.titleYears.length > 0
          ? `${championTitle(profile.titleYears.length)} (${profile.titleYears.join(', ')}). `
          : ''}
        Age {profile.age} (born {profile.birthYear}).{' '}
        <span className={table.detail}>
          Debug: race pace {profile.racePace === null ? NO_VALUE : rating(profile.racePace)},
          qualifying pace{' '}
          {profile.qualifyingPace === null ? NO_VALUE : rating(profile.qualifyingPace)}
        </span>
      </p>

      <FactsTable caption="Career" rows={profile.totals} />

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
            <th scope="row">Qualifying</th>
            <td className={table.number}>{h2h.qualifyingAhead}</td>
            <td>{h2h.qualifyingBehind}</td>
          </tr>
          <tr>
            <th scope="row">Seasons (standings)</th>
            <td className={table.number}>{h2h.seasonsAhead}</td>
            <td>{h2h.seasonsBehind}</td>
          </tr>
        </tbody>
      </table>

      <table className={`${table.table} ${table.dense}`}>
        <caption>Season by season</caption>
        <thead>
          <tr>
            <th scope="col">Year</th>
            <th scope="col" className={table.number}>
              Age
            </th>
            <th scope="col">Team</th>
            <th
              scope="col"
              className={table.debug}
              title="Debug: car rating that season, and its rank among that season's cars"
            >
              Car
            </th>
            <th scope="col">Teammate</th>
            <th
              scope="col"
              className={table.number}
              title="Against teammates on the starting grid: ahead - behind"
            >
              Quali H2H
            </th>
            <th
              scope="col"
              className={table.number}
              title="Against teammates in races where both finished: ahead - behind"
            >
              Race H2H
            </th>
            <th scope="col" className={table.number}>
              Pos
            </th>
            <th scope="col" className={table.number}>
              Poles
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
            <th scope="col" className={table.debug} title="Debug: race pace that season">
              Race
            </th>
            <th scope="col" className={table.debug} title="Debug: qualifying pace that season">
              Quali
            </th>
            <th scope="col">Pts</th>
          </tr>
        </thead>
        <tbody>
          {profile.seasons.map((s) =>
            s.kind === 'seatless' ? (
              <tr key={s.year}>
                <td>{yearLink(s.year)}</td>
                <td className={table.number}>{s.age}</td>
                <td colSpan={10} className={table.empty}>
                  No team
                </td>
                <td className={table.debug}>
                  {s.racePace === null ? NO_VALUE : rating(s.racePace)}
                </td>
                <td className={table.debug}>
                  {s.qualifyingPace === null ? NO_VALUE : rating(s.qualifyingPace)}
                </td>
                <td />
              </tr>
            ) : (
              <tr key={s.year}>
                <td>{yearLink(s.year)}</td>
                <td className={table.number}>{s.age}</td>
                <td className={table.nowrap}>
                  <TeamLink teamId={s.teamId} name={s.teamName} onTeam={onTeam} />
                </td>
                <td className={`${table.debug} ${table.ranked}`}>
                  {rating(s.carRating)} <span className={table.rank}>({ordinal(s.carRank)})</span>
                </td>
                <td>
                  <DriverListLink drivers={s.teammates} onDriver={onDriver} />
                </td>
                <td className={`${table.number} ${table.nowrap}`}>{s.qualifyingHeadToHead}</td>
                <td className={`${table.number} ${table.nowrap}`}>{s.raceHeadToHead}</td>
                <td className={table.number}>{position(s.position, s.complete)}</td>
                <td className={table.number}>{s.poles}</td>
                <td className={table.number}>{s.wins}</td>
                <td className={table.number}>{s.podiums}</td>
                <td className={table.number}>{s.dnfs}</td>
                <td className={table.debug}>{rating(s.racePace)}</td>
                <td className={table.debug}>{rating(s.qualifyingPace)}</td>
                <td>{s.points}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </Screen>
  );
}
