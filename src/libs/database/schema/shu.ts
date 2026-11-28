import { sql } from 'drizzle-orm'
import { bigint, check, index, integer, snakeCase, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'

import { user } from './auth'

export const shu = snakeCase.table(
  'shu',
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    idUser: integer()
      .notNull()
      .references(() => user.id),
    jumlahShuSaham: bigint({ mode: 'number' }).notNull().default(0),
    jumlahShuTabungan: bigint({ mode: 'number' }).notNull().default(0),
    tahun: integer().notNull(),
    dialihkanAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    check('shu_jumlah_check', sql`${table.jumlahShuSaham} >= 0 and ${table.jumlahShuTabungan} >= 0`),
    check('shu_tahun_check', sql`${table.tahun} >= 1 and ${table.tahun} <= 9999`),
    uniqueIndex('shu_user_tahun_idx').on(table.idUser, table.tahun),
    index('shu_tahun_idx').on(table.tahun),
  ],
)
