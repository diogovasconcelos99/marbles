import { Screen } from '../../shared/components/Screen';

interface ConfirmNewGameProps {
  /** The career that would be replaced, and where it stands. */
  readonly driverName: string;
  readonly year: number;
  readonly racesRun: number;
  readonly rounds: number;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function ConfirmNewGame({
  driverName,
  year,
  racesRun,
  rounds,
  onConfirm,
  onCancel,
}: ConfirmNewGameProps) {
  return (
    <Screen
      title="Start a new game?"
      actions={
        <>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" onClick={onConfirm}>
            Start new game
          </button>
        </>
      }
    >
      <p>
        Your career as {driverName} is in progress ({year} season, {racesRun} of {rounds} races
        run). Starting a new game replaces it once you choose a driver.
      </p>
    </Screen>
  );
}
