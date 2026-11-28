import { sql } from 'drizzle-orm'
import { bigint, boolean, check, index, integer, pgEnum, snakeCase, text, timestamp } from 'drizzle-orm/pg-core'

import { akunKeuangan } from './akun'
import { user } from './auth'
import { createdUpdated } from './common'

export const jaminanEnum = pgEnum('jaminan', ['TIDAK_ADA', 'ADA'])

export const saham = snakeCase.table(
  'saham',
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    hargaNominal: bigint({ mode: 'number' }).notNull(),
    hargaJual: bigint({ mode: 'number' }).notNull(),
    updatedBy: integer()
      .notNull()
      .references(() => user.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('saham_harga_check', sql`${table.hargaNominal} > 0 and ${table.hargaJual} > 0`),
    index('saham_created_at_id_idx').on(table.createdAt, table.id),
    index('saham_updated_by_idx').on(table.updatedBy),
  ],
)

export const margin = snakeCase.table(
  'margin',
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    minNominal: bigint({ mode: 'number' }).notNull(),
    maxNominal: bigint({ mode: 'number' }),
    persenMarginTahun: integer().notNull(),
    jaminan: jaminanEnum().notNull(),
    biayaAkad: bigint({ mode: 'number' }).notNull(),
    ...createdUpdated,
  },
  (table) => [
    check(
      'margin_nominal_check',
      sql`${table.minNominal} >= 0 and (${table.maxNominal} is null or ${table.maxNominal} >= ${table.minNominal})`,
    ),
    check('margin_rate_fee_check', sql`${table.persenMarginTahun} >= 0 and ${table.biayaAkad} >= 0`),
  ],
)

export const templateTransaksi = snakeCase.table(
  'template_transaksi',
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    nama: text().notNull(),
    akunDebitId: integer()
      .notNull()
      .references(() => akunKeuangan.id, { onDelete: 'restrict' }),
    akunKreditId: integer()
      .notNull()
      .references(() => akunKeuangan.id, { onDelete: 'restrict' }),
    isActive: boolean().notNull().default(true),
    ...createdUpdated,
  },
  (table) => [
    check('template_transaksi_distinct_akun_check', sql`${table.akunDebitId} <> ${table.akunKreditId}`),
    index('template_transaksi_akun_debit_id_idx').on(table.akunDebitId),
    index('template_transaksi_akun_kredit_id_idx').on(table.akunKreditId),
  ],
)
