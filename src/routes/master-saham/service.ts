import { and, desc, eq, gte, inArray, lte, or, sql } from 'drizzle-orm'

import { AkunId, HARGA_NOMINAL_SAHAM } from '#/libs/config'
import { db } from '#/libs/database'
import { akunKeuangan } from '#/libs/database/schema/akun'
import { user } from '#/libs/database/schema/auth'
import { jurnal, jurnalDetail } from '#/libs/database/schema/jurnal'
import { saham as hargaSaham } from '#/libs/database/schema/master'
import { simpananSaldo } from '#/libs/database/schema/simpanan'
import { getJakartaDate } from '#/libs/date'
import { HargaSahamNotFoundError } from '#/libs/errors'

import type * as MasterSahamModel from './model'

export const MasterSahamService = {
  async createHargaSaham(userId: number, data: MasterSahamModel.Post['Body']) {
    await db.insert(hargaSaham).values({
      hargaNominal: HARGA_NOMINAL_SAHAM,
      hargaJual: data.hargaJual,
      updatedBy: userId,
    })
  },

  async getLatestHargaSaham() {
    const [row] = await db
      .select({
        hargaNominal: hargaSaham.hargaNominal,
        hargaJual: hargaSaham.hargaJual,
      })
      .from(hargaSaham)
      .orderBy(desc(hargaSaham.createdAt), desc(hargaSaham.id))
      .limit(1)

    if (!row) {
      throw new HargaSahamNotFoundError()
    }

    return {
      hargaNominal: row.hargaNominal,
      hargaJual: row.hargaJual,
    } satisfies MasterSahamModel.LatestGet['Response'][200]
  },

  async getRealtimeHargaSaham() {
    const tanggal = getJakartaDate()
    const awalTahun = `${tanggal.slice(0, 4)}-01-01`

    return db.transaction(
      async (tx) => {
        const [saldo] = await tx
          .select({ jumlahSaham: sql`coalesce(sum(${simpananSaldo.jumlahSaham}), 0)`.mapWith(Number) })
          .from(simpananSaldo)

        const jumlahSaham = saldo?.jumlahSaham ?? 0
        if (jumlahSaham === 0) {
          return { hargaRealtime: null } satisfies MasterSahamModel.RealtimeGet['Response'][200]
        }

        const [ringkasan] = await tx
          .select({
            agioSaham:
              sql`coalesce(sum(case when ${jurnalDetail.akunId} = ${AkunId.AGIOSAHAM} then ${jurnalDetail.kredit}::bigint - ${jurnalDetail.debit}::bigint else 0 end), 0)`.mapWith(
                Number,
              ),
            labaDitahan:
              sql`coalesce(sum(case when ${jurnalDetail.akunId} = ${AkunId.LABADITAHAN} then ${jurnalDetail.kredit}::bigint - ${jurnalDetail.debit}::bigint else 0 end), 0)`.mapWith(
                Number,
              ),
            labaBerjalan:
              sql`coalesce(sum(case when ${akunKeuangan.kategori} in ('pendapatan', 'biaya') and ${jurnal.tanggalTransaksi} >= ${awalTahun} then ${jurnalDetail.kredit}::bigint - ${jurnalDetail.debit}::bigint else 0 end), 0)`.mapWith(
                Number,
              ),
          })
          .from(jurnalDetail)
          .innerJoin(jurnal, eq(jurnal.id, jurnalDetail.jurnalId))
          .innerJoin(akunKeuangan, eq(akunKeuangan.id, jurnalDetail.akunId))
          .where(
            and(
              lte(jurnal.tanggalTransaksi, tanggal),
              or(
                inArray(jurnalDetail.akunId, [AkunId.AGIOSAHAM, AkunId.LABADITAHAN]),
                and(inArray(akunKeuangan.kategori, ['pendapatan', 'biaya']), gte(jurnal.tanggalTransaksi, awalTahun)),
              ),
            ),
          )

        const modalNominal = jumlahSaham * HARGA_NOMINAL_SAHAM
        // Keep the legacy formula's 10% share of current-year profit for this estimate only.
        const hargaRealtime =
          (modalNominal +
            (ringkasan?.agioSaham ?? 0) +
            (ringkasan?.labaDitahan ?? 0) +
            (ringkasan?.labaBerjalan ?? 0) / 10) /
          jumlahSaham

        return { hargaRealtime } satisfies MasterSahamModel.RealtimeGet['Response'][200]
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' },
    )
  },

  async getPaginatedHargaSaham(query: MasterSahamModel.Get['Query']) {
    const hargaSahamQuery = db
      .select({
        hargaNominal: hargaSaham.hargaNominal,
        hargaJual: hargaSaham.hargaJual,
        updatedByName: user.name,
        createdAt: hargaSaham.createdAt,
      })
      .from(hargaSaham)
      .leftJoin(user, eq(user.id, hargaSaham.updatedBy))
      .orderBy(desc(hargaSaham.createdAt), desc(hargaSaham.id))

    const offset = (query.page - 1) * query.limit
    const [total, rows] = await Promise.all([db.$count(hargaSaham), hargaSahamQuery.limit(query.limit).offset(offset)])
    const data = rows.map((row) => ({
      ...row,
      updatedByName: row.updatedByName ?? '',
      createdAt: row.createdAt.toISOString(),
    }))

    return { total, data } satisfies MasterSahamModel.Get['Response'][200]
  },
}
