import { Screen } from '../../shared/components/Screen';
import { rating } from '../../shared/format';
import styles from './ChooseDriver.module.css';
import type { TeamOption } from './driverOptions';

interface ChooseDriverProps {
  readonly teams: readonly TeamOption[];
  readonly onChoose: (driverId: string) => void;
  readonly onBack: () => void;
}

export function ChooseDriver({ teams, onChoose, onBack }: ChooseDriverProps) {
  return (
    <Screen
      title="Choose driver"
      actions={
        <button type="button" onClick={onBack}>
          Back
        </button>
      }
    >
      {teams.map((team) => (
        <section key={team.teamId}>
          <h2>{team.teamName}</h2>
          <p>Car rating {rating(team.carRating)}</p>
          <ul className={styles.drivers}>
            {team.drivers.map((driver) => (
              <li key={driver.driverId}>
                <button type="button" onClick={() => onChoose(driver.driverId)}>
                  {driver.driverName}
                </button>
                <span>Age {driver.age}</span>
                <span>Quali {rating(driver.qualifyingPace)}</span>
                <span>Race {rating(driver.racePace)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Screen>
  );
}
