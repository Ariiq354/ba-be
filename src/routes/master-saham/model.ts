import type { UnwrapModels } from 'elysia'

import { t } from 'elysia'

import { ErrorSchema, ForbiddenSchema, SuccessSchema, UnauthorizedSchema, ValidationErrorSchema } from '#/libs/errors'
import { paginationSchema, positiveRupiahSchema } from '#/libs/schema'

const hargaSahamResponseSchema = t.Object({
  hargaNominal: t.Integer(),
  hargaJual: t.Integer(),
  updatedByName: t.String(),
  createdAt: t.String({ format: 'date-time' }),
})

export const Get = {
  Query: t.Object({
    ...paginationSchema.properties,
  }),
  Response: {
    200: t.Object({
      total: t.Integer(),
      data: t.Array(hargaSahamResponseSchema),
    }),
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    422: ValidationErrorSchema,
  },
} as const

export type Get = UnwrapModels<typeof Get>

export const LatestGet = {
  Response: {
    200: t.Object({
      hargaNominal: t.Integer(),
      hargaJual: t.Integer(),
    }),
    401: UnauthorizedSchema,
    404: ErrorSchema,
  },
} as const

export type LatestGet = UnwrapModels<typeof LatestGet>

export const RealtimeGet = {
  Response: {
    200: t.Object({
      hargaRealtime: t.Nullable(t.Number()),
    }),
    401: UnauthorizedSchema,
  },
} as const

export type RealtimeGet = UnwrapModels<typeof RealtimeGet>

export const Post = {
  Body: t.Object({
    hargaJual: positiveRupiahSchema,
  }),
  Response: {
    201: SuccessSchema,
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    422: ValidationErrorSchema,
  },
} as const

export type Post = UnwrapModels<typeof Post>
