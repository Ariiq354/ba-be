import { sql } from 'drizzle-orm'
import { bigint, check, date, index, integer, snakeCase, text, timestamp } from 'drizzle-orm/pg-core'

import { akunKeuangan } from './akun'
import { user } from './auth'
import { createdUpdated } from './common'
import { approvedStatusEnum } from './simpanan'

export const pembiayaan = snakeCase.table(
  'pembiayaan',
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    kodeTransaksi: text().notNull().unique(),
    userId: integer()
      .notNull()
      .references(() => user.id),
    jumlahPokok: bigint({ mode: 'number' }).notNull(),
    persenMarginTahun: integer().notNull(),
    jumlahMargin: bigint({ mode: 'number' }).notNull().default(0),
    biayaAkad: bigint({ mode: 'number' }).notNull(),
    akunId: integer()
      .notNull()
      .references(() => akunKeuangan.id),
    tanggalPengajuan: date().notNull(),
    tanggalTransfer: date(),
    transferredBy: integer().references(() => user.id),
    transferredAt: timestamp({ withTimezone: true }),
    jangkaWaktuBulan: integer().notNull(),
    tujuan: text().notNull(),
    tanggalPembiayaan: date(),
    statusApproved: approvedStatusEnum().notNull().default('pending'),
    alasanPenolakan: text(),
    createdBy: integer()
      .notNull()
      .references(() => user.id),
    approvedBy: integer().references(() => user.id),
    approvedAt: timestamp({ withTimezone: true }),
    ...createdUpdated,
  },
  (table) => [
    check('pembiayaan_pokok_check', sql`${table.jumlahPokok} > 0`),
    check('pembiayaan_margin_check', sql`${table.jumlahMargin} >= 0`),
    check('pembiayaan_persen_margin_check', sql`${table.persenMarginTahun} >= 0`),
    check('pembiayaan_biaya_akad_check', sql`${table.biayaAkad} >= 0`),
    check('pembiayaan_tenor_check', sql`${table.jangkaWaktuBulan} > 0`),
    index('pembiayaan_user_id_idx').on(table.userId),
    index('pembiayaan_akun_id_idx').on(table.akunId),
    index('pembiayaan_tanggal_pembiayaan_idx').on(table.tanggalPembiayaan),
    index('pembiayaan_status_approved_idx').on(table.statusApproved),
    index('pembiayaan_status_tanggal_idx').on(table.statusApproved, table.tanggalPembiayaan),
    index('pembiayaan_user_status_idx').on(table.userId, table.statusApproved),
  ],
)

export const angsuran = snakeCase.table(
  'angsuran',
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    pembiayaanId: integer()
      .notNull()
      .references(() => pembiayaan.id),
    kodeTransaksi: text().notNull().unique(),
    tanggalTransaksi: date().notNull(),
    jumlahPembayaran: bigint({ mode: 'number' }).notNull(),
    jumlahMargin: bigint({ mode: 'number' }).notNull().default(0),
    akunId: integer()
      .notNull()
      .references(() => akunKeuangan.id),
    statusApproved: approvedStatusEnum().notNull().default('pending'),
    alasanPenolakan: text(),
    keterangan: text(),
    createdBy: integer()
      .notNull()
      .references(() => user.id),
    approvedBy: integer().references(() => user.id),
    approvedAt: timestamp({ withTimezone: true }),
    ...createdUpdated,
  },
  (table) => [
    check('angsuran_pembayaran_check', sql`${table.jumlahPembayaran} > 0`),
    check(
      'angsuran_margin_check',
      sql`${table.jumlahMargin} >= 0 and ${table.jumlahMargin} <= ${table.jumlahPembayaran}`,
    ),
    index('angsuran_pembiayaan_id_idx').on(table.pembiayaanId),
    index('angsuran_pembiayaan_status_idx').on(table.pembiayaanId, table.statusApproved),
    index('angsuran_akun_id_idx').on(table.akunId),
    index('angsuran_tanggal_transaksi_idx').on(table.tanggalTransaksi),
    index('angsuran_status_approved_idx').on(table.statusApproved),
  ],
)
