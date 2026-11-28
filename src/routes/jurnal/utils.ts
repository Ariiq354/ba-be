import { inArray } from 'drizzle-orm'

import type { Transaction } from '#/libs/database'

import { akunKeuangan } from '#/libs/database/schema/akun'
import { jurnal, jurnalDetail } from '#/libs/database/schema/jurnal'
import { assertShuYearOpen } from '#/libs/laporanKeuangan'
import { allocateTransactionCode } from '#/libs/transaction'

import type * as JurnalModel from './model'

import { AkunNotFoundError, InactiveAkunError, InvalidJurnalError } from './errors'

export async function insertJurnal(tx: Transaction, userId: number, data: JurnalModel.Post['Body']) {
  if (data.tanggalTransaksi.startsWith('0000')) {
    throw new InvalidJurnalError({ reason: 'invalid_details' })
  }

  await assertShuYearOpen(tx, data.tanggalTransaksi)

  const akunIds = [...new Set(data.details.map((detail) => detail.akunId))]
  const accounts = await tx
    .select({ id: akunKeuangan.id, isActive: akunKeuangan.isActive })
    .from(akunKeuangan)
    .where(inArray(akunKeuangan.id, akunIds))
  const accountsById = new Map(accounts.map((account) => [account.id, account]))
  const missingIds = akunIds.filter((id) => !accountsById.has(id))
  if (missingIds.length > 0) {
    throw new AkunNotFoundError({ ids: missingIds })
  }

  const inactiveIds = akunIds.filter((id) => !accountsById.get(id)?.isActive)
  if (inactiveIds.length > 0) {
    throw new InactiveAkunError({ ids: inactiveIds })
  }

  const kodeTransaksi = await allocateTransactionCode(tx, 'jurnal', data.tanggalTransaksi)
  const [header] = await tx
    .insert(jurnal)
    .values({
      kodeTransaksi,
      tanggalTransaksi: data.tanggalTransaksi,
      keterangan: data.keterangan ?? null,
    })
    .returning({ id: jurnal.id })

  if (!header) {
    throw new Error('Jurnal header insert returned no row')
  }

  await tx.insert(jurnalDetail).values(
    data.details.map((detail) => ({
      jurnalId: header.id,
      akunId: detail.akunId,
      userId,
      debit: detail.debit,
      kredit: detail.kredit,
    })),
  )
}
