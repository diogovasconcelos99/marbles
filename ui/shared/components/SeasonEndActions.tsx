import { RetireButton } from './RetireButton';

interface SeasonEndActionsProps {
  readonly driverName: string;
  /** Whether the player may retire now; Retire is only shown when true. */
  readonly canRetire: boolean;
  /** Called only once the player confirms (see RetireButton). */
  readonly onRetire: () => void;
  readonly onNextSeason: () => void;
  /** Disables both while true, for example while the last race is being saved. */
  readonly busy: boolean;
}

/**
 * What the player can do once the season is over: retire, when they may, and go on to the next
 * season. Shared by Calendar and Standings, which offer both in the same way.
 */
export function SeasonEndActions({
  driverName,
  canRetire,
  onRetire,
  onNextSeason,
  busy,
}: SeasonEndActionsProps) {
  return (
    <>
      {canRetire && <RetireButton driverName={driverName} onRetire={onRetire} busy={busy} />}
      <button type="button" onClick={onNextSeason} disabled={busy}>
        Next season
      </button>
    </>
  );
}
