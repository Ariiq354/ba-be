import { asc, inArray } from 'drizzle-orm'

import type { Transaction } from '#/libs/database'

import { akunKeuangan } from '#/libs/database/schema/akun'
import { ItemsNotFoundError } from '#/libs/errors'

import { InactiveAkunError, SameTemplateAkunError } from './errors'

export async function validateTemplateAkun(tx: Transaction, akunDebitId: number, akunKreditId: number) {
  if (akunDebitId === akunKreditId) {
    throw new SameTemplateAkunError()
  }

  const ids = [...new Set([akunDebitId, akunKreditId])]
  const rows = await tx
    .select({ id: akunKeuangan.id, isActive: akunKeuangan.isActive })
    .from(akunKeuangan)
    .where(inArray(akunKeuangan.id, ids))
    .orderBy(asc(akunKeuangan.id))
    .for('share')

  const existingIds = new Set(rows.map((row) => row.id))
  const missingIds = ids.filter((id) => !existingIds.has(id))
  if (missingIds.length > 0) {
    throw new ItemsNotFoundError({
      ids: missingIds,
      message: `Akun dengan ID '${missingIds.join(', ')}' tidak ditemukan`,
    })
  }

  const inactiveIds = rows.filter((row) => !row.isActive).map((row) => row.id)
  if (inactiveIds.length > 0) {
    throw new InactiveAkunError({ ids: inactiveIds })
  }
}
