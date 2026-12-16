import { DriverLink } from './DriverLink';
import table from './Table.module.css';

export interface DriverRef {
  readonly driverId: string;
  readonly name: string;
}

interface DriverListLinkProps {
  readonly drivers: readonly DriverRef[];
  readonly onDriver: (driverId: string) => void;
}

/**
 * Drivers' names joined with commas, each opening its profile. A name never breaks across lines;
 * a long list breaks between names.
 */
export function DriverListLink({ drivers, onDriver }: DriverListLinkProps) {
  return drivers.map((d, index) => (
    <span key={d.driverId}>
      {index > 0 && ', '}
      <span className={table.nowrap}>
        <DriverLink driverId={d.driverId} name={d.name} onDriver={onDriver} />
      </span>
    </span>
  ));
}
