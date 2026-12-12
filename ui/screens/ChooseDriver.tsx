import { Screen } from '../components/Screen';
import type { TeamOption } from '../driverOptions';
import { carRating, rating } from '../format';
import styles from './ChooseDriver.module.css';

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
          <p>Car rating {carRating(team.carRating)}</p>
          <ul className={styles.drivers}>
            {team.drivers.map((driver) => (
              <li key={driver.driverId}>
                <button type="button" onClick={() => onChoose(driver.driverId)}>
                  {driver.driverName}
                </button>
                <span>Age {driver.age}</span>
                <span>Race pace {rating(driver.racePace)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Screen>
  );
}
