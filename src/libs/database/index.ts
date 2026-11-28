import { drizzle } from 'drizzle-orm/postgres-js'
import process from 'node:process'

import { relations } from './relations'

const databaseUrl = process.env.DATABASE_URL?.trim()
if (!databaseUrl) {
  throw new Error('Environment variable DATABASE_URL wajib diisi')
}

export const db = drizzle({
  connection: {
    url: databaseUrl,
    max: 20,
    idle_timeout: 20,
    connect_timeout: 10,
  },
  relations,
})

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export function escapeLikePattern(value: string) {
  return `%${value.replaceAll(/[\\%_]/g, '\\$&')}%`
}
