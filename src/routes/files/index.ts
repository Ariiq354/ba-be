import { cron } from '@elysia/cron'
import Elysia, { status } from 'elysia'

import { logUnhandledError } from '#/libs/errors'

import * as FilesModel from './model'
import { FilesService } from './service'

export const FilesRoutes = new Elysia({ prefix: 'files', tags: ['Files'] })
  .use(
    cron({
      name: 'cleanupPendingFiles',
      pattern: '0 0 17 * * *',
      timezone: 'UTC',
      protect: true,
      unref: true,
      catch: (error) => {
        logUnhandledError(error)
      },
      async run() {
        const { deletedCount } = await FilesService.cleanupPendingFiles()
        // oxlint-disable-next-line no-console
        console.info(`Cleanup file pending selesai: ${deletedCount} file dihapus`)
      },
    }),
  )
  .post(
    '/presigned',
    {
      body: FilesModel.PresignedPost.Body,
      response: FilesModel.PresignedPost.Response,
    },
    async ({ body, request, server }) => {
      const result = await FilesService.generatePresignedUpload(body, {
        headers: request.headers,
        socketIp: server?.requestIP(request)?.address ?? null,
      })
      return status(201, result)
    },
  )
