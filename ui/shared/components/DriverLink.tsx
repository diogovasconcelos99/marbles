import table from './Table.module.css';

interface DriverLinkProps {
  readonly driverId: string;
  readonly name: string;
  readonly onDriver: (driverId: string) => void;
}

/** A driver's name that opens their profile. */
export function DriverLink({ driverId, name, onDriver }: DriverLinkProps) {
  return (
    <button type="button" className={table.link} onClick={() => onDriver(driverId)}>
      {name}
    </button>
  );
}
