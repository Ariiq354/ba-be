import { HTTPError } from 'elysia'

export class InvalidMarginRangeError extends HTTPError.id('INVALID_MARGIN_RANGE_ERROR', 400) {
  constructor() {
    super('Nominal maksimum tidak boleh lebih kecil dari nominal minimum')
  }
}
