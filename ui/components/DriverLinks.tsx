import type { DriverRef } from '../statsView';
import { DriverLink } from './DriverLink';

interface DriverLinksProps {
  readonly drivers: readonly DriverRef[];
  readonly onDriver: (driverId: string) => void;
}

/** Drivers' names joined with commas, each opening its profile. */
export function DriverLinks({ drivers, onDriver }: DriverLinksProps) {
  return drivers.map((d, index) => (
    <span key={d.driverId}>
      {index > 0 && ', '}
      <DriverLink driverId={d.driverId} name={d.name} onDriver={onDriver} />
    </span>
  ));
}
