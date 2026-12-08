import { Screen } from '../components/Screen';

interface StandingsProps {
  readonly onCalendar: () => void;
}

export function Standings({ onCalendar }: StandingsProps) {
  return (
    <Screen
      title="Standings"
      actions={
        <button type="button" onClick={onCalendar}>
          Calendar
        </button>
      }
    >
      <p>Standings are not built yet.</p>
    </Screen>
  );
}
