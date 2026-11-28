import { HTTPError } from 'elysia'

export class DuplicateKodeAkunError extends HTTPError.id('DUPLICATE_KODE_AKUN_ERROR', 409) {
  readonly kodeAkun: string

  constructor({ kodeAkun }: { kodeAkun: string }) {
    super(`Kode akun '${kodeAkun}' sudah digunakan`)
    this.kodeAkun = kodeAkun
  }
}

export class AkunUsedByTemplateError extends HTTPError.id('ACCOUNT_USED_BY_TEMPLATE_ERROR', 409) {
  readonly ids: number[]

  constructor({ ids, message }: { ids: number[]; message?: string }) {
    super(message ?? `Akun dengan ID '${ids.join(', ')}' masih digunakan oleh template transaksi`)
    this.ids = ids
  }
}

export class SystemAkunProtectedError extends HTTPError.id('SYSTEM_ACCOUNT_PROTECTED_ERROR', 409) {
  readonly ids: number[]

  constructor({ ids, message }: { ids: number[]; message?: string }) {
    super(message ?? `Akun sistem dengan ID '${ids.join(', ')}' tidak dapat dihapus`)
    this.ids = ids
  }
}

export class AkunInUseError extends HTTPError.id('ACCOUNT_IN_USE_ERROR', 409) {
  readonly ids: number[]

  constructor({ ids, message }: { ids: number[]; message?: string }) {
    super(message ?? `Akun dengan ID '${ids.join(', ')}' masih digunakan dalam transaksi dan tidak dapat dihapus`)
    this.ids = ids
  }
}
