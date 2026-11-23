import type { S3FilePresignOptions, S3Stats } from 'bun'

import { S3Client } from 'bun'
import { eq } from 'drizzle-orm'
import process from 'node:process'

import { db } from './database'
import { files } from './database/schema/files'

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  accessKeyId: process.env.CLOUDFLARE_ACCESS_ID,
  secretAccessKey: process.env.CLOUDFLARE_SECRET_ID,
  bucket: process.env.CLOUDFLARE_BUCKET,
})

export async function generatePresignedUrl(path: string, options?: S3FilePresignOptions): Promise<string> {
  return s3.presign(path, options)
}

export async function statFile(path: string): Promise<S3Stats | null> {
  try {
    return await s3.stat(path)
  } catch {
    return null
  }
}

export async function verifyUploadedFile(publicId: string, maxSize: number): Promise<boolean> {
  const stats = await statFile(publicId)
  if (!stats) {
    return false
  }
  if (stats.size <= 0 || stats.size > maxSize) {
    await db.update(files).set({ status: 'pending_delete' }).where(eq(files.publicId, publicId))
    return false
  }
  return true
}

export async function deleteFiles(paths: string[]) {
  await Promise.all(paths.map((path) => s3.delete(path)))
}

export async function deleteFilesSettled(paths: string[]) {
  const results = await Promise.allSettled(paths.map((path) => s3.delete(path)))
  const succeeded: string[] = []
  const failed: Array<{ path: string; reason: unknown }> = []

  for (const [index, result] of results.entries()) {
    const path = paths[index]!
    if (result.status === 'fulfilled') {
      succeeded.push(path)
    } else {
      failed.push({ path, reason: result.reason })
    }
  }

  return { succeeded, failed }
}
