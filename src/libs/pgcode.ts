function hasPgErrorCode(error: unknown, code: string): boolean {
  if (typeof error !== 'object' || error === null) {
    return false
  }

  // Check direct code on error (Postgres.js / direct driver error)
  if ('code' in error && error.code === code) {
    return true
  }

  // Check nested code in cause (Drizzle wrapped error)
  if ('cause' in error) {
    const cause = error.cause
    if (typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === code) {
      return true
    }
  }

  return false
}

export function isUniqueViolation(error: unknown): boolean {
  return hasPgErrorCode(error, '23505')
}

export function isForeignKeyViolation(error: unknown): boolean {
  return hasPgErrorCode(error, '23503')
}
