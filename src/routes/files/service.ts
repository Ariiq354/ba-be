import { and, asc, eq, inArray, like, lte, notExists, notInArray, or } from 'drizzle-orm'

import { auth } from '#/libs/auth'
import { db } from '#/libs/database'
import { user } from '#/libs/database/schema/auth'
import { files } from '#/libs/database/schema/files'
import { ForbiddenError, logUnhandledError, UnauthorizedError } from '#/libs/errors'
import { deleteFilesSettled, generatePresignedPutUrl } from '#/libs/file'
import { isUserBanned } from '#/libs/penggunaAccess'

import type * as FilesModel from './model'

import {
  AUTH_PRESIGNED_RATE_LIMIT_MAX,
  AUTH_PRESIGNED_RATE_LIMIT_WINDOW_MS,
  CLEANUP_BATCH_SIZE,
  CLEANUP_MAX_BATCHES,
  CLEANUP_MAX_FAILURES,
  PENDING_FILE_MAX_AGE_MS,
  PRESIGNED_RATE_LIMIT_MAX_ENTRIES,
  PRESIGNED_URL_EXPIRY_SECONDS,
  PUBLIC_PRESIGNED_URL_EXPIRY_SECONDS,
  UPLOAD_CONFIG,
} from './config'
import {
  FileTooLargeError,
  InvalidUploadDirectoryError,
  TooManyPresignedRequestsError,
  UnsupportedFileTypeError,
} from './errors'

interface RateLimitBucket {
  count: number
  resetAt: number
}

const presignedRateLimitBuckets = new Map<string, RateLimitBucket>()

export const FilesService = {
  async generatePresignedUpload(input: FilesModel.PresignedPost['Body'], headers: Headers) {
    const session = await auth.api.getSession({
      headers,
      query: {
        disableCookieCache: true,
      },
    })

    if (session && isUserBanned(session.user)) {
      throw new ForbiddenError()
    }

    if (!session && input.dir !== 'avatar') {
      throw new UnauthorizedError()
    }

    if (session) {
      const userId = session.user.id
      const now = Date.now()
      if (presignedRateLimitBuckets.size >= PRESIGNED_RATE_LIMIT_MAX_ENTRIES) {
        for (const [id, entry] of presignedRateLimitBuckets) {
          if (entry.resetAt <= now) {
            presignedRateLimitBuckets.delete(id)
          }
        }
        if (presignedRateLimitBuckets.size >= PRESIGNED_RATE_LIMIT_MAX_ENTRIES) {
          const oldestUserId = presignedRateLimitBuckets.keys().next().value
          if (oldestUserId !== undefined) {
            presignedRateLimitBuckets.delete(oldestUserId)
          }
        }
      }

      const existingBucket = presignedRateLimitBuckets.get(userId)
      if (!existingBucket || existingBucket.resetAt <= now) {
        presignedRateLimitBuckets.set(userId, { count: 1, resetAt: now + AUTH_PRESIGNED_RATE_LIMIT_WINDOW_MS })
      } else if (existingBucket.count >= AUTH_PRESIGNED_RATE_LIMIT_MAX) {
        throw new TooManyPresignedRequestsError()
      } else {
        existingBucket.count++
      }
    }

    const dirConfig = UPLOAD_CONFIG.get(input.dir)

    if (!dirConfig) {
      throw new InvalidUploadDirectoryError()
    }

    if (input.filesize > dirConfig.maxSize) {
      throw new FileTooLargeError({
        maxSizeMb: dirConfig.maxSize / 1024 / 1024,
      })
    }

    const extension = dirConfig.extensionByMimeType.get(input.fileType)
    if (!extension) {
      throw new UnsupportedFileTypeError()
    }

    const key = `${input.dir}/${crypto.randomUUID()}.${extension}`
    const uploadUrl = await generatePresignedPutUrl(key, {
      expiresIn: session ? PRESIGNED_URL_EXPIRY_SECONDS : PUBLIC_PRESIGNED_URL_EXPIRY_SECONDS,
      contentType: input.fileType,
      contentLength: input.filesize,
    })

    await db.insert(files).values({
      publicId: key,
      filename: input.filename,
      mimeType: input.fileType,
      size: input.filesize,
      status: 'pending',
    })

    return { uploadUrl, key } satisfies FilesModel.PresignedPost['Response'][201]
  },

  async cleanupPendingFiles() {
    const cutoff = new Date(Date.now() - PENDING_FILE_MAX_AGE_MS)
    const failedIds = new Set<string>()
    let deletedCount = 0

    for (let batchCount = 0; batchCount < CLEANUP_MAX_BATCHES && failedIds.size < CLEANUP_MAX_FAILURES; batchCount++) {
      const excluded = [...failedIds]
      const batch = await db.transaction(async (tx) => {
        const candidates = await tx
          .select({
            id: files.id,
            publicId: files.publicId,
            status: files.status,
          })
          .from(files)
          .where(
            and(
              or(
                eq(files.status, 'pending_delete'),
                and(eq(files.status, 'pending'), lte(files.createdAt, cutoff)),
                and(eq(files.status, 'success'), like(files.publicId, 'avatar/%'), lte(files.createdAt, cutoff)),
              ),
              notExists(tx.select({ id: user.id }).from(user).where(eq(user.image, files.publicId))),
              excluded.length > 0 ? notInArray(files.publicId, excluded) : undefined,
            ),
          )
          .orderBy(asc(files.createdAt), asc(files.id))
          .limit(CLEANUP_BATCH_SIZE)
          .for('update', { skipLocked: true })

        if (candidates.length === 0) {
          return []
        }

        const markForDeleteIds = candidates.filter((file) => file.status !== 'pending_delete').map((file) => file.id)
        if (markForDeleteIds.length > 0) {
          await tx.update(files).set({ status: 'pending_delete' }).where(inArray(files.id, markForDeleteIds))
        }

        return candidates.map((file) => file.publicId)
      })

      if (batch.length === 0) {
        break
      }

      const { succeeded, failed } = await deleteFilesSettled(batch)
      for (const failure of failed) {
        failedIds.add(failure.path)
        logUnhandledError(failure.reason)
      }

      if (succeeded.length > 0) {
        await db.delete(files).where(and(inArray(files.publicId, succeeded), eq(files.status, 'pending_delete')))
        deletedCount += succeeded.length
      }

      if (batch.length < CLEANUP_BATCH_SIZE) {
        break
      }
    }

    return { deletedCount }
  },
}
