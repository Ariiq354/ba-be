import type { S3Stats } from 'bun'

import { AwsClient } from 'aws4fetch'
import { S3Client } from 'bun'
import { and, eq, like, notExists } from 'drizzle-orm'
import { fileTypeFromBuffer } from 'file-type'
import process from 'node:process'

import type { Transaction } from './database'

import { AVATAR_MAX_SIZE } from './config'
import { db } from './database'
import { user } from './database/schema/auth'
import { files } from './database/schema/files'

const S3_REGION = 'auto'
const S3_SERVICE = 's3'
const MAGIC_BYTES_READ_LENGTH = 4100

const s3 = new S3Client({
  region: S3_REGION,
  endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  accessKeyId: process.env.CLOUDFLARE_ACCESS_ID,
  secretAccessKey: process.env.CLOUDFLARE_SECRET_ID,
  bucket: process.env.CLOUDFLARE_BUCKET,
})

function normalizeMimeType(mimeType: string) {
  const normalized = mimeType.split(';', 1)[0]?.trim().toLowerCase() ?? ''
  return normalized === 'image/jpg' ? 'image/jpeg' : normalized
}

interface PresignedUploadOptions {
  expiresIn: number
  contentType: string
  contentLength: number
}

export async function generatePresignedPutUrl(path: string, options: PresignedUploadOptions): Promise<string> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
  const accessKeyId = process.env.CLOUDFLARE_ACCESS_ID?.trim()
  const secretAccessKey = process.env.CLOUDFLARE_SECRET_ID?.trim()
  const bucket = process.env.CLOUDFLARE_BUCKET?.trim()

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error('Konfigurasi Cloudflare R2 tidak lengkap')
  }

  const aws = new AwsClient({
    accessKeyId,
    secretAccessKey,
    region: S3_REGION,
    service: S3_SERVICE,
  })
  const encodedPath = [bucket, ...path.split('/').filter(Boolean)].map(encodeURIComponent).join('/')
  const url = new URL(`https://${accountId}.r2.cloudflarestorage.com/${encodedPath}`)
  url.searchParams.set('X-Amz-Expires', String(options.expiresIn))

  const signedRequest = await aws.sign(url.toString(), {
    method: 'PUT',
    headers: {
      'content-length': String(options.contentLength),
      'content-type': options.contentType,
    },
    aws: {
      signQuery: true,
      allHeaders: true,
    },
  })

  return signedRequest.url
}

export async function verifyPendingAvatar(publicId: string) {
  if (!publicId.startsWith('avatar/') || publicId.includes('..')) {
    return false
  }

  const [pendingFile] = await db
    .select({ publicId: files.publicId, mimeType: files.mimeType, size: files.size })
    .from(files)
    .where(and(eq(files.publicId, publicId), eq(files.status, 'pending'), like(files.publicId, 'avatar/%')))
  if (!pendingFile) {
    return false
  }

  let stats: S3Stats
  try {
    stats = await s3.stat(pendingFile.publicId)
  } catch {
    return false
  }

  const expectedMime = normalizeMimeType(pendingFile.mimeType)
  const validSize = stats.size > 0 && stats.size <= AVATAR_MAX_SIZE && stats.size === pendingFile.size
  if (validSize && normalizeMimeType(stats.type) === expectedMime) {
    let headerBytes: Uint8Array
    try {
      headerBytes = await s3.file(pendingFile.publicId).slice(0, MAGIC_BYTES_READ_LENGTH).bytes()
    } catch {
      return false
    }

    const detected = await fileTypeFromBuffer(headerBytes)
    if (detected && normalizeMimeType(detected.mime) === expectedMime) {
      return true
    }
  }

  await db
    .update(files)
    .set({ status: 'pending_delete' })
    .where(and(eq(files.publicId, pendingFile.publicId), eq(files.status, 'pending')))
  return false
}

export async function claimPendingAvatar(connection: typeof db | Transaction, publicId: string) {
  const [claimedAvatar] = await connection
    .update(files)
    .set({ status: 'success' })
    .where(
      and(
        eq(files.publicId, publicId),
        eq(files.status, 'pending'),
        like(files.publicId, 'avatar/%'),
        notExists(connection.select({ id: user.id }).from(user).where(eq(user.image, files.publicId))),
      ),
    )
    .returning({ publicId: files.publicId })

  return claimedAvatar?.publicId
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
