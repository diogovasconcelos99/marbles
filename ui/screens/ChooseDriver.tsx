import { Screen } from '../components/Screen';

interface ChooseDriverProps {
  readonly onConfirm: () => void;
  readonly onBack: () => void;
}

export function ChooseDriver({ onConfirm, onBack }: ChooseDriverProps) {
  return (
    <Screen
      title="Choose driver"
      actions={
        <>
          <button type="button" onClick={onBack}>
            Back
          </button>
          <button type="button" onClick={onConfirm}>
            Start season
          </button>
        </>
      }
    >
      <p>The driver list arrives in the next step.</p>
    </Screen>
  );
}
