import { DriverLink } from '../components/DriverLink';
import { Screen } from '../components/Screen';
import table from '../components/Table.module.css';
import type { DriverRef, TeamProfileView } from '../statsView';

interface TeamProfileProps {
  readonly profile: TeamProfileView;
  readonly onDriver: (driverId: string) => void;
  /** Returns to the screen the profile was opened from. */
  readonly onBack: () => void;
  /** Closes every open profile, back to the screen underneath. */
  readonly onClose: () => void;
}

function Drivers({
  drivers,
  onDriver,
}: {
  drivers: readonly DriverRef[];
  onDriver: (driverId: string) => void;
}) {
  return drivers.map((d, index) => (
    <span key={d.driverId}>
      {index > 0 && ', '}
      <DriverLink driverId={d.driverId} name={d.name} onDriver={onDriver} />
    </span>
  ));
}

function Facts({
  caption,
  rows,
}: {
  caption: string;
  rows: readonly (readonly [string, string])[];
}) {
  return (
    <table className={`${table.table} ${table.compact}`}>
      <caption>{caption}</caption>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function TeamProfile({ profile, onDriver, onBack, onClose }: TeamProfileProps) {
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
        {profile.isPlayerTeam ? 'Your team. ' : ''}
        {profile.drivers.length > 0 ? (
          <>
            Drivers: <Drivers drivers={profile.drivers} onDriver={onDriver} />.
          </>
        ) : (
          'Not on the grid this season.'
        )}
      </p>

      {profile.info.length > 0 && <Facts caption="This season" rows={profile.info} />}
      <Facts caption="Career" rows={profile.totals} />

      <table className={table.table}>
        <caption>Season by season</caption>
        <thead>
          <tr>
            <th scope="col">Year</th>
            <th scope="col">Drivers</th>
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
              1-2
            </th>
            <th scope="col" className={table.number}>
              DNF
            </th>
            <th scope="col" className={table.debug} title="Debug: car rating that season">
              Car
            </th>
            <th scope="col" className={table.debug} title="Debug: chance a car finishes">
              Rel
            </th>
            <th scope="col" className={table.debug} title="Debug: position on pace alone">
              Exp
            </th>
            <th scope="col">Pts</th>
          </tr>
        </thead>
        <tbody>
          {profile.seasons.map((s) => (
            <tr key={s.year}>
              <td>{s.year}</td>
              <td>
                <Drivers drivers={s.drivers} onDriver={onDriver} />
              </td>
              <td className={table.number}>
                {s.complete ? `P${s.position}` : `P${s.position} (running)`}
              </td>
              <td className={table.number}>{s.wins}</td>
              <td className={table.number}>{s.podiums}</td>
              <td className={table.number}>{s.oneTwos}</td>
              <td className={table.number}>{s.dnfs}</td>
              <td className={table.debug}>{s.carRating}</td>
              <td className={table.debug}>{(s.reliability * 100).toFixed(0)}%</td>
              <td className={table.debug}>{s.expected}</td>
              <td>{s.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Screen>
  );
}
