import type { UnwrapModels } from 'elysia'

import { t } from 'elysia'

import { ErrorSchema, ForbiddenSchema, SuccessSchema, UnauthorizedSchema, ValidationErrorSchema } from '#/libs/errors'
import { idParamsSchema, paginationSchema, searchSchema } from '#/libs/schema'

export const OptionsGet = {
  Query: t.Object({
    all: t.Boolean({
      default: false,
      description:
        'Jika true, menampilkan semua pengguna untuk pilihan tujuan pemindahbukuan tanpa batasan cakupan akses.',
    }),
  }),

  Response: {
    200: t.Object({
      data: t.Array(
        t.Object({
          id: t.Integer(),
          name: t.String(),
          noAnggota: t.Nullable(t.String()),
          namaKelompok: t.String(),
        }),
      ),
    }),

    401: UnauthorizedSchema,
    404: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type OptionsGet = UnwrapModels<typeof OptionsGet>

export const ProfileGet = {
  Response: {
    200: t.Object({
      name: t.String(),
      image: t.String(),
      noHp: t.String(),
      nik: t.Nullable(t.String()),
      namaBank: t.Nullable(t.String()),
      noRekening: t.Nullable(t.String()),
      pemilikRekening: t.Nullable(t.String()),
      jalan: t.Nullable(t.String()),
      idProvinsi: t.Nullable(t.String()),
      idKabupatenKota: t.Nullable(t.String()),
      idKecamatan: t.Nullable(t.String()),
      idDesaKelurahan: t.Nullable(t.String()),
    }),

    401: UnauthorizedSchema,
    404: ErrorSchema,
  },
} as const

export type ProfileGet = UnwrapModels<typeof ProfileGet>

export const ProfilePatch = {
  Body: t.Object({
    name: t.Optional(t.String({ minLength: 1, maxLength: 255, pattern: '\\S' })),
    imageAction: t.Optional(t.UnionEnum(['keep', 'update'])),
    image: t.Optional(t.String({ minLength: 1, maxLength: 255 })),
    noHp: t.String({ minLength: 1, maxLength: 32, pattern: '\\S' }),
    nik: t.Optional(t.String({ minLength: 1, maxLength: 32, pattern: '\\S' })),
    namaBank: t.Optional(t.String({ minLength: 1, maxLength: 100, pattern: '\\S' })),
    noRekening: t.Optional(t.String({ minLength: 1, maxLength: 64, pattern: '\\S' })),
    pemilikRekening: t.Optional(t.String({ minLength: 1, maxLength: 255, pattern: '\\S' })),
    jalan: t.Optional(t.String({ minLength: 1, maxLength: 500, pattern: '\\S' })),
    idProvinsi: t.Optional(
      t.String({
        minLength: 1,
        maxLength: 32,
        pattern: '\\S',
        description: 'Jika berubah, kabupaten/kota, kecamatan, dan desa/kelurahan yang tidak dikirim akan dikosongkan.',
      }),
    ),
    idKabupatenKota: t.Optional(
      t.String({
        minLength: 1,
        maxLength: 32,
        pattern: '\\S',
        description: 'Jika berubah, kecamatan dan desa/kelurahan yang tidak dikirim akan dikosongkan.',
      }),
    ),
    idKecamatan: t.Optional(
      t.String({
        minLength: 1,
        maxLength: 32,
        pattern: '\\S',
        description: 'Jika berubah, desa/kelurahan yang tidak dikirim akan dikosongkan.',
      }),
    ),
    idDesaKelurahan: t.Optional(t.String({ minLength: 1, maxLength: 32, pattern: '\\S' })),
  }),

  Response: {
    200: SuccessSchema,
    400: ErrorSchema,
    401: UnauthorizedSchema,
    404: ErrorSchema,
    409: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type ProfilePatch = UnwrapModels<typeof ProfilePatch>

export const Get = {
  Query: t.Object({
    ...paginationSchema.properties,
    ...searchSchema.properties,
    status: t.UnionEnum(['all', 'pending', 'verified'], { default: 'all' }),
  }),

  Response: {
    200: t.Object({
      total: t.Integer(),
      data: t.Array(
        t.Object({
          id: t.Integer(),
          name: t.String(),
          image: t.String(),
          username: t.Nullable(t.String()),
          noHp: t.String(),
          role: t.Nullable(t.String()),
          banned: t.Nullable(t.Boolean()),
          banReason: t.Nullable(t.String()),
          namaKelompok: t.String(),
          kodeKelompok: t.String(),
          noAnggota: t.Nullable(t.String()),
          createdAt: t.Date(),
        }),
      ),
    }),
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    422: ValidationErrorSchema,
  },
} as const

export type Get = UnwrapModels<typeof Get>

export const ByIdVerifikasiPatch = {
  Params: idParamsSchema,
  Response: {
    200: t.Object({
      noAnggota: t.String(),
    }),
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    404: ErrorSchema,
    409: ErrorSchema,
    422: ValidationErrorSchema,
  },
} as const

export type ByIdVerifikasiPatch = UnwrapModels<typeof ByIdVerifikasiPatch>
