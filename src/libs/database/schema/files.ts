import { index, integer, pgEnum, snakeCase, text } from 'drizzle-orm/pg-core'

import { createdUpdated } from './common'

export const fileStatusEnum = pgEnum('file_status', ['pending', 'success', 'pending_delete'])

export const files = snakeCase.table(
  'files',
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    publicId: text().notNull().unique(),
    filename: text().notNull(),
    mimeType: text().notNull(),
    size: integer().notNull(),
    status: fileStatusEnum().notNull().default('pending'),
    ...createdUpdated,
  },
  (table) => [index('files_status_created_at_idx').on(table.status, table.createdAt)],
)
