import type { SQL } from 'drizzle-orm'

import { and, eq, isNull, ne, or } from 'drizzle-orm'

import type { db, Transaction } from '#/libs/database'

import { user } from '#/libs/database/schema/auth'
import { userProfile } from '#/libs/database/schema/users'

import { ForbiddenError, ItemNotFoundError, NotMemberError, PenggunaAccessDeniedError } from './errors'

type Connection = typeof db | Transaction

export type PenggunaAccessScope = { scope: 'all' } | { scope: 'restricted'; condition: SQL }

export function isUserBanned(target: { banned?: boolean | null; banExpires?: Date | string | null }) {
  if (target.banned !== true) {
    return false
  }

  if (!target.banExpires) {
    return true
  }

  const expiresAt = target.banExpires instanceof Date ? target.banExpires.getTime() : Date.parse(target.banExpires)
  return Number.isNaN(expiresAt) || expiresAt > Date.now()
}

export async function assertMember(connection: Connection, userId: number) {
  const [profile] = await connection
    .select({ noAnggota: userProfile.noAnggota })
    .from(userProfile)
    .where(eq(userProfile.idUser, userId))

  if (!profile?.noAnggota?.trim()) {
    throw new NotMemberError({ userId })
  }
}

export async function getPenggunaAccessCondition(
  connection: Connection,
  actorId: number,
): Promise<PenggunaAccessScope> {
  const [actor] = await connection
    .select({
      role: user.role,
      idKelompok: user.idKelompok,
      banned: user.banned,
      banExpires: user.banExpires,
    })
    .from(user)
    .where(eq(user.id, actorId))

  if (!actor) {
    throw new ItemNotFoundError({ id: actorId, message: 'Pengguna tidak ditemukan' })
  }

  if (isUserBanned(actor)) {
    throw new ForbiddenError()
  }

  if (actor.role === 'admin') {
    return { scope: 'all' }
  }

  if (actor.role === 'pj') {
    return {
      scope: 'restricted',
      condition: or(
        eq(user.id, actorId),
        and(eq(user.idKelompok, actor.idKelompok), or(isNull(user.role), ne(user.role, 'admin'))),
      )!,
    }
  }

  return { scope: 'restricted', condition: eq(user.id, actorId) }
}

export async function assertPenggunaAccess(
  connection: Connection,
  actorId: number,
  targetId: number,
  resolvedAccess?: PenggunaAccessScope,
) {
  const access = resolvedAccess ?? (await getPenggunaAccessCondition(connection, actorId))
  if (actorId === targetId) {
    return
  }

  const [target] = await connection
    .select({ id: user.id })
    .from(user)
    .where(access.scope === 'all' ? eq(user.id, targetId) : and(eq(user.id, targetId), access.condition))

  if (!target) {
    throw new PenggunaAccessDeniedError()
  }
}
