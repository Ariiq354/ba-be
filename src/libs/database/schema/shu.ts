import { bigint, index, integer, snakeCase, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'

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
  (table) => [uniqueIndex('shu_user_tahun_idx').on(table.idUser, table.tahun), index('shu_tahun_idx').on(table.tahun)],
)
