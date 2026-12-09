import { Screen } from '../components/Screen';

interface ConfirmNewGameProps {
  /** The season that would be replaced. */
  readonly driverName: string;
  readonly racesRun: number;
  readonly rounds: number;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function ConfirmNewGame({
  driverName,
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
        Your season as {driverName} is not finished ({racesRun} of {rounds} races run). Starting a
        new game replaces it once you choose a driver.
      </p>
    </Screen>
  );
}
