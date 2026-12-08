import { Screen } from '../components/Screen';

export interface NextRace {
  readonly circuitName: string;
  /** 1-based. */
  readonly round: number;
  readonly rounds: number;
}

interface CalendarProps {
  /** Who the player races as. */
  readonly driverName: string;
  readonly teamName: string;
  /** Null when the season is complete: Next race is then not offered. */
  readonly nextRace: NextRace | null;
  readonly onNextRace: () => void;
  readonly onStandings: () => void;
  readonly onMenu: () => void;
}

export function Calendar({
  driverName,
  teamName,
  nextRace,
  onNextRace,
  onStandings,
  onMenu,
}: CalendarProps) {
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
          {nextRace && (
            <button type="button" onClick={onNextRace}>
              Next race
            </button>
          )}
        </>
      }
    >
      <p>
        Racing as {driverName} for {teamName}.
      </p>
      <p>
        {nextRace
          ? `Next: ${nextRace.circuitName}, round ${nextRace.round} of ${nextRace.rounds}`
          : 'The season is complete.'}
      </p>
    </Screen>
  );
}
