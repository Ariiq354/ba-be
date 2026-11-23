import { HTTPError } from 'elysia'

export class MutasiSimpananNotFoundError extends HTTPError.id('MUTASI_SIMPANAN_NOT_FOUND_ERROR', 404) {
  readonly id: number

  constructor({ id }: { id: number }) {
    super('Mutasi simpanan tidak ditemukan')
    this.id = id
  }
}

export class MutasiSimpananAlreadyProcessedError extends HTTPError.id('MUTASI_SIMPANAN_ALREADY_PROCESSED_ERROR', 409) {
  readonly id: number

  constructor({ id }: { id: number }) {
    super('Mutasi simpanan sudah diproses')
    this.id = id
  }
}

export class MutasiSimpananNotDeletedError extends HTTPError.id('MUTASI_SIMPANAN_NOT_DELETED_ERROR', 404) {
  readonly ids: number[]

  constructor({ ids }: { ids: number[] }) {
    super('Mutasi simpanan pending tidak ditemukan')
    this.ids = ids
  }
}
