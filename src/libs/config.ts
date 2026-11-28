import process from 'node:process'

const extraOrigins = (process.env.FRONTEND_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

export const FRONTEND_ORIGINS = [
  ...(process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3000']),
  'https://ubberkahamanah.my.id',
  'https://ba-fe-production.up.railway.app',
  'bamobile://',
  ...extraOrigins,
]

export enum AkunId {
  KAS = 1,
  BANKMUAMALAT = 2,
  BANKBSI = 57,
  BANKBCA = 58,
  PIUTANGMURABAHAH = 4,
  UANGMUKAPEMBELIAN = 10,
  PENDAPATANMURABAHAHDITANGGUHKAN = 5,
  PENDAPATANMURABAHAH = 22,
  PENDAPATANADMINISTRASIAKAD = 33,
  SIMPANANBERJANGKA = 12,
  SAHAM50 = 19,
  LABARUGITAHUNBERJALAN = 20,
  AGIOSAHAM = 50,
  LABADITAHAN = 67,
  HUTANGPEMBIAYAAN = 61,
  HUTANGMARGINPEMBIAYAAN = 62,
  BIAYAMARGINPEMBIAYAAN = 66,
}

export const SYSTEM_AKUN_IDS = new Set<number>(
  Object.values(AkunId).filter((value): value is number => typeof value === 'number'),
)

export const HARGA_NOMINAL_SAHAM = 50_000
export const AVATAR_MAX_SIZE = 5 * 1024 * 1024
