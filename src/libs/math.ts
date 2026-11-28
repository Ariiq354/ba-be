export function roundProportion(amount: number, numerator: number, denominator: number) {
  if (
    !Number.isSafeInteger(amount) ||
    !Number.isSafeInteger(numerator) ||
    !Number.isSafeInteger(denominator) ||
    denominator === 0
  ) {
    throw new RangeError('Argumen roundProportion harus berupa bilangan bulat aman dengan penyebut tidak nol')
  }

  let product = BigInt(amount) * BigInt(numerator)
  let divisor = BigInt(denominator)
  if (divisor < 0n) {
    product = -product
    divisor = -divisor
  }

  const rounded = product >= 0n ? (2n * product + divisor) / (2n * divisor) : (2n * product - divisor) / (2n * divisor)
  const result = Number(rounded)
  if (!Number.isSafeInteger(result)) {
    throw new RangeError('Hasil roundProportion melebihi batas bilangan bulat aman')
  }

  return result
}
