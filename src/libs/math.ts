export function roundProportion(amount: number, numerator: number, denominator: number) {
  const product = BigInt(amount) * BigInt(numerator)
  const divisor = BigInt(denominator)
  return Number((2n * product + divisor) / (2n * divisor))
}
