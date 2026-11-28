import { asc, inArray } from 'drizzle-orm'
import { HTTPError } from 'elysia'

import type { Transaction } from './database'

import { AkunId } from './config'
import { akunKeuangan } from './database/schema/akun'
import { jurnal, jurnalDetail } from './database/schema/jurnal'
import { getJakartaDate } from './date'

export class PembiayaanEksternalNotFoundError extends HTTPError.id('PEMBIAYAAN_EKSTERNAL_NOT_FOUND', 404) {
  readonly id: number

  constructor({ id }: { id: number }) {
    super('Pembiayaan eksternal tidak ditemukan')
    this.id = id
  }
}

export class InvalidPembiayaanEksternalError extends HTTPError.id('INVALID_PEMBIAYAAN_EKSTERNAL', 400) {}

export class InvalidExternalAccountError extends HTTPError.id('INVALID_EXTERNAL_ACCOUNT', 400) {
  readonly akunId: number

  constructor({ akunId }: { akunId: number }) {
    super('Akun jurnal pembiayaan eksternal tidak tersedia, tidak aktif, atau kategori/saldo normal tidak sesuai')
    this.akunId = akunId
  }
}

export function getExternalTransactionDate(value?: string) {
  const today = getJakartaDate()
  const date = value ?? today
  const parsed = new Date(`${date}T00:00:00Z`)
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date.startsWith('0000') ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date ||
    date > today
  ) {
    throw new InvalidPembiayaanEksternalError('Tanggal transaksi harus valid dan tidak boleh di masa depan')
  }
  return date
}

export async function assertExternalAccounts(tx: Transaction, akunId: number, jumlahMargin: number) {
  const required = [
    { id: akunId, kategori: 'aktiva', normalBalance: 'debit' },
    { id: AkunId.HUTANGPEMBIAYAAN, kategori: 'pasiva', normalBalance: 'kredit' },
    ...(jumlahMargin > 0
      ? [
          { id: AkunId.HUTANGMARGINPEMBIAYAAN, kategori: 'pasiva', normalBalance: 'kredit' },
          { id: AkunId.BIAYAMARGINPEMBIAYAAN, kategori: 'biaya', normalBalance: 'debit' },
        ]
      : []),
  ]
  const requiredIds = [...new Set(required.map((account) => account.id))].toSorted((a, b) => a - b)
  const accounts = await tx
    .select()
    .from(akunKeuangan)
    .where(inArray(akunKeuangan.id, requiredIds))
    .orderBy(asc(akunKeuangan.id))
    .for('share')
  for (const requirement of required) {
    const account = accounts.find((candidate) => candidate.id === requirement.id)
    if (
      !account?.isActive ||
      account.kategori !== requirement.kategori ||
      account.normalBalance !== requirement.normalBalance
    ) {
      throw new InvalidExternalAccountError({ akunId: requirement.id })
    }
  }
}

export async function recordExternalJournal(
  tx: Transaction,
  adminId: number,
  data: { kodeTransaksi: string; tanggalTransaksi: string; keterangan: string | null },
  details: Array<{ akunId: number; debit: number; kredit: number }>,
) {
  if (
    details.length < 2 ||
    details.some(
      (detail) =>
        !Number.isSafeInteger(detail.debit) ||
        !Number.isSafeInteger(detail.kredit) ||
        detail.debit < 0 ||
        detail.kredit < 0 ||
        detail.debit > 0 === detail.kredit > 0,
    )
  ) {
    throw new InvalidPembiayaanEksternalError('Detail jurnal pembiayaan eksternal tidak valid')
  }

  const totalDebit = details.reduce((total, detail) => total + detail.debit, 0)
  const totalKredit = details.reduce((total, detail) => total + detail.kredit, 0)
  if (!Number.isSafeInteger(totalDebit) || !Number.isSafeInteger(totalKredit) || totalDebit !== totalKredit) {
    throw new InvalidPembiayaanEksternalError('Jurnal pembiayaan eksternal tidak seimbang')
  }

  const [created] = await tx.insert(jurnal).values(data).returning({ id: jurnal.id })
  if (!created) {
    throw new Error('Jurnal pembiayaan eksternal gagal dibuat')
  }
  await tx.insert(jurnalDetail).values(
    details.map((detail) => ({
      ...detail,
      jurnalId: created.id,
      userId: adminId,
    })),
  )
}
