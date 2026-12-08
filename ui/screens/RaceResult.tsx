import { Screen } from '../components/Screen';

interface RaceResultProps {
  readonly onCalendar: () => void;
  readonly onStandings: () => void;
}

export function RaceResult({ onCalendar, onStandings }: RaceResultProps) {
  return (
    <Screen
      title="Race result"
      actions={
        <>
          <button type="button" onClick={onCalendar}>
            Calendar
          </button>
          <button type="button" onClick={onStandings}>
            Standings
          </button>
        </>
      }
    >
      <p>Race results are not built yet.</p>
    </Screen>
  );
}
