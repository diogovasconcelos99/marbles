/*
 * One collator for every list sorted by name. `localeCompare` without a locale sorts by the
 * browser's language, so two players could see the same ties in different orders; this one always
 * uses English rules, which still place accented names where a reader expects them ("Álvaro" next
 * to "Alvaro", not after "Zhou").
 */
const collator = new Intl.Collator('en');

/** Orders two names the same way in every browser: alphabetically, accents in place. */
export function compareNames(a: string, b: string): number {
  return collator.compare(a, b);
}
