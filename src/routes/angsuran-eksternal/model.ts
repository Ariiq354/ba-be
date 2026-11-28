import type { UnwrapModels } from 'elysia'

import { t } from 'elysia'

import { ErrorSchema, ForbiddenSchema, SuccessSchema, UnauthorizedSchema, ValidationErrorSchema } from '#/libs/errors'
import { databaseIdSchema, paginationSchema, positiveRupiahSchema, searchSchema, tanggalIsoSchema } from '#/libs/schema'

const errorResponses = {
  400: ErrorSchema,
  401: UnauthorizedSchema,
  403: ForbiddenSchema,
  404: ErrorSchema,
  409: ErrorSchema,
  422: ValidationErrorSchema,
} as const

export const Get = {
  Query: t.Object({
    ...paginationSchema.properties,
    ...searchSchema.properties,
    pembiayaanEksternalId: t.Optional(databaseIdSchema),
  }),
  Response: {
    200: t.Object({
      total: t.Integer(),
      data: t.Array(
        t.Object({
          id: t.Integer(),
          pembiayaanEksternalId: t.Integer(),
          kodePembiayaan: t.String(),
          kodeTransaksi: t.String(),
          tanggalTransaksi: t.String({ format: 'date' }),
          jumlahPembayaran: t.Integer(),
          jumlahPokok: t.Integer(),
          jumlahMargin: t.Integer(),
          keterangan: t.Nullable(t.String()),
          createdBy: t.Integer(),
          creatorName: t.String(),
          createdAt: t.String({ format: 'date-time' }),
        }),
      ),
    }),
    ...errorResponses,
  },
} as const

export type Get = UnwrapModels<typeof Get>

export const Post = {
  Body: t.Object({
    pembiayaanEksternalId: databaseIdSchema,
    jumlahPembayaran: positiveRupiahSchema,
    tanggalTransaksi: t.Optional(tanggalIsoSchema),
    keterangan: t.Optional(t.String({ maxLength: 1000 })),
  }),
  Response: { 201: SuccessSchema, ...errorResponses },
} as const

export type Post = UnwrapModels<typeof Post>
