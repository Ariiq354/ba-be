function hasPgErrorCode(error: unknown, code: string): boolean {
  let current: unknown = error
  for (let depth = 0; depth < 5 && typeof current === 'object' && current !== null; depth++) {
    if ('code' in current && current.code === code) {
      return true
    }

    current = 'cause' in current ? current.cause : null
  }

  return false
}

export function isUniqueViolation(error: unknown): boolean {
  return hasPgErrorCode(error, '23505')
}

export function isForeignKeyViolation(error: unknown): boolean {
  return hasPgErrorCode(error, '23503')
}
