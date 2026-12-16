import { Screen } from '../../shared/components/Screen';

interface MainMenuProps {
  readonly onNewGame: () => void;
  /** Omit when there is no saved game: the Continue button is then not offered. */
  readonly onContinue?: (() => void) | undefined;
}

export function MainMenu({ onNewGame, onContinue }: MainMenuProps) {
  return (
    <Screen
      title="Parc Fermé"
      actions={
        <>
          {onContinue && (
            <button type="button" onClick={onContinue}>
              Continue
            </button>
          )}
          <button type="button" onClick={onNewGame}>
            New game
          </button>
        </>
      }
    />
  );
}
