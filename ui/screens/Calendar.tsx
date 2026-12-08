import { Screen } from '../components/Screen';

interface CalendarProps {
  readonly onNextRace: () => void;
  readonly onStandings: () => void;
  readonly onMenu: () => void;
}

export function Calendar({ onNextRace, onStandings, onMenu }: CalendarProps) {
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
      <p>The season calendar is not built yet.</p>
    </Screen>
  );
}
