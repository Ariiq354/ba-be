import { sql } from 'drizzle-orm'
import { bigint, check, primaryKey, snakeCase, text } from 'drizzle-orm/pg-core'

export const transactionSequence = snakeCase.table(
  'transaction_sequence',
  {
    prefix: text().notNull(),
    dateSegment: text().notNull(),
    lastSequence: bigint({ mode: 'number' }).notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.prefix, table.dateSegment] }),
    check('transaction_sequence_non_negative_check', sql`${table.lastSequence} >= 0`),
  ],
)
