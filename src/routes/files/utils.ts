import {
  PUBLIC_PRESIGNED_RATE_LIMIT_MAX,
  PUBLIC_PRESIGNED_RATE_LIMIT_MAX_ENTRIES,
  PUBLIC_PRESIGNED_RATE_LIMIT_WINDOW_MS,
} from './config'

interface RateLimitBucket {
  count: number
  resetAt: number
}

const publicPresignedBuckets = new Map<string, RateLimitBucket>()

export function getClientIp(headers: Headers): string {
  const cfIp = headers.get('cf-connecting-ip')?.trim()
  if (cfIp) return cfIp

  const forwarded = headers.get('x-forwarded-for')
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim()
    if (firstIp) return firstIp
  }

  const realIp = headers.get('x-real-ip')?.trim()
  if (realIp) return realIp

  return 'unknown'
}

export function consumePublicPresignedRateLimit(
  ip: string,
  now = Date.now(),
  maxRequests = PUBLIC_PRESIGNED_RATE_LIMIT_MAX,
  windowMs = PUBLIC_PRESIGNED_RATE_LIMIT_WINDOW_MS,
): boolean {
  if (publicPresignedBuckets.size >= PUBLIC_PRESIGNED_RATE_LIMIT_MAX_ENTRIES) {
    for (const [key, entry] of publicPresignedBuckets) {
      if (entry.resetAt <= now) {
        publicPresignedBuckets.delete(key)
      }
    }
    if (publicPresignedBuckets.size >= PUBLIC_PRESIGNED_RATE_LIMIT_MAX_ENTRIES) {
      const oldestKey = publicPresignedBuckets.keys().next().value
      if (oldestKey !== undefined) {
        publicPresignedBuckets.delete(oldestKey)
      }
    }
  }

  const existing = publicPresignedBuckets.get(ip)
  if (!existing || existing.resetAt <= now) {
    publicPresignedBuckets.set(ip, { count: 1, resetAt: now + windowMs })
    return true
  }

  if (existing.count >= maxRequests) {
    return false
  }

  existing.count++
  return true
}
