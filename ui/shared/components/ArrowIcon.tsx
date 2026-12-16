import table from './Table.module.css';

interface ArrowIconProps {
  /** What the arrow means, read out by screen readers. */
  readonly label: string;
}

/**
 * A right arrow drawn as an icon, in the text colour, so it looks the same on every system
 * instead of depending on how the font draws an arrow character.
 */
export function ArrowIcon({ label }: ArrowIconProps) {
  return (
    <svg
      className={table.arrow}
      role="img"
      aria-label={label}
      viewBox="0 0 16 16"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" />
    </svg>
  );
}
