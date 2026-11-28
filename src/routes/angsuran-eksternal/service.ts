import { and, desc, eq, ilike, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'

import { AkunId } from '#/libs/config'
import { db, escapeLikePattern } from '#/libs/database'
import { user } from '#/libs/database/schema/auth'
import { angsuranEksternal, pembiayaanEksternal } from '#/libs/database/schema/pembiayaan-eksternal'
import { assertShuYearOpen } from '#/libs/laporanKeuangan'
import { roundProportion } from '#/libs/math'
import {
  assertExternalAccounts,
  getExternalTransactionDate,
  PembiayaanEksternalNotFoundError,
  recordExternalJournal,
} from '#/libs/pembiayaanEksternal'
import { allocateTransactionCode } from '#/libs/transaction'

import type * as AngsuranEksternalModel from './model'

import { AngsuranEksternalExceedsRemainingError, InvalidAngsuranEksternalError } from './errors'

export const AngsuranEksternalService = {
  async getAngsuran(query: AngsuranEksternalModel.Get['Query']) {
    const creator = alias(user, 'external_payment_creator')
    const conditions = []
    if (query.pembiayaanEksternalId !== undefined) {
      conditions.push(eq(angsuranEksternal.pembiayaanEksternalId, query.pembiayaanEksternalId))
    }
    if (query.search) {
      const searchPattern = escapeLikePattern(query.search)
      conditions.push(
        or(
          ilike(angsuranEksternal.kodeTransaksi, searchPattern),
          ilike(pembiayaanEksternal.kodeTransaksi, searchPattern),
        ),
      )
    }
    const condition = and(...conditions)
    const countQuery = query.search
      ? db.$count(
          db
            .select({ id: angsuranEksternal.id })
            .from(angsuranEksternal)
            .innerJoin(pembiayaanEksternal, eq(pembiayaanEksternal.id, angsuranEksternal.pembiayaanEksternalId))
            .where(condition),
        )
      : db.$count(angsuranEksternal, condition)
    const [total, rows] = await Promise.all([
      countQuery,
      db
        .select({
          id: angsuranEksternal.id,
          pembiayaanEksternalId: angsuranEksternal.pembiayaanEksternalId,
          kodePembiayaan: pembiayaanEksternal.kodeTransaksi,
          kodeTransaksi: angsuranEksternal.kodeTransaksi,
          tanggalTransaksi: angsuranEksternal.tanggalTransaksi,
          jumlahPembayaran: angsuranEksternal.jumlahPembayaran,
          jumlahMargin: angsuranEksternal.jumlahMargin,
          keterangan: angsuranEksternal.keterangan,
          createdBy: angsuranEksternal.createdBy,
          creatorName: creator.name,
          createdAt: angsuranEksternal.createdAt,
        })
        .from(angsuranEksternal)
        .innerJoin(pembiayaanEksternal, eq(pembiayaanEksternal.id, angsuranEksternal.pembiayaanEksternalId))
        .innerJoin(creator, eq(creator.id, angsuranEksternal.createdBy))
        .where(condition)
        .orderBy(desc(angsuranEksternal.tanggalTransaksi), desc(angsuranEksternal.id))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
    ])
    const data: AngsuranEksternalModel.Get['Response'][200]['data'] = rows.map((row) => ({
      ...row,
      jumlahPokok: row.jumlahPembayaran - row.jumlahMargin,
      createdAt: row.createdAt.toISOString(),
    }))
    return { total, data } satisfies AngsuranEksternalModel.Get['Response'][200]
  },

  async createAngsuran(adminId: number, data: AngsuranEksternalModel.Post['Body']) {
    const tanggalTransaksi = getExternalTransactionDate(data.tanggalTransaksi)
    const akunId = AkunId.BANKBSI
    await db.transaction(async (tx) => {
      await assertShuYearOpen(tx, tanggalTransaksi)
      // Lock the contract before checking balances so concurrent payments cannot overpay it.
      const [target] = await tx
        .select()
        .from(pembiayaanEksternal)
        .where(eq(pembiayaanEksternal.id, data.pembiayaanEksternalId))
        .for('update')
      if (!target) {
        throw new PembiayaanEksternalNotFoundError({ id: data.pembiayaanEksternalId })
      }
      if (tanggalTransaksi < target.tanggalPembiayaan) {
        throw new InvalidAngsuranEksternalError('Tanggal pembayaran tidak boleh sebelum tanggal pembiayaan')
      }
      const [totals] = await tx
        .select({
          totalPembayaran: sql<number>`coalesce(sum(${angsuranEksternal.jumlahPembayaran}), 0)`.mapWith(Number),
          totalMargin: sql<number>`coalesce(sum(${angsuranEksternal.jumlahMargin}), 0)`.mapWith(Number),
        })
        .from(angsuranEksternal)
        .where(eq(angsuranEksternal.pembiayaanEksternalId, target.id))
      const totalPembayaran = totals?.totalPembayaran ?? 0
      const totalMargin = totals?.totalMargin ?? 0
      const totalPembiayaan = target.jumlahPokok + target.jumlahMargin
      if (data.jumlahPembayaran > totalPembiayaan - totalPembayaran) {
        throw new AngsuranEksternalExceedsRemainingError()
      }
      // Use cumulative rounding so the final payment settles both principal and margin exactly.
      const jumlahMargin =
        roundProportion(totalPembayaran + data.jumlahPembayaran, target.jumlahMargin, totalPembiayaan) - totalMargin
      await assertExternalAccounts(tx, akunId, jumlahMargin)
      const kodeTransaksi = await allocateTransactionCode(tx, 'angsuranEksternal', tanggalTransaksi)
      const keterangan = data.keterangan?.trim() || null
      await tx.insert(angsuranEksternal).values({
        pembiayaanEksternalId: target.id,
        kodeTransaksi,
        tanggalTransaksi,
        jumlahPembayaran: data.jumlahPembayaran,
        jumlahMargin,
        akunId,
        keterangan,
        createdBy: adminId,
      })
      const details: Array<{ akunId: number; debit: number; kredit: number }> = [
        { akunId: AkunId.HUTANGPEMBIAYAAN, debit: data.jumlahPembayaran, kredit: 0 },
        { akunId, debit: 0, kredit: data.jumlahPembayaran },
      ]
      if (jumlahMargin > 0) {
        details.push(
          { akunId: AkunId.HUTANGMARGINPEMBIAYAAN, debit: 0, kredit: jumlahMargin },
          { akunId: AkunId.BIAYAMARGINPEMBIAYAAN, debit: jumlahMargin, kredit: 0 },
        )
      }
      await recordExternalJournal(tx, adminId, { kodeTransaksi, tanggalTransaksi, keterangan }, details)
    })
  },
}
