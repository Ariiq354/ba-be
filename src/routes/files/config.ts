import { AVATAR_MAX_SIZE } from '#/libs/config'

export interface FileDirConfig {
  maxSize: number
  extensionByMimeType: Map<string, string>
}

export const UPLOAD_CONFIG = new Map<string, FileDirConfig>([
  [
    'avatar',
    {
      maxSize: AVATAR_MAX_SIZE,
      extensionByMimeType: new Map([
        ['image/jpeg', 'jpg'],
        ['image/jpg', 'jpg'],
        ['image/png', 'png'],
        ['image/webp', 'webp'],
      ]),
    },
  ],
])

export const PRESIGNED_URL_EXPIRY_SECONDS = 5 * 60
export const PUBLIC_PRESIGNED_URL_EXPIRY_SECONDS = 2 * 60
export const PENDING_FILE_MAX_AGE_MS = 24 * 60 * 60 * 1000
export const CLEANUP_BATCH_SIZE = 100
export const CLEANUP_MAX_BATCHES = 50
export const CLEANUP_MAX_FAILURES = 500
export const PUBLIC_PRESIGNED_RATE_LIMIT_MAX = 10
export const PUBLIC_PRESIGNED_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000
export const AUTH_PRESIGNED_RATE_LIMIT_MAX = 30
export const AUTH_PRESIGNED_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000
export const PRESIGNED_RATE_LIMIT_MAX_ENTRIES = 10_000
