import table from './Table.module.css';

interface TeamLinkProps {
  readonly teamId: string;
  readonly name: string;
  readonly onTeam: (teamId: string) => void;
}

/** A team's name that opens its profile. */
export function TeamLink({ teamId, name, onTeam }: TeamLinkProps) {
  return (
    <button type="button" className={table.link} onClick={() => onTeam(teamId)}>
      {name}
    </button>
  );
}
