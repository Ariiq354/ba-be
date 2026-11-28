import { eq } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'

import type { Transaction } from '#/libs/database'

import { assertActiveAccounts } from '#/libs/akun'
import { AkunId } from '#/libs/config'
import { user } from '#/libs/database/schema/auth'
import { jurnal, jurnalDetail } from '#/libs/database/schema/jurnal'
import { pembiayaan } from '#/libs/database/schema/pembiayaan'
import { getJakartaDate } from '#/libs/date'
import { assertMember } from '#/libs/penggunaAccess'

import { InvalidPembiayaanError } from './errors'

export const member = alias(user, 'member')
export const creator = alias(user, 'creator')
export const approver = alias(user, 'approver')

export function calculatePembiayaanMargin(jumlahPokok: number, persenMarginTahun: number, jangkaWaktuBulan: number) {
  const jumlahMargin = Number(
    (2n * BigInt(jumlahPokok) * BigInt(persenMarginTahun) * BigInt(jangkaWaktuBulan) + 1200n) / 2400n,
  )
  if (!Number.isSafeInteger(jumlahMargin) || !Number.isSafeInteger(jumlahPokok + jumlahMargin)) {
    throw new InvalidPembiayaanError('Nominal pembiayaan melebihi batas aman')
  }
  return jumlahMargin
}

export async function recordWakalahTransfer(tx: Transaction, target: typeof pembiayaan.$inferSelect, adminId: number) {
  await assertMember(tx, target.userId)
  await assertActiveAccounts(tx, [target.akunId, AkunId.UANGMUKAPEMBELIAN])

  const transferredAt = new Date()
  const tanggalTransfer = getJakartaDate(transferredAt)
  const [createdJournal] = await tx
    .insert(jurnal)
    .values({
      kodeTransaksi: target.kodeTransaksi,
      tanggalTransaksi: tanggalTransfer,
      keterangan: 'Akad wakalah',
    })
    .returning({ id: jurnal.id })
  if (!createdJournal) {
    throw new Error('Jurnal wakalah gagal dibuat')
  }

  await tx.insert(jurnalDetail).values([
    {
      jurnalId: createdJournal.id,
      userId: target.userId,
      akunId: AkunId.UANGMUKAPEMBELIAN,
      debit: target.jumlahPokok,
      kredit: 0,
    },
    {
      jurnalId: createdJournal.id,
      userId: target.userId,
      akunId: target.akunId,
      debit: 0,
      kredit: target.jumlahPokok,
    },
  ])
  await tx
    .update(pembiayaan)
    .set({ tanggalTransfer, transferredBy: adminId, transferredAt })
    .where(eq(pembiayaan.id, target.id))
}
