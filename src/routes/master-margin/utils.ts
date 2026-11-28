import { and, gte, isNull, lte, ne, or, sql } from 'drizzle-orm'

import type { Transaction } from '#/libs/database'

import { margin } from '#/libs/database/schema/master'

import { MarginRangeOverlapError } from './errors'

export async function assertNoMarginRangeOverlap(
  tx: Transaction,
  minNominal: number,
  maxNominal: number | null,
  excludeId?: number,
) {
  await tx.execute(sql`lock table ${margin} in share row exclusive mode`)

  const [overlapping] = await tx
    .select({ id: margin.id })
    .from(margin)
    .where(
      and(
        excludeId === undefined ? undefined : ne(margin.id, excludeId),
        maxNominal === null ? undefined : lte(margin.minNominal, maxNominal),
        or(isNull(margin.maxNominal), gte(margin.maxNominal, minNominal)),
      ),
    )
    .limit(1)

  if (overlapping) {
    throw new MarginRangeOverlapError()
  }
}
