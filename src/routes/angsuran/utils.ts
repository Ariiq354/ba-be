import { and, eq, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'

import type { Transaction } from '#/libs/database'

import { user } from '#/libs/database/schema/auth'
import { angsuran } from '#/libs/database/schema/pembiayaan'

export const member = alias(user, 'member')
export const creator = alias(user, 'creator')
export const approver = alias(user, 'approver')

export async function getApprovedTotals(tx: Transaction, pembiayaanId: number) {
  const [totals] = await tx
    .select({
      totalPembayaran: sql<number>`coalesce(sum(${angsuran.jumlahPembayaran}), 0)`.mapWith(Number),
      totalMargin: sql<number>`coalesce(sum(${angsuran.jumlahMargin}), 0)`.mapWith(Number),
    })
    .from(angsuran)
    .where(and(eq(angsuran.pembiayaanId, pembiayaanId), eq(angsuran.statusApproved, 'approved')))

  return totals ?? { totalPembayaran: 0, totalMargin: 0 }
}
