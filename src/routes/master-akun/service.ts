import { and, asc, eq, ilike, inArray, or } from 'drizzle-orm'

import { SYSTEM_AKUN_IDS } from '#/libs/config'
import { db, escapeLikePattern } from '#/libs/database'
import { akunKeuangan } from '#/libs/database/schema/akun'
import { jurnalDetail } from '#/libs/database/schema/jurnal'
import { templateTransaksi } from '#/libs/database/schema/master'
import { ItemNotFoundError, ItemsNotFoundError } from '#/libs/errors'
import { isForeignKeyViolation, isUniqueViolation } from '#/libs/pgcode'

import type * as MasterAkunModel from './model'

import { AkunInUseError, AkunUsedByTemplateError, DuplicateKodeAkunError, SystemAkunProtectedError } from './errors'

export const MasterAkunService = {
  async createAkun(data: MasterAkunModel.Post['Body']) {
    const kodeAkun = data.kodeAkun.trim()
    const namaAkun = data.namaAkun.trim()

    try {
      await db.insert(akunKeuangan).values({
        ...data,
        kodeAkun,
        namaAkun,
      })
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DuplicateKodeAkunError({ kodeAkun })
      }
      throw error
    }
  },

  async getPaginatedAkun(query: MasterAkunModel.Get['Query']) {
    const conditions = []

    if (query.kategori && query.kategori !== 'all') {
      conditions.push(eq(akunKeuangan.kategori, query.kategori))
    }

    if (query.search) {
      const searchPattern = escapeLikePattern(query.search)
      conditions.push(or(ilike(akunKeuangan.kodeAkun, searchPattern), ilike(akunKeuangan.namaAkun, searchPattern)))
    }

    const condition = and(...conditions)
    const offset = (query.page - 1) * query.limit
    const [total, data] = await Promise.all([
      db.$count(akunKeuangan, condition),
      db
        .select({
          id: akunKeuangan.id,
          kodeAkun: akunKeuangan.kodeAkun,
          namaAkun: akunKeuangan.namaAkun,
          kategori: akunKeuangan.kategori,
          normalBalance: akunKeuangan.normalBalance,
          isActive: akunKeuangan.isActive,
        })
        .from(akunKeuangan)
        .where(condition)
        .orderBy(asc(akunKeuangan.kodeAkun))
        .limit(query.limit)
        .offset(offset),
    ])

    return { total, data } satisfies MasterAkunModel.Get['Response'][200]
  },

  async updateAkun(id: MasterAkunModel.ByIdPatch['Params']['id'], data: MasterAkunModel.ByIdPatch['Body']) {
    const kodeAkun = data.kodeAkun?.trim()
    const namaAkun = data.namaAkun?.trim()

    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: akunKeuangan.id,
          kategori: akunKeuangan.kategori,
          normalBalance: akunKeuangan.normalBalance,
        })
        .from(akunKeuangan)
        .where(eq(akunKeuangan.id, id))
        .for('update')

      if (!existing) {
        throw new ItemNotFoundError({
          id,
          message: `Akun dengan ID '${id}' tidak ditemukan`,
        })
      }

      const kategoriChanged = data.kategori !== undefined && data.kategori !== existing.kategori
      const normalBalanceChanged = data.normalBalance !== undefined && data.normalBalance !== existing.normalBalance

      if (SYSTEM_AKUN_IDS.has(id) && (data.isActive === false || kategoriChanged || normalBalanceChanged)) {
        throw new SystemAkunProtectedError({
          ids: [id],
          message: `Akun sistem dengan ID '${id}' tidak dapat dinonaktifkan atau diubah kategori/saldo normalnya`,
        })
      }

      if (data.isActive === false) {
        const [activeTemplate] = await tx
          .select({ id: templateTransaksi.id })
          .from(templateTransaksi)
          .where(
            and(
              eq(templateTransaksi.isActive, true),
              or(eq(templateTransaksi.akunDebitId, id), eq(templateTransaksi.akunKreditId, id)),
            ),
          )
          .limit(1)

        if (activeTemplate) {
          throw new AkunUsedByTemplateError({
            ids: [id],
            message: `Akun dengan ID '${id}' masih digunakan oleh template transaksi aktif dan tidak dapat dinonaktifkan`,
          })
        }
      }

      if (kategoriChanged || normalBalanceChanged) {
        const [usedInJournal] = await tx
          .select({ id: jurnalDetail.id })
          .from(jurnalDetail)
          .where(eq(jurnalDetail.akunId, id))
          .limit(1)

        if (usedInJournal) {
          throw new AkunInUseError({
            ids: [id],
            message: `Akun dengan ID '${id}' sudah memiliki riwayat jurnal sehingga kategori dan saldo normalnya tidak dapat diubah`,
          })
        }
      }

      try {
        await tx
          .update(akunKeuangan)
          .set({
            ...data,
            kodeAkun,
            namaAkun,
          })
          .where(eq(akunKeuangan.id, id))
      } catch (error) {
        if (kodeAkun !== undefined && isUniqueViolation(error)) {
          throw new DuplicateKodeAkunError({ kodeAkun })
        }
        throw error
      }
    })
  },

  async deleteAkun(ids: MasterAkunModel.Delete['Body']['ids']) {
    const uniqueIds = [...new Set(ids)]

    await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: akunKeuangan.id })
        .from(akunKeuangan)
        .where(inArray(akunKeuangan.id, uniqueIds))
        .orderBy(asc(akunKeuangan.id))
        .for('update')

      const existingIds = new Set(existing.map((row) => row.id))
      const missingIds = uniqueIds.filter((id) => !existingIds.has(id))
      if (missingIds.length > 0) {
        throw new ItemsNotFoundError({
          ids: missingIds,
          message: `Akun dengan ID '${missingIds.join(', ')}' tidak ditemukan`,
        })
      }

      const protectedIds = uniqueIds.filter((id) => SYSTEM_AKUN_IDS.has(id))
      if (protectedIds.length > 0) {
        throw new SystemAkunProtectedError({ ids: protectedIds })
      }

      const templates = await tx
        .select({ akunDebitId: templateTransaksi.akunDebitId, akunKreditId: templateTransaksi.akunKreditId })
        .from(templateTransaksi)
        .where(
          or(inArray(templateTransaksi.akunDebitId, uniqueIds), inArray(templateTransaksi.akunKreditId, uniqueIds)),
        )

      if (templates.length > 0) {
        const referencedIds = new Set(templates.flatMap((template) => [template.akunDebitId, template.akunKreditId]))
        throw new AkunUsedByTemplateError({ ids: uniqueIds.filter((id) => referencedIds.has(id)) })
      }

      try {
        await tx.delete(akunKeuangan).where(inArray(akunKeuangan.id, uniqueIds))
      } catch (error) {
        if (isForeignKeyViolation(error)) {
          throw new AkunInUseError({ ids: uniqueIds })
        }
        throw error
      }
    })
  },
}
