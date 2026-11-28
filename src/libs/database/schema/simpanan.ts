import { sql } from 'drizzle-orm'
import { bigint, check, date, index, integer, numeric, pgEnum, snakeCase, text, timestamp } from 'drizzle-orm/pg-core'

import { akunKeuangan } from './akun'
import { user } from './auth'
import { createdUpdated } from './common'

export const jenisTransaksiEnum = pgEnum('jenis_transaksi', ['setoran', 'penarikan'])
export const approvedStatusEnum = pgEnum('approved_status', ['pending', 'approved', 'rejected'])
export const jenisPemindahbukuanEnum = pgEnum('jenis_pemindahbukuan', [
  'saham_ke_saham',
  'tabungan_ke_tabungan',
  'tabungan_ke_saham',
  'pembelian_kembali_saham',
])
export const jenisSimpananEnum = pgEnum('jenis_simpanan', ['tabungan', 'saham'])

export const simpananSaldo = snakeCase.table(
  'simpanan_saldo',
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    userId: integer()
      .notNull()
      .references(() => user.id)
      .unique(),
    saldoTabungan: bigint({ mode: 'number' }).notNull().default(0),
    jumlahSaham: numeric({ precision: 11, scale: 1, mode: 'number' }).notNull().default(0),
    ...createdUpdated,
  },
  (table) => [
    check('simpanan_saldo_tabungan_check', sql`${table.saldoTabungan} >= 0`),
    check('simpanan_saldo_saham_check', sql`${table.jumlahSaham} >= 0 and mod(${table.jumlahSaham} * 2, 1) = 0`),
  ],
)

export const simpananRiwayat = snakeCase.table(
  'simpanan_riwayat',
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    kodeTransaksi: text().notNull().unique(),
    userId: integer()
      .notNull()
      .references(() => user.id),
    akunId: integer()
      .notNull()
      .references(() => akunKeuangan.id),
    jenisTransaksi: jenisTransaksiEnum().notNull(),
    jenisSimpanan: jenisSimpananEnum().notNull(),
    nilaiTransaksi: bigint({ mode: 'number' }).notNull(),
    jumlahSaham: numeric({ precision: 11, scale: 1, mode: 'number' }).notNull().default(0),
    hargaPerSaham: bigint({ mode: 'number' }).notNull().default(0),
    hargaNominalPerSaham: bigint({ mode: 'number' }).notNull().default(0),
    agioSaham: bigint({ mode: 'number' }).notNull().default(0),
    saldoSetelahTransaksi: bigint({ mode: 'number' }),
    jumlahSahamSetelahTransaksi: numeric({ precision: 11, scale: 1, mode: 'number' }),
    tanggalTransaksi: date().notNull(),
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
    check('simpanan_riwayat_nilai_check', sql`${table.nilaiTransaksi} > 0`),
    check('simpanan_riwayat_saham_check', sql`${table.jumlahSaham} >= 0 and mod(${table.jumlahSaham} * 2, 1) = 0`),
    check(
      'simpanan_riwayat_harga_check',
      sql`${table.hargaPerSaham} >= 0 and ${table.hargaNominalPerSaham} >= 0 and ${table.agioSaham} >= 0`,
    ),
    check(
      'simpanan_riwayat_saldo_setelah_check',
      sql`${table.saldoSetelahTransaksi} is null or ${table.saldoSetelahTransaksi} >= 0`,
    ),
    check(
      'simpanan_riwayat_saham_setelah_check',
      sql`${table.jumlahSahamSetelahTransaksi} is null or (${table.jumlahSahamSetelahTransaksi} >= 0 and mod(${table.jumlahSahamSetelahTransaksi} * 2, 1) = 0)`,
    ),
    check(
      'simpanan_riwayat_saham_penarikan_check',
      sql`not (${table.jenisSimpanan} = 'saham' and ${table.jenisTransaksi} = 'penarikan')`,
    ),
    index('simpanan_riwayat_user_id_idx').on(table.userId),
    index('simpanan_riwayat_akun_id_idx').on(table.akunId),
    index('simpanan_riwayat_tanggal_transaksi_idx').on(table.tanggalTransaksi),
    index('simpanan_riwayat_status_approved_idx').on(table.statusApproved),
    index('simpanan_riwayat_status_approved_at_idx').on(table.statusApproved, table.approvedAt),
    index('simpanan_riwayat_user_status_idx').on(table.userId, table.statusApproved),
  ],
)

export const pemindahbukuan = snakeCase.table(
  'pemindahbukuan',
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    kodeTransaksi: text().notNull().unique(),
    idUserSumber: integer()
      .notNull()
      .references(() => user.id),
    akunIdSumber: integer()
      .notNull()
      .references(() => akunKeuangan.id),
    idUserTujuan: integer().references(() => user.id),
    akunIdTujuan: integer()
      .notNull()
      .references(() => akunKeuangan.id),
    nominal: bigint({ mode: 'number' }).notNull(),
    jumlahSaham: numeric({ precision: 11, scale: 1, mode: 'number' }).notNull().default(0),
    hargaPerSaham: bigint({ mode: 'number' }).notNull().default(0),
    hargaNominalPerSaham: bigint({ mode: 'number' }).notNull().default(0),
    agioSaham: bigint({ mode: 'number' }).notNull().default(0),
    tipePemindahbukuan: jenisPemindahbukuanEnum().notNull(),
    tanggalTransaksi: date().notNull(),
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
    check('pemindahbukuan_nominal_check', sql`${table.nominal} > 0`),
    check('pemindahbukuan_saham_check', sql`${table.jumlahSaham} >= 0 and mod(${table.jumlahSaham} * 2, 1) = 0`),
    check(
      'pemindahbukuan_harga_check',
      sql`${table.hargaPerSaham} >= 0 and ${table.hargaNominalPerSaham} >= 0 and ${table.agioSaham} >= 0`,
    ),
    check(
      'pemindahbukuan_tujuan_check',
      sql`(${table.tipePemindahbukuan} = 'pembelian_kembali_saham' and ${table.idUserTujuan} is null) or (${table.tipePemindahbukuan} = 'tabungan_ke_saham' and ${table.idUserSumber} = ${table.idUserTujuan}) or (${table.tipePemindahbukuan} in ('tabungan_ke_tabungan', 'saham_ke_saham') and ${table.idUserTujuan} is not null and ${table.idUserSumber} <> ${table.idUserTujuan})`,
    ),
    index('pemindahbukuan_user_sumber_idx').on(table.idUserSumber),
    index('pemindahbukuan_user_tujuan_idx').on(table.idUserTujuan),
    index('pemindahbukuan_akun_sumber_idx').on(table.akunIdSumber),
    index('pemindahbukuan_akun_tujuan_idx').on(table.akunIdTujuan),
    index('pemindahbukuan_tanggal_transaksi_idx').on(table.tanggalTransaksi),
    index('pemindahbukuan_status_approved_idx').on(table.statusApproved),
    index('pemindahbukuan_status_approved_at_idx').on(table.statusApproved, table.approvedAt),
    index('pemindahbukuan_user_sumber_status_idx').on(table.idUserSumber, table.statusApproved),
  ],
)
