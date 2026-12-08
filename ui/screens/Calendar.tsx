import { Screen } from '../components/Screen';

interface CalendarProps {
  /** Who the player races as. */
  readonly driverName: string;
  readonly teamName: string;
  readonly onNextRace: () => void;
  readonly onStandings: () => void;
  readonly onMenu: () => void;
}

export function Calendar({ driverName, teamName, onNextRace, onStandings, onMenu }: CalendarProps) {
  return (
    <Screen
      title="Calendar"
      actions={
        <>
          <button type="button" onClick={onMenu}>
            Main menu
          </button>
          <button type="button" onClick={onStandings}>
            Standings
          </button>
          <button type="button" onClick={onNextRace}>
            Next race
          </button>
        </>
      }
    >
      <p>
        Racing as {driverName} for {teamName}.
      </p>
      <p>The season calendar is not built yet.</p>
    </Screen>
  );
}
