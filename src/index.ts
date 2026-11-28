import process from 'node:process'

import { app } from './app'
import { db } from './libs/database'
import { logUnhandledError } from './libs/errors'

const rawPort = process.env.PORT?.trim()
const port = rawPort ? Number(rawPort) : 3000
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`PORT tidak valid: ${rawPort}`)
}

app.listen(port, ({ hostname, port: listeningPort }) => {
  // oxlint-disable-next-line no-console
  console.log(`Elysia is running at ${hostname}:${listeningPort}`)
})

let shuttingDown = false
async function shutdown(signal: string) {
  if (shuttingDown) return
  shuttingDown = true

  // oxlint-disable-next-line no-console
  console.info(`Menerima ${signal}, menutup server...`)
  try {
    await app.stop()
    await db.$client.end({ timeout: 5 })
  } catch (error) {
    logUnhandledError(error)
  } finally {
    process.exit(0)
  }
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM')
})
process.on('SIGINT', () => {
  void shutdown('SIGINT')
})
