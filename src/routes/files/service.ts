import { and, asc, eq, inArray, lte, notExists, notInArray, or } from 'drizzle-orm'

import { db } from '#/libs/database'
import { user } from '#/libs/database/schema/auth'
import { files } from '#/libs/database/schema/files'
import { logUnhandledError } from '#/libs/errors'
import { deleteFilesSettled, generatePresignedUrl } from '#/libs/file'

import type * as FilesModel from './model'

import {
  CLEANUP_BATCH_SIZE,
  PENDING_FILE_MAX_AGE_MS,
  PRESIGNED_URL_EXPIRY_SECONDS,
  PUBLIC_PRESIGNED_URL_EXPIRY_SECONDS,
  UPLOAD_CONFIG,
} from './config'
import { FileTooLargeError, InvalidUploadDirectoryError, UnsupportedFileTypeError } from './errors'

export const FilesService = {
  async generatePresignedUpload(input: FilesModel.PresignedPost['Body'], options?: { isPublic?: boolean }) {
    const dirConfig = UPLOAD_CONFIG.get(input.dir)

    if (!dirConfig) {
      return new InvalidUploadDirectoryError()
    }

    if (input.filesize > dirConfig.maxSize) {
      return new FileTooLargeError({
        maxSizeMb: dirConfig.maxSize / 1024 / 1024,
      })
    }

    const extension = dirConfig.extensionByMimeType.get(input.fileType)
    if (!extension) {
      return new UnsupportedFileTypeError()
    }

    const key = `${input.dir}/${crypto.randomUUID()}.${extension}`
    const uploadUrl = await generatePresignedUrl(key, {
      method: 'PUT',
      expiresIn: options?.isPublic ? PUBLIC_PRESIGNED_URL_EXPIRY_SECONDS : PRESIGNED_URL_EXPIRY_SECONDS,
      type: input.fileType,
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

    while (true) {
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
              or(eq(files.status, 'pending_delete'), and(eq(files.status, 'pending'), lte(files.createdAt, cutoff))),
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

        const pendingIds = candidates.filter((file) => file.status === 'pending').map((file) => file.id)
        if (pendingIds.length > 0) {
          await tx.update(files).set({ status: 'pending_delete' }).where(inArray(files.id, pendingIds))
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
