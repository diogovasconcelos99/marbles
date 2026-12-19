/**
 * Strategy codes: a strategy written short, as race results keep it (see `strategyCodeSchema`). The
 * starting compound's letter, then each stop as its in-lap and the new compound's letter: "M27H" is
 * medium, then hard from lap 28.
 */
import { strategyCodeSchema, type Strategy, type TyreCompound } from './schema';

const COMPOUND_LETTERS: Readonly<Record<TyreCompound, string>> = {
  soft: 'S',
  medium: 'M',
  hard: 'H',
};

const COMPOUNDS_BY_LETTER: Readonly<Record<string, TyreCompound>> = {
  S: 'soft',
  M: 'medium',
  H: 'hard',
};

/* One stop in a code: its in-lap, then its compound's letter. */
const STOP_IN_CODE = /(\d+)([SMH])/g;

/** A strategy as its code: "M27H" for a medium start and a stop for hards at the end of lap 27. */
export function strategyCode({ startingCompound, stops }: Strategy): string {
  return (
    COMPOUND_LETTERS[startingCompound] +
    stops.map(({ lap, compound }) => `${lap}${COMPOUND_LETTERS[compound]}`).join('')
  );
}

/** The strategy a code was written from. Throws for a string that is not a strategy code. */
export function strategyOfCode(code: string): Strategy {
  if (!strategyCodeSchema.safeParse(code).success) {
    throw new RangeError(`"${code}" is not a strategy code`);
  }
  return {
    startingCompound: compoundOfLetter(code.charAt(0)),
    stops: [...code.matchAll(STOP_IN_CODE)].map(([, lap, letter]) => ({
      lap: Number(lap),
      compound: compoundOfLetter(letter ?? ''),
    })),
  };
}

function compoundOfLetter(letter: string): TyreCompound {
  const compound = COMPOUNDS_BY_LETTER[letter];
  if (!compound) throw new RangeError(`"${letter}" is not a compound's letter`);
  return compound;
}
