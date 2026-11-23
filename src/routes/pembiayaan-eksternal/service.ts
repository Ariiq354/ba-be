import { and, desc, eq, gt, ilike, or, sql } from 'drizzle-orm'

import { AkunId } from '#/libs/config'
import { db } from '#/libs/database'
import { pembiayaanEksternal } from '#/libs/database/schema/pembiayaan-eksternal'
import {
  assertExternalAccounts,
  getExternalTransactionDate,
  InvalidPembiayaanEksternalError,
  recordExternalJournal,
} from '#/libs/pembiayaanEksternal'
import { allocateTransactionCode } from '#/libs/transaction'

import type * as PembiayaanEksternalModel from './model'

import { getPembiayaanQuery, serializePembiayaan, sisaPembiayaanExpression } from './utils'

export const PembiayaanEksternalService = {
  async getPembiayaan(query: PembiayaanEksternalModel.Get['Query']) {
    const conditions = []
    if (query.search) {
      conditions.push(
        or(
          ilike(pembiayaanEksternal.kodeTransaksi, `%${query.search}%`),
          ilike(pembiayaanEksternal.tujuan, `%${query.search}%`),
        ),
      )
    }
    if (query.statusPelunasan !== 'all') {
      conditions.push(
        query.statusPelunasan === 'lunas' ? eq(sisaPembiayaanExpression, 0) : gt(sisaPembiayaanExpression, 0),
      )
    }
    const condition = and(...conditions)
    const [[count], rows] = await Promise.all([
      db
        .select({ total: sql<number>`count(*)`.mapWith(Number) })
        .from(getPembiayaanQuery().where(condition).as('filtered_pembiayaan_eksternal')),
      getPembiayaanQuery()
        .where(condition)
        .orderBy(desc(pembiayaanEksternal.tanggalPembiayaan), desc(pembiayaanEksternal.id))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
    ])
    return {
      total: count?.total ?? 0,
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
