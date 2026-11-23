import type { SQL } from 'drizzle-orm'

import { and, eq, or } from 'drizzle-orm'

import type { db, Transaction } from '#/libs/database'

import { user } from '#/libs/database/schema/auth'
import { userProfile } from '#/libs/database/schema/users'

import { ItemNotFoundError, NotMemberError, PenggunaAccessDeniedError } from './errors'

type Connection = typeof db | Transaction

export async function assertMember(connection: Connection, userId: number) {
  const [profile] = await connection
    .select({ noAnggota: userProfile.noAnggota })
    .from(userProfile)
    .where(eq(userProfile.idUser, userId))

  if (!profile?.noAnggota?.trim()) {
    throw new NotMemberError({ userId })
  }
}

export async function getPenggunaAccessCondition(connection: Connection, actorId: number) {
  const [actor] = await connection
    .select({ role: user.role, idKelompok: user.idKelompok })
    .from(user)
    .where(eq(user.id, actorId))

  if (!actor) {
    throw new ItemNotFoundError({ id: actorId, message: 'Pengguna tidak ditemukan' })
  }

  if (actor.role === 'admin') {
    return
  }

  if (actor.role === 'pj') {
    return or(eq(user.id, actorId), eq(user.idKelompok, actor.idKelompok))
  }

  return eq(user.id, actorId)
}

export async function assertPenggunaAccess(
  connection: Connection,
  actorId: number,
  targetId: number,
  resolvedAccess?: { condition: SQL | undefined },
) {
  if (actorId === targetId) {
    return
  }

  const condition = resolvedAccess ? resolvedAccess.condition : await getPenggunaAccessCondition(connection, actorId)
  const [target] = await connection
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.id, targetId), condition))

  if (!target) {
    throw new PenggunaAccessDeniedError()
  }
}
