import { HARGA_NOMINAL_SAHAM } from './config'
import { roundProportion } from './math'

export function calculateSahamAmounts(
  jumlahSaham: number,
  hargaPerSaham: number,
  hargaNominalPerSaham = HARGA_NOMINAL_SAHAM,
) {
  const halfShares = jumlahSaham * 2
  if (
    !Number.isSafeInteger(halfShares) ||
    halfShares < 0 ||
    !Number.isSafeInteger(hargaPerSaham) ||
    hargaPerSaham < 0 ||
    !Number.isSafeInteger(hargaNominalPerSaham) ||
    hargaNominalPerSaham < 0
  ) {
    return {
      nilaiTransaksi: Number.NaN,
      nilaiNominal: Number.NaN,
      agioSaham: Number.NaN,
    } as const
  }

  try {
    const nilaiTransaksi = roundProportion(halfShares, hargaPerSaham, 2)
    const nilaiNominal = roundProportion(halfShares, hargaNominalPerSaham, 2)
    const agioSaham = Math.abs(nilaiTransaksi - nilaiNominal)

    return {
      nilaiTransaksi,
      nilaiNominal,
      agioSaham,
    } as const
  } catch {
    return {
      nilaiTransaksi: Number.NaN,
      nilaiNominal: Number.NaN,
      agioSaham: Number.NaN,
    } as const
  }
}
