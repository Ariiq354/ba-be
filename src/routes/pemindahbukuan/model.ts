import type { UnwrapModels } from 'elysia'

import { t } from 'elysia'

import { ErrorSchema, ForbiddenSchema, SuccessSchema, UnauthorizedSchema, ValidationErrorSchema } from '#/libs/errors'
import {
  alasanPenolakanSchema,
  databaseIdSchema,
  deleteBulkSchema,
  idParamsSchema,
  jumlahSahamSchema,
  keteranganSchema,
  paginationSchema,
  positiveHalfSahamSchema,
  positiveIntegerSahamSchema,
  positiveRupiahSchema,
  searchSchema,
} from '#/libs/schema'

const transferProperties = {
  idUserSumber: t.Optional(
    t.With(databaseIdSchema, {
      description:
        'Anggota sumber. Jika tidak dikirim, menggunakan pengguna yang login. Admin atau PJ dapat mengajukan untuk anggota dalam cakupan aksesnya.',
    }),
  ),
  idUserTujuan: databaseIdSchema,
  keterangan: keteranganSchema,
}

const pemindahbukuanResponseSchema = t.Object({
  id: t.Integer(),
  kodeTransaksi: t.String(),
  idUserSumber: t.Integer(),
  idUserTujuan: t.Nullable(t.Integer()),
  nominal: t.Integer(),
  jumlahSaham: jumlahSahamSchema,
  hargaPerSaham: t.Integer(),
  hargaNominalPerSaham: t.Integer(),
  agioSaham: t.Integer(),
  tipePemindahbukuan: t.UnionEnum([
    'saham_ke_saham',
    'tabungan_ke_tabungan',
    'tabungan_ke_saham',
    'pembelian_kembali_saham',
  ]),
  tanggalTransaksi: t.String({ format: 'date' }),
  statusApproved: t.UnionEnum(['pending', 'approved', 'rejected']),
  alasanPenolakan: t.Nullable(t.String()),
  keterangan: t.Nullable(t.String()),
  createdBy: t.Integer(),
  approvedAt: t.Nullable(t.String({ format: 'date-time' })),
  createdAt: t.String({ format: 'date-time' }),
  sourceMemberName: t.String(),
  destinationMemberName: t.Nullable(t.String()),
  sourceAccountName: t.String(),
  destinationAccountName: t.String(),
  creatorName: t.String(),
  approverName: t.Nullable(t.String()),
})

export const Get = {
  Query: t.Object({
    ...paginationSchema.properties,
    ...searchSchema.properties,
    userId: t.Optional(databaseIdSchema),
    status: t.UnionEnum(['all', 'pending', 'approved', 'rejected'], { default: 'all' }),
    tipePemindahbukuan: t.UnionEnum(
      ['all', 'saham_ke_saham', 'tabungan_ke_tabungan', 'tabungan_ke_saham', 'pembelian_kembali_saham'],
      { default: 'all' },
    ),
  }),

  Response: {
    200: t.Object({
      total: t.Integer(),
      data: t.Array(pemindahbukuanResponseSchema),
    }),
    400: ErrorSchema,
    401: UnauthorizedSchema,
    403: ErrorSchema,
    404: ErrorSchema,
    422: ValidationErrorSchema,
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
  Body: t.Union([
    t.Object({
      ...transferProperties,
      tipePemindahbukuan: t.Literal('tabungan_ke_tabungan'),
      nominal: positiveRupiahSchema,
    }),
    t.Object({
      ...transferProperties,
      tipePemindahbukuan: t.Literal('saham_ke_saham'),
      jumlahSaham: positiveIntegerSahamSchema,
    }),
    t.Object({
      ...transferProperties,
      tipePemindahbukuan: t.Literal('tabungan_ke_saham'),
      idUserTujuan: t.With(databaseIdSchema, {
        description: 'Harus sama dengan anggota sumber. Konversi tabungan ke saham hanya untuk anggota yang sama.',
      }),
      jumlahSaham: positiveIntegerSahamSchema,
    }),
    t.Object(
      {
        tipePemindahbukuan: t.Literal('pembelian_kembali_saham'),
        idUserSumber: databaseIdSchema,
        idUserTujuan: t.Optional(t.Null()),
        jumlahSaham: positiveHalfSahamSchema,
        keterangan: transferProperties.keterangan,
      },
      { additionalProperties: false },
    ),
  ]),

  Response: {
    201: SuccessSchema,
    400: ErrorSchema,
    401: UnauthorizedSchema,
    403: ErrorSchema,
    404: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type Post = UnwrapModels<typeof Post>

export const Delete = {
  Body: deleteBulkSchema,
  Response: {
    200: SuccessSchema,
    401: UnauthorizedSchema,
    403: ErrorSchema,
    404: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type Delete = UnwrapModels<typeof Delete>

export const ByIdApprovePatch = {
  Params: idParamsSchema,
  Response: {
    200: SuccessSchema,
    400: ErrorSchema,
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    404: ErrorSchema,
    409: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type ByIdApprovePatch = UnwrapModels<typeof ByIdApprovePatch>

export const ByIdRejectPatch = {
  Params: idParamsSchema,
  Body: t.Object({
    alasanPenolakan: alasanPenolakanSchema,
  }),
  Response: {
    200: SuccessSchema,
    400: ErrorSchema,
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    404: ErrorSchema,
    409: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type ByIdRejectPatch = UnwrapModels<typeof ByIdRejectPatch>
