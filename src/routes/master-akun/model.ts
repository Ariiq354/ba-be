import type { UnwrapModels } from 'elysia'

import { t } from 'elysia'

import { ErrorSchema, ForbiddenSchema, SuccessSchema, UnauthorizedSchema, ValidationErrorSchema } from '#/libs/errors'
import { deleteBulkSchema, idParamsSchema, paginationSchema, searchSchema } from '#/libs/schema'

const kategoriAkunValues = ['aktiva', 'pasiva', 'pendapatan', 'biaya'] as const
const normalBalanceValues = ['debit', 'kredit'] as const
const nonEmptyStringSchema = t.String({ minLength: 1, maxLength: 255, pattern: '\\S' })

export const Get = {
  Query: t.Object({
    ...paginationSchema.properties,
    ...searchSchema.properties,
    kategori: t.UnionEnum(['all', ...kategoriAkunValues], { default: 'all' }),
  }),
  Response: {
    200: t.Object({
      total: t.Integer(),
      data: t.Array(
        t.Object({
          id: t.Integer(),
          kodeAkun: t.String(),
          namaAkun: t.String(),
          kategori: t.UnionEnum(kategoriAkunValues),
          normalBalance: t.UnionEnum(normalBalanceValues),
          isActive: t.Boolean(),
        }),
      ),
    }),
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    422: ValidationErrorSchema,
  },
} as const

export type Get = UnwrapModels<typeof Get>

export const Post = {
  Body: t.Object({
    kodeAkun: nonEmptyStringSchema,
    namaAkun: nonEmptyStringSchema,
    kategori: t.UnionEnum(kategoriAkunValues),
    normalBalance: t.UnionEnum(normalBalanceValues),
    isActive: t.Boolean({ default: true }),
  }),
  Response: {
    201: SuccessSchema,
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    409: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type Post = UnwrapModels<typeof Post>

export const ByIdPatch = {
  Params: idParamsSchema,
  Body: t.Partial(
    t.Object({
      kodeAkun: nonEmptyStringSchema,
      namaAkun: nonEmptyStringSchema,
      kategori: t.UnionEnum(kategoriAkunValues),
      normalBalance: t.UnionEnum(normalBalanceValues),
      isActive: t.Boolean(),
    }),
    { minProperties: 1 },
  ),
  Response: {
    200: SuccessSchema,
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    404: ErrorSchema,
    409: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type ByIdPatch = UnwrapModels<typeof ByIdPatch>

export const Delete = {
  Body: deleteBulkSchema,
  Response: {
    200: SuccessSchema,
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    404: ErrorSchema,
    409: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type Delete = UnwrapModels<typeof Delete>
