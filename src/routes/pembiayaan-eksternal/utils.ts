import { eq, getTableColumns, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'

import { db } from '#/libs/database'
import { akunKeuangan } from '#/libs/database/schema/akun'
import { user } from '#/libs/database/schema/auth'
import { angsuranEksternal, pembiayaanEksternal } from '#/libs/database/schema/pembiayaan-eksternal'

const creator = alias(user, 'external_creator')
export const pembayaran = db
  .select({
    pembiayaanId: angsuranEksternal.pembiayaanEksternalId,
    totalPembayaran: sql<number>`sum(${angsuranEksternal.jumlahPembayaran})`.mapWith(Number).as('total_pembayaran'),
    totalMargin: sql<number>`sum(${angsuranEksternal.jumlahMargin})`.mapWith(Number).as('total_margin'),
  })
  .from(angsuranEksternal)
  .groupBy(angsuranEksternal.pembiayaanEksternalId)
  .as('pembayaran_eksternal')

export const sisaPembiayaanExpression = sql`${pembiayaanEksternal.jumlahPokok}::bigint + ${pembiayaanEksternal.jumlahMargin} - coalesce(${pembayaran.totalPembayaran}, 0)`

export function getPembiayaanQuery() {
  return db
    .select({
      ...getTableColumns(pembiayaanEksternal),
      namaAkun: akunKeuangan.namaAkun,
      creatorName: creator.name,
      totalPembayaran: sql<number>`coalesce(${pembayaran.totalPembayaran}, 0)`.mapWith(Number),
      totalMarginDibayar: sql<number>`coalesce(${pembayaran.totalMargin}, 0)`.mapWith(Number),
      tanggalAkhirAngsuran: sql<string>`(${pembiayaanEksternal.tanggalPembiayaan} + make_interval(months => ${pembiayaanEksternal.jangkaWaktuBulan}))::date::text`,
    })
    .from(pembiayaanEksternal)
    .innerJoin(akunKeuangan, eq(akunKeuangan.id, pembiayaanEksternal.akunId))
    .innerJoin(creator, eq(creator.id, pembiayaanEksternal.createdBy))
    .leftJoin(pembayaran, eq(pembayaran.pembiayaanId, pembiayaanEksternal.id))
}

export function serializePembiayaan(row: Awaited<ReturnType<typeof getPembiayaanQuery>>[number]) {
  const { updatedAt: _updatedAt, ...data } = row
  const totalPembiayaan = row.jumlahPokok + row.jumlahMargin
  const sisaPokok = row.jumlahPokok - (row.totalPembayaran - row.totalMarginDibayar)
  const sisaMargin = row.jumlahMargin - row.totalMarginDibayar
  const sisaPembiayaan = sisaPokok + sisaMargin
  return {
    ...data,
    totalPembiayaan,
    sisaPokok,
    sisaMargin,
    sisaPembiayaan,
    statusPelunasan: sisaPembiayaan === 0 ? ('lunas' as const) : ('belum_lunas' as const),
    createdAt: row.createdAt.toISOString(),
  }
}
