import { championMark, championTitle, ROOKIE_MARK } from '../format';
import table from './Table.module.css';

interface DriverMarkersProps {
  /** True in the driver's first season. */
  readonly rookie: boolean;
  /** Titles won so far. */
  readonly titles: number;
}

/** Small tags after a driver's name: rookie and champion. Nothing for a driver with neither. */
export function DriverMarkers({ rookie, titles }: DriverMarkersProps) {
  return (
    <>
      {rookie && (
        <span className={table.marker} title="Rookie">
          {ROOKIE_MARK}
        </span>
      )}
      {titles > 0 && (
        <span className={table.marker} title={championTitle(titles)}>
          {championMark(titles)}
        </span>
      )}
    </>
  );
}
