import { HTTPError } from 'elysia'

export class InvalidMarginRangeError extends HTTPError.id('INVALID_MARGIN_RANGE_ERROR', 400) {
  constructor() {
    super('Nominal maksimum tidak boleh lebih kecil dari nominal minimum')
  }
}

export class MarginRangeOverlapError extends HTTPError.id('MARGIN_RANGE_OVERLAP_ERROR', 409) {
  constructor() {
    super('Rentang nominal margin bertabrakan dengan aturan margin yang sudah ada')
  }
}
