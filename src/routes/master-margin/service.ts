import { asc, desc, eq, inArray } from 'drizzle-orm'

import { db } from '#/libs/database'
import { margin } from '#/libs/database/schema/master'
import { ItemNotFoundError, ItemsNotFoundError } from '#/libs/errors'

import type * as MasterMarginModel from './model'

import { InvalidMarginRangeError } from './errors'
import { assertNoMarginRangeOverlap } from './utils'

export const MasterMarginService = {
  async createMargin(data: MasterMarginModel.Post['Body']) {
    if (data.maxNominal !== null && data.maxNominal < data.minNominal) {
      throw new InvalidMarginRangeError()
    }

    await db.transaction(async (tx) => {
      await assertNoMarginRangeOverlap(tx, data.minNominal, data.maxNominal)
      await tx.insert(margin).values(data)
    })
  },

  async getPaginatedMargin(query: MasterMarginModel.Get['Query']) {
    const marginQuery = db
      .select({
        id: margin.id,
        minNominal: margin.minNominal,
        maxNominal: margin.maxNominal,
        persenMarginTahun: margin.persenMarginTahun,
        jaminan: margin.jaminan,
        biayaAkad: margin.biayaAkad,
      })
      .from(margin)
      .orderBy(desc(margin.createdAt), desc(margin.id))

    const offset = (query.page - 1) * query.limit
    const [total, data] = await Promise.all([db.$count(margin), marginQuery.limit(query.limit).offset(offset)])

    return { total, data } satisfies MasterMarginModel.Get['Response'][200]
  },

  async updateMargin(id: MasterMarginModel.ByIdPatch['Params']['id'], data: MasterMarginModel.ByIdPatch['Body']) {
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ minNominal: margin.minNominal, maxNominal: margin.maxNominal })
        .from(margin)
        .where(eq(margin.id, id))
        .for('update')

      if (!existing) {
        throw new ItemNotFoundError({
          id,
          message: `Margin dengan ID '${id}' tidak ditemukan`,
        })
      }

      const nextMinNominal = data.minNominal ?? existing.minNominal
      const nextMaxNominal = data.maxNominal !== undefined ? data.maxNominal : existing.maxNominal
      if (nextMaxNominal !== null && nextMaxNominal < nextMinNominal) {
        throw new InvalidMarginRangeError()
      }

      await assertNoMarginRangeOverlap(tx, nextMinNominal, nextMaxNominal, id)
      await tx.update(margin).set(data).where(eq(margin.id, id))
    })
  },

  async deleteMargin(ids: MasterMarginModel.Delete['Body']['ids']) {
    const uniqueIds = [...new Set(ids)]

    await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: margin.id })
        .from(margin)
        .where(inArray(margin.id, uniqueIds))
        .orderBy(asc(margin.id))
        .for('update')

      const existingIds = new Set(existing.map((row) => row.id))
      const missingIds = uniqueIds.filter((id) => !existingIds.has(id))
      if (missingIds.length > 0) {
        throw new ItemsNotFoundError({
          ids: missingIds,
          message: `Margin dengan ID '${missingIds.join(', ')}' tidak ditemukan`,
        })
      }

      await tx.delete(margin).where(inArray(margin.id, uniqueIds))
    })
  },
}
