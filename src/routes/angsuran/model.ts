import type { UnwrapModels } from 'elysia'

import { t } from 'elysia'

import { ErrorSchema, ForbiddenSchema, SuccessSchema, UnauthorizedSchema, ValidationErrorSchema } from '#/libs/errors'
import {
  alasanPenolakanSchema,
  databaseIdSchema,
  deleteBulkSchema,
  idParamsSchema,
  paginationSchema,
  paymentMethodSchema,
  positiveRupiahSchema,
  searchSchema,
} from '#/libs/schema'

const angsuranResponseSchema = t.Object({
  id: t.Integer(),
  kodePembiayaan: t.String(),
  userId: t.Integer(),
  kodeTransaksi: t.String(),
  tanggalTransaksi: t.String({ format: 'date' }),
  jumlahPembayaran: t.Integer(),
  metodePembayaran: paymentMethodSchema,
  statusApproved: t.UnionEnum(['pending', 'approved', 'rejected']),
  alasanPenolakan: t.Nullable(t.String()),
  keterangan: t.Nullable(t.String()),
  createdBy: t.Integer(),
  approvedAt: t.Nullable(t.String({ format: 'date-time' })),
  createdAt: t.String({ format: 'date-time' }),
  memberName: t.String(),
  creatorName: t.String(),
  approverName: t.Nullable(t.String()),
})

const errorResponses = {
  400: ErrorSchema,
  401: UnauthorizedSchema,
  403: ErrorSchema,
  404: ErrorSchema,
  409: ErrorSchema,
  422: ValidationErrorSchema,
} as const

export const Get = {
  Query: t.Object({
    ...paginationSchema.properties,
    ...searchSchema.properties,
    pembiayaanId: t.Optional(databaseIdSchema),
    userId: t.Optional(databaseIdSchema),
    status: t.UnionEnum(['all', 'pending', 'approved', 'rejected'], { default: 'all' }),
  }),
  Response: {
    200: t.Object({ total: t.Integer(), data: t.Array(angsuranResponseSchema) }),
    ...errorResponses,
  },
} as const

export type Get = UnwrapModels<typeof Get>

export const PendingCountGet = {
  Response: {
    200: t.Object({ total: t.Integer({ minimum: 0 }) }),
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
  },
} as const

export type PendingCountGet = UnwrapModels<typeof PendingCountGet>

export const Post = {
  Body: t.Object({
    pembiayaanId: databaseIdSchema,
    jumlahPembayaran: positiveRupiahSchema,
    metodePembayaran: paymentMethodSchema,
    keterangan: t.Optional(t.String({ maxLength: 1000 })),
  }),
  Response: { 201: SuccessSchema, ...errorResponses },
} as const

export type Post = UnwrapModels<typeof Post>

export const Delete = {
  Body: deleteBulkSchema,
  Response: { 200: SuccessSchema, ...errorResponses },
} as const

export type Delete = UnwrapModels<typeof Delete>

export const ByIdApprovePatch = {
  Params: idParamsSchema,
  Response: { 200: SuccessSchema, ...errorResponses, 403: ForbiddenSchema },
} as const

export type ByIdApprovePatch = UnwrapModels<typeof ByIdApprovePatch>

export const ByIdRejectPatch = {
  Params: idParamsSchema,
  Body: t.Object({ alasanPenolakan: alasanPenolakanSchema }),
  Response: ByIdApprovePatch.Response,
} as const

export type ByIdRejectPatch = UnwrapModels<typeof ByIdRejectPatch>
