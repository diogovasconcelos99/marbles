/**
 * Every tuning knob of the game, as balance.json holds them. Each context owns the schema of its
 * own knobs; this composes them in the file's layout.
 */
import { z } from 'zod';
import { ageingBalanceSchema, retirementBalanceSchema, rookieBalanceSchema } from '../driver';
import { contractBalanceSchema, marketBalanceSchema } from '../market';
import { raceBalanceSchema } from '../racing';
import { seasonBalanceSchema } from '../season';
import { developmentBalanceSchema } from '../team';

export const balanceSchema = z
  .strictObject({
    ...raceBalanceSchema.shape,
    ...seasonBalanceSchema.shape,
    development: developmentBalanceSchema,
    ageing: ageingBalanceSchema,
    retirement: retirementBalanceSchema,
    market: marketBalanceSchema,
    contracts: contractBalanceSchema,
    rookies: rookieBalanceSchema,
  })
  .readonly();

export type Balance = z.infer<typeof balanceSchema>;
