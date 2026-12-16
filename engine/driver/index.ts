/**
 * Public API of the driver context. Import from here, never from its files.
 *
 * The driver lifecycle: who a driver is, how they age, when they retire and the new prospects who
 * join each winter.
 */
export { ageDrivers, ageIn, projectedOverallPace } from './ageing';
export {
  ageingBalanceSchema,
  retirementBalanceSchema,
  rookieBalanceSchema,
  type AgeingBalance,
} from './balance';
export { retireDrivers } from './retirement';
export { createProspect, driverIdFor } from './rookie';
export {
  driverSchema,
  isActive,
  isProspect,
  isRookieIn,
  nationalitySchema,
  overallPace,
  type Driver,
  type RetirementReason,
} from './schema';
