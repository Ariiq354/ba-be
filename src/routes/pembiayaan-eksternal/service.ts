import { and, desc, eq, gt, ilike, or, sql } from 'drizzle-orm'

import { AkunId } from '#/libs/config'
import { db, escapeLikePattern } from '#/libs/database'
import { pembiayaanEksternal } from '#/libs/database/schema/pembiayaan-eksternal'
import { assertShuYearOpen } from '#/libs/laporanKeuangan'
import {
  assertExternalAccounts,
  getExternalTransactionDate,
  InvalidPembiayaanEksternalError,
  recordExternalJournal,
} from '#/libs/pembiayaanEksternal'
import { allocateTransactionCode } from '#/libs/transaction'

import type * as PembiayaanEksternalModel from './model'

import { getPembiayaanQuery, pembayaran, serializePembiayaan, sisaPembiayaanExpression } from './utils'

export const PembiayaanEksternalService = {
  async getPembiayaan(query: PembiayaanEksternalModel.Get['Query']) {
    const conditions = []
    if (query.search) {
      const searchPattern = escapeLikePattern(query.search)
      conditions.push(
        or(ilike(pembiayaanEksternal.kodeTransaksi, searchPattern), ilike(pembiayaanEksternal.tujuan, searchPattern)),
      )
    }
    if (query.statusPelunasan !== 'all') {
      conditions.push(
        query.statusPelunasan === 'lunas' ? eq(sisaPembiayaanExpression, 0) : gt(sisaPembiayaanExpression, 0),
      )
    }
    const condition = and(...conditions)
    const countQuery =
      query.statusPelunasan === 'all'
        ? db.$count(pembiayaanEksternal, condition)
        : db
            .select({ total: sql<number>`count(*)`.mapWith(Number) })
            .from(pembiayaanEksternal)
            .leftJoin(pembayaran, eq(pembayaran.pembiayaanId, pembiayaanEksternal.id))
            .where(condition)
            .then(([row]) => row?.total ?? 0)
    const [total, rows] = await Promise.all([
      countQuery,
      getPembiayaanQuery()
        .where(condition)
        .orderBy(desc(pembiayaanEksternal.tanggalPembiayaan), desc(pembiayaanEksternal.id))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
    ])
    return {
      total,
      data: rows.map(serializePembiayaan),
    } satisfies PembiayaanEksternalModel.Get['Response'][200]
  },

  async getOptions() {
    const rows = await getPembiayaanQuery()
      .where(gt(sisaPembiayaanExpression, 0))
      .orderBy(desc(pembiayaanEksternal.tanggalPembiayaan), desc(pembiayaanEksternal.id))
    return {
      data: rows.map((row) => {
        const { id, kodeTransaksi, tujuan, sisaPokok, sisaMargin, sisaPembiayaan } = serializePembiayaan(row)
        return { id, kodeTransaksi, tujuan, sisaPokok, sisaMargin, sisaPembiayaan }
      }),
    } satisfies PembiayaanEksternalModel.OptionsGet['Response'][200]
  },

  async createPembiayaan(adminId: number, data: PembiayaanEksternalModel.Post['Body']) {
    const tujuan = data.tujuan.trim()
    if (!tujuan) {
      throw new InvalidPembiayaanEksternalError('Tujuan pembiayaan wajib diisi')
    }
    if (!Number.isSafeInteger(data.jumlahPokok + data.jumlahMargin)) {
      throw new InvalidPembiayaanEksternalError('Total pembiayaan melebihi batas aman')
    }
    const tanggalPembiayaan = getExternalTransactionDate(data.tanggalPembiayaan)
    const akunId = AkunId.BANKBSI
    await db.transaction(async (tx) => {
      await assertShuYearOpen(tx, tanggalPembiayaan)
      await assertExternalAccounts(tx, akunId, data.jumlahMargin)
      const kodeTransaksi = await allocateTransactionCode(tx, 'pembiayaanEksternal', tanggalPembiayaan)
      await tx.insert(pembiayaanEksternal).values({
        kodeTransaksi,
        jumlahPokok: data.jumlahPokok,
        jumlahMargin: data.jumlahMargin,
        akunId,
        tanggalPembiayaan,
        jangkaWaktuBulan: data.jangkaWaktuBulan,
        tujuan,
        createdBy: adminId,
      })
      await recordExternalJournal(
        tx,
        adminId,
        { kodeTransaksi, tanggalTransaksi: tanggalPembiayaan, keterangan: tujuan },
        [
          { akunId, debit: data.jumlahPokok, kredit: 0 },
          { akunId: AkunId.HUTANGPEMBIAYAAN, debit: 0, kredit: data.jumlahPokok },
        ],
      )
      if (data.jumlahMargin > 0) {
        await recordExternalJournal(
          tx,
          adminId,
          {
            kodeTransaksi,
            tanggalTransaksi: tanggalPembiayaan,
            keterangan: 'Akad pembiayaan eksternal',
          },
          [
            { akunId: AkunId.HUTANGMARGINPEMBIAYAAN, debit: data.jumlahMargin, kredit: 0 },
            { akunId: AkunId.HUTANGPEMBIAYAAN, debit: 0, kredit: data.jumlahMargin },
          ],
        )
      }
    })
  },
}
