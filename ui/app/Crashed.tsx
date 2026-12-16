import { Screen } from '../shared/components/Screen';

interface CrashedProps {
  readonly onReload: () => void;
}

/** Shown when a screen fails to render. The game autosaves after every race, so reloading is safe. */
export function Crashed({ onReload }: CrashedProps) {
  return (
    <Screen
      title="Something went wrong"
      actions={
        <button type="button" onClick={onReload}>
          Reload
        </button>
      }
    >
      <p>This screen could not be shown. Your career is saved up to the last race.</p>
      <p>The technical details are in the browser console.</p>
    </Screen>
  );
}
