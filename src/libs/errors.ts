import { ElysiaError, HTTPError, InternalServerError, t } from 'elysia'

export function logUnhandledError(error: unknown) {
  if (error instanceof HTTPError || (error instanceof ElysiaError && !(error instanceof InternalServerError))) {
    return
  }

  console.error('Unhandled application error:', error)
}

export class ItemNotFoundError extends HTTPError.id('ITEM_NOT_FOUND_ERROR', 404) {
  readonly id: number

  constructor({ id, message = 'Data tidak ditemukan' }: { id: number; message?: string }) {
    super(message)
    this.id = id
  }
}

export class ItemsNotFoundError extends HTTPError.id('ITEM_NOT_FOUND_ERROR', 404) {
  readonly ids: number[]

  constructor({ ids, message = 'Data tidak ditemukan' }: { ids: number[]; message?: string }) {
    super(message)
    this.ids = ids
  }
}

export class PenggunaAccessDeniedError extends HTTPError.id('PENGGUNA_ACCESS_DENIED_ERROR', 403) {
  constructor() {
    super('Tidak memiliki akses ke pengguna tersebut')
  }
}

export class UnauthorizedError extends HTTPError.id('UNAUTHORIZED', 401) {
  constructor() {
    super('Unauthorized')
  }
}

export class ForbiddenError extends HTTPError.id('FORBIDDEN', 403) {
  constructor() {
    super('Forbidden')
  }
}

export class NotMemberError extends HTTPError.id('NOT_MEMBER_ERROR', 400) {
  readonly userId: number

  constructor({ userId }: { userId: number }) {
    super('Pengguna belum terdaftar sebagai anggota')
    this.userId = userId
  }
}

export class InvalidAccountError extends HTTPError.id('INVALID_ACCOUNT_ERROR', 400) {
  readonly akunId: number

  constructor({ akunId, message = 'Akun pembayaran tidak tersedia' }: { akunId: number; message?: string }) {
    super(message)
    this.akunId = akunId
  }
}

export class HargaSahamNotFoundError extends HTTPError.id('HARGA_SAHAM_NOT_FOUND_ERROR', 404) {
  constructor() {
    super('Harga saham belum tersedia')
  }
}

export class InsufficientBalanceError extends HTTPError.id('INSUFFICIENT_BALANCE_ERROR', 400) {
  constructor() {
    super('Saldo efektif tidak mencukupi')
  }
}

export class InvalidRejectionReasonError extends HTTPError.id('INVALID_REJECTION_REASON_ERROR', 400) {
  constructor() {
    super('Alasan penolakan wajib diisi')
  }
}

export class InvalidSahamAmountError extends HTTPError.id('INVALID_SAHAM_AMOUNT_ERROR', 400) {
  constructor() {
    super('Nilai transaksi saham harus berupa rupiah bulat dan tidak melebihi batas nominal transaksi')
  }
}

export class PembiayaanNotFoundError extends HTTPError.id('PEMBIAYAAN_NOT_FOUND_ERROR', 404) {
  readonly id: number

  constructor({ id }: { id: number }) {
    super('Pembiayaan tidak ditemukan')
    this.id = id
  }
}

export class ShuPeriodClosedError extends HTTPError.id('SHU_PERIOD_CLOSED_ERROR', 409) {
  readonly tahun: number

  constructor({ tahun }: { tahun: number }) {
    super(`Periode tahun buku ${tahun} sudah ditutup karena SHU telah dibagikan`)
    this.tahun = tahun
  }
}

export class AmountOverflowError extends HTTPError.id('AMOUNT_OVERFLOW_ERROR', 400) {
  constructor(message = 'Nilai saldo atau nominal melebihi batas maksimum yang didukung') {
    super(message)
  }
}

export const ErrorSchema = t.Object({
  type: t.String(),
  code: t.String(),
  title: t.String(),
  status: t.Integer(),
  detail: t.Optional(t.String()),
  instance: t.Optional(t.String()),
})

export const UnauthorizedSchema = t.Object({
  ...ErrorSchema.properties,
  type: t.Literal('UNAUTHORIZED'),
  code: t.Literal('UNAUTHORIZED'),
  status: t.Literal(401),
})

export const ForbiddenSchema = t.Object({
  ...ErrorSchema.properties,
  type: t.Literal('FORBIDDEN'),
  code: t.Literal('FORBIDDEN'),
  status: t.Literal(403),
})

export const ValidationErrorSchema = t.Object({
  type: t.Literal('validation'),
  code: t.Literal('validation'),
  title: t.String(),
  status: t.Literal(422),
  detail: t.Optional(t.String()),
  on: t.String(),
  property: t.Optional(t.String()),
  expected: t.Optional(t.Unknown()),
  found: t.Optional(t.Unknown()),
  errors: t.Optional(t.Array(t.Unknown())),
})

export const SuccessSchema = t.Object({
  message: t.String(),
})
