import { t } from 'elysia'

import { PAYMENT_METHODS } from './akun'

export const PG_INT4_MAX = 2_147_483_647
export const MAX_JUMLAH_SAHAM = 9_999_999_999.5
export const MAX_INTEGER_SAHAM = 9_999_999_999
export const MAX_TENOR_BULAN = 1200
export const MAX_PERSEN_MARGIN = 1000

export const databaseIdSchema = t.Integer({
  minimum: 1,
  maximum: PG_INT4_MAX,
})

export const rupiahSchema = t.Integer({
  minimum: 0,
  maximum: Number.MAX_SAFE_INTEGER,
})

export const positiveRupiahSchema = t.Integer({
  minimum: 1,
  maximum: Number.MAX_SAFE_INTEGER,
})

export const jumlahSahamSchema = t.Number({
  minimum: 0,
  maximum: MAX_JUMLAH_SAHAM,
  multipleOf: 0.5,
  description: 'Jumlah saham dalam lembar. Pecahan 0,5 hanya untuk kepemilikan lama.',
})

export const positiveIntegerSahamSchema = t.Integer({
  minimum: 1,
  maximum: MAX_INTEGER_SAHAM,
})

export const positiveHalfSahamSchema = t.Number({
  minimum: 0.5,
  maximum: MAX_JUMLAH_SAHAM,
  multipleOf: 0.5,
})

export const paymentMethodSchema = t.UnionEnum(PAYMENT_METHODS)

export const tanggalIsoSchema = t.String({
  format: 'date',
  pattern: '^(?!0000)\\d{4}-\\d{2}-\\d{2}$',
})

export const alasanPenolakanSchema = t.String({
  minLength: 1,
  maxLength: 1000,
  pattern: '\\S',
})

export const keteranganSchema = t.Optional(t.Nullable(t.String({ maxLength: 1000 })))

export const paginationSchema = t.Object({
  page: t.Integer({ default: 1, minimum: 1, maximum: 1_000_000 }),
  limit: t.Integer({ default: 10, minimum: 1, maximum: 100 }),
})

export const searchSchema = t.Object({
  search: t.String({ default: '', maxLength: 100 }),
})

export const idParamsSchema = t.Object({
  id: databaseIdSchema,
})

export const deleteBulkSchema = t.Object({
  ids: t.Array(databaseIdSchema, { minItems: 1, maxItems: 500, uniqueItems: true }),
})
