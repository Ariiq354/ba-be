import type { UnwrapModels } from 'elysia'

import { t } from 'elysia'

import { PAYMENT_METHODS } from '#/libs/akun'
import { ErrorSchema, ForbiddenSchema, SuccessSchema, UnauthorizedSchema, ValidationErrorSchema } from '#/libs/errors'
import {
  alasanPenolakanSchema,
  databaseIdSchema,
  deleteBulkSchema,
  idParamsSchema,
  jumlahSahamSchema,
  keteranganSchema,
  paginationSchema,
  paymentMethodSchema,
  positiveIntegerSahamSchema,
  positiveRupiahSchema,
  searchSchema,
} from '#/libs/schema'

import { SHARE_PAYMENT_METHODS } from './constants'

const mutasiPaymentMethodSchema = t.UnionEnum([...PAYMENT_METHODS, 'SHU'])
const targetUserSchema = t.Optional(
  t.With(databaseIdSchema, {
    description:
      'Pemilik simpanan. Jika tidak dikirim, menggunakan pengguna yang login. Hanya admin atau PJ kelompok tujuan yang dapat mengajukan untuk pengguna lain.',
  }),
)

const mutasiResponseSchema = t.Object({
  id: t.Integer(),
  kodeTransaksi: t.String(),
  userId: t.Integer(),
  metodePembayaran: mutasiPaymentMethodSchema,
  jenisSimpanan: t.UnionEnum(['tabungan', 'saham']),
  jenisTransaksi: t.UnionEnum(['setoran', 'penarikan']),
  nilaiTransaksi: t.Integer(),
  jumlahSaham: jumlahSahamSchema,
  hargaPerSaham: t.Integer(),
  hargaNominalPerSaham: t.Integer(),
  agioSaham: t.Integer(),
  saldoSetelahTransaksi: t.Nullable(t.Integer()),
  jumlahSahamSetelahTransaksi: t.Nullable(jumlahSahamSchema),
  tanggalTransaksi: t.String({ format: 'date' }),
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

export const SaldoGet = {
  Query: t.Object({
    userId: t.Optional(
      t.With(databaseIdSchema, {
        description:
          'Anggota pemilik saldo. Jika tidak dikirim, menggunakan pengguna yang login. Akses anggota lain dibatasi berdasarkan peran dan kelompok PJ.',
      }),
    ),
  }),

  Response: {
    200: t.Object({
      saldoTabungan: t.Integer(),
      jumlahSaham: jumlahSahamSchema,
      saldoEfektif: t.Integer(),
      jumlahSahamEfektif: jumlahSahamSchema,
    }),
    400: ErrorSchema,
    401: UnauthorizedSchema,
    403: ErrorSchema,
    404: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type SaldoGet = UnwrapModels<typeof SaldoGet>

export const MonitoringGet = {
  Query: t.Object({ idKelompok: t.Optional(databaseIdSchema) }),
  Response: {
    200: t.Object({
      data: t.Array(
        t.Object({
          nama: t.String(),
          noAnggota: t.Nullable(t.String()),
          namaKelompok: t.String(),
          saldoTabungan: t.Integer(),
          jumlahSaham: jumlahSahamSchema,
          persentaseKepemilikanSaham: t.Number(),
        }),
      ),
    }),
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    422: ValidationErrorSchema,
  },
} as const

export type MonitoringGet = UnwrapModels<typeof MonitoringGet>

export const MutasiGet = {
  Query: t.Object({
    ...paginationSchema.properties,
    ...searchSchema.properties,
    userId: t.Optional(databaseIdSchema),
    status: t.UnionEnum(['all', 'pending', 'approved', 'rejected'], { default: 'all' }),
    jenisTransaksi: t.UnionEnum(['all', 'setoran', 'penarikan'], { default: 'all' }),
    jenisSimpanan: t.UnionEnum(['all', 'tabungan', 'saham'], { default: 'all' }),
  }),

  Response: {
    200: t.Object({
      total: t.Integer(),
      data: t.Array(mutasiResponseSchema),
    }),
    400: ErrorSchema,
    401: UnauthorizedSchema,
    403: ErrorSchema,
    404: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type MutasiGet = UnwrapModels<typeof MutasiGet>

export const PendingCountGet = {
  Response: {
    200: t.Object({ total: t.Integer({ minimum: 0 }) }),
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
  },
} as const

export type PendingCountGet = UnwrapModels<typeof PendingCountGet>

export const MutasiSetoranTabunganPost = {
  Body: t.Object({
    userId: targetUserSchema,
    metodePembayaran: paymentMethodSchema,
    nilaiTransaksi: positiveRupiahSchema,
    keterangan: keteranganSchema,
  }),

  Response: {
    201: SuccessSchema,
    400: ErrorSchema,
    401: UnauthorizedSchema,
    403: ErrorSchema,
    404: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type MutasiSetoranTabunganPost = UnwrapModels<typeof MutasiSetoranTabunganPost>

export const MutasiSetoranSahamPost = {
  Body: t.Object({
    userId: targetUserSchema,
    metodePembayaran: t.UnionEnum(SHARE_PAYMENT_METHODS),
    jumlahSaham: positiveIntegerSahamSchema,
    keterangan: keteranganSchema,
  }),
  Response: MutasiSetoranTabunganPost.Response,
} as const

export type MutasiSetoranSahamPost = UnwrapModels<typeof MutasiSetoranSahamPost>

export const MutasiPenarikanPost = {
  Body: t.Object({
    userId: targetUserSchema,
    metodePembayaran: paymentMethodSchema,
    nilaiTransaksi: positiveRupiahSchema,
    keterangan: keteranganSchema,
  }),

  Response: {
    201: SuccessSchema,
    400: ErrorSchema,
    401: UnauthorizedSchema,
    403: ErrorSchema,
    404: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type MutasiPenarikanPost = UnwrapModels<typeof MutasiPenarikanPost>

export const MutasiDelete = {
  Body: deleteBulkSchema,
  Response: {
    200: SuccessSchema,
    400: ErrorSchema,
    401: UnauthorizedSchema,
    403: ErrorSchema,
    404: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type MutasiDelete = UnwrapModels<typeof MutasiDelete>

export const MutasiByIdApprovePatch = {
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

export type MutasiByIdApprovePatch = UnwrapModels<typeof MutasiByIdApprovePatch>

export const MutasiByIdRejectPatch = {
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

export type MutasiByIdRejectPatch = UnwrapModels<typeof MutasiByIdRejectPatch>
