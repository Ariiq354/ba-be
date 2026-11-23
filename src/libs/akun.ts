import { eq, inArray } from 'drizzle-orm'

import type { Transaction } from './database'

import { AkunId } from './config'
import { akunKeuangan } from './database/schema/akun'
import { InvalidAccountError } from './errors'

export const PAYMENT_METHODS = ['Transfer', 'Tunai'] as const

export const PAYMENT_ACCOUNTS = {
  Transfer: AkunId.BANKBSI,
  Tunai: AkunId.KAS,
} as const

export async function assertPaymentAccount(tx: Transaction, akunId: number) {
  const [paymentAccount] = await tx
    .select({ id: akunKeuangan.id, isActive: akunKeuangan.isActive })
    .from(akunKeuangan)
    .where(eq(akunKeuangan.id, akunId))

  if (!paymentAccount?.isActive) {
    throw new InvalidAccountError({ akunId })
  }
}

export async function assertActiveAccounts(tx: Transaction, accountIds: number[]) {
  const accounts = await tx
    .select({ id: akunKeuangan.id, isActive: akunKeuangan.isActive })
    .from(akunKeuangan)
    .where(inArray(akunKeuangan.id, accountIds))
  const activeIds = new Set(accounts.filter((account) => account.isActive).map((account) => account.id))
  const invalidId = accountIds.find((id) => !activeIds.has(id))

  if (invalidId !== undefined) {
    throw new InvalidAccountError({
      akunId: invalidId,
      message: 'Akun jurnal yang diperlukan tidak tersedia',
    })
  }
}
