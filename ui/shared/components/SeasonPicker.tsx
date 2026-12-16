interface SeasonPickerProps {
  /** The season shown. */
  readonly year: number;
  /** Every season of the career, oldest first. */
  readonly years: readonly number[];
  readonly onYear: (year: number) => void;
}

/** Chooses which season of the career a screen shows. */
export function SeasonPicker({ year, years, onYear }: SeasonPickerProps) {
  return (
    <label>
      Season{' '}
      <select value={year} onChange={(event) => onYear(Number(event.target.value))}>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </label>
  );
}
