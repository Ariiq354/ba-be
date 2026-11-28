import { and, desc, eq, ilike, inArray, ne, or } from 'drizzle-orm'

import { assertActiveAccounts } from '#/libs/akun'
import { AkunId, HARGA_NOMINAL_SAHAM } from '#/libs/config'
import { db, escapeLikePattern } from '#/libs/database'
import { user } from '#/libs/database/schema/auth'
import { jurnal, jurnalDetail } from '#/libs/database/schema/jurnal'
import { saham as hargaSaham } from '#/libs/database/schema/master'
import { pemindahbukuan, simpananSaldo } from '#/libs/database/schema/simpanan'
import { getJakartaDate } from '#/libs/date'
import {
  AmountOverflowError,
  ForbiddenError,
  HargaSahamNotFoundError,
  InvalidRejectionReasonError,
  InvalidSahamAmountError,
} from '#/libs/errors'
import { assertMember, assertPenggunaAccess, getPenggunaAccessCondition } from '#/libs/penggunaAccess'
import { calculateSahamAmounts } from '#/libs/saham'
import { MAX_JUMLAH_SAHAM } from '#/libs/schema'
import { lockBalances } from '#/libs/simpananBalance'
import { allocateTransactionCode } from '#/libs/transaction'

import type * as PemindahbukuanModel from './model'

import {
  InvalidBuybackAmountError,
  PemindahbukuanAlreadyProcessedError,
  PemindahbukuanNotDeletedError,
  PemindahbukuanNotFoundError,
} from './errors'
import {
  approver,
  assertAvailableBalance,
  assertBuybackAdmin,
  assertTransferDestination,
  creator,
  destinationAccount,
  destinationMember,
  getRequiredAccountIds,
  sourceAccount,
  sourceMember,
} from './utils'

export const PemindahbukuanService = {
  async getPendingCount() {
    const total = await db.$count(pemindahbukuan, eq(pemindahbukuan.statusApproved, 'pending'))
    return { total } satisfies PemindahbukuanModel.PendingCountGet['Response'][200]
  },

  async getPemindahbukuan(actorId: number, query: PemindahbukuanModel.Get['Query']) {
    const access = await getPenggunaAccessCondition(db, actorId)
    if (access.scope === 'restricted') {
      if (query.tipePemindahbukuan === 'pembelian_kembali_saham') {
        throw new ForbiddenError()
      }
      await assertMember(db, actorId)
    }

    const conditions = []
    if (access.scope === 'restricted') {
      conditions.push(ne(pemindahbukuan.tipePemindahbukuan, 'pembelian_kembali_saham'))
      const accessibleUsers = db.select({ id: user.id }).from(user).where(access.condition)
      conditions.push(
        or(
          inArray(pemindahbukuan.idUserSumber, accessibleUsers),
          inArray(pemindahbukuan.idUserTujuan, accessibleUsers),
        ),
      )
    }

    if (query.userId !== undefined) {
      await assertPenggunaAccess(db, actorId, query.userId, access)
      conditions.push(or(eq(pemindahbukuan.idUserSumber, query.userId), eq(pemindahbukuan.idUserTujuan, query.userId)))
    }

    if (query.status !== 'all') {
      conditions.push(eq(pemindahbukuan.statusApproved, query.status))
    }
    if (query.tipePemindahbukuan !== 'all') {
      conditions.push(eq(pemindahbukuan.tipePemindahbukuan, query.tipePemindahbukuan))
    }
    if (query.search) {
      conditions.push(ilike(pemindahbukuan.kodeTransaksi, escapeLikePattern(query.search)))
    }

    const whereCondition = and(...conditions)
    const qb = db
      .select({
        id: pemindahbukuan.id,
        kodeTransaksi: pemindahbukuan.kodeTransaksi,
        idUserSumber: pemindahbukuan.idUserSumber,
        idUserTujuan: pemindahbukuan.idUserTujuan,
        nominal: pemindahbukuan.nominal,
        jumlahSaham: pemindahbukuan.jumlahSaham,
        hargaPerSaham: pemindahbukuan.hargaPerSaham,
        hargaNominalPerSaham: pemindahbukuan.hargaNominalPerSaham,
        agioSaham: pemindahbukuan.agioSaham,
        tipePemindahbukuan: pemindahbukuan.tipePemindahbukuan,
        tanggalTransaksi: pemindahbukuan.tanggalTransaksi,
        statusApproved: pemindahbukuan.statusApproved,
        alasanPenolakan: pemindahbukuan.alasanPenolakan,
        keterangan: pemindahbukuan.keterangan,
        createdBy: pemindahbukuan.createdBy,
        approvedAt: pemindahbukuan.approvedAt,
        createdAt: pemindahbukuan.createdAt,
        sourceMemberName: sourceMember.name,
        destinationMemberName: destinationMember.name,
        sourceAccountName: sourceAccount.namaAkun,
        destinationAccountName: destinationAccount.namaAkun,
        creatorName: creator.name,
        approverName: approver.name,
      })
      .from(pemindahbukuan)
      .innerJoin(sourceMember, eq(sourceMember.id, pemindahbukuan.idUserSumber))
      .leftJoin(destinationMember, eq(destinationMember.id, pemindahbukuan.idUserTujuan))
      .innerJoin(sourceAccount, eq(sourceAccount.id, pemindahbukuan.akunIdSumber))
      .innerJoin(destinationAccount, eq(destinationAccount.id, pemindahbukuan.akunIdTujuan))
      .innerJoin(creator, eq(creator.id, pemindahbukuan.createdBy))
      .leftJoin(approver, eq(approver.id, pemindahbukuan.approvedBy))
      .where(whereCondition)
      .orderBy(desc(pemindahbukuan.createdAt), desc(pemindahbukuan.id))

    const [total, rows] = await Promise.all([
      db.$count(pemindahbukuan, whereCondition),
      qb.limit(query.limit).offset((query.page - 1) * query.limit),
    ])
    const data = rows.map((row) => ({
      ...row,
      approvedAt: row.approvedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }))

    return { total, data } satisfies PemindahbukuanModel.Get['Response'][200]
  },

  async createPemindahbukuan(actorId: number, data: PemindahbukuanModel.Post['Body']) {
    const idUserSumber = data.idUserSumber ?? actorId
    const isBuyback = data.tipePemindahbukuan === 'pembelian_kembali_saham'
    const idUserTujuan = data.tipePemindahbukuan === 'pembelian_kembali_saham' ? null : data.idUserTujuan
    assertTransferDestination({ ...data, idUserSumber, idUserTujuan })

    await db.transaction(async (tx) => {
      if (isBuyback) {
        await assertBuybackAdmin(tx, actorId)
      }
      await assertPenggunaAccess(tx, actorId, idUserSumber)
      const userIds = idUserTujuan === null ? [idUserSumber] : [idUserSumber, idUserTujuan]
      for (const userId of [...new Set(userIds)].toSorted((a, b) => a - b)) {
        await assertMember(tx, userId)
      }

      const balances = await lockBalances(tx, [idUserSumber])
      const balance = balances.get(idUserSumber)!
      let nominal: number
      let jumlahSaham = 0
      let hargaPerSaham = 0
      let hargaNominalPerSaham = 0
      let agioSaham = 0

      if (data.tipePemindahbukuan === 'tabungan_ke_tabungan') {
        nominal = data.nominal
      } else {
        jumlahSaham = data.jumlahSaham
        hargaNominalPerSaham = HARGA_NOMINAL_SAHAM
        hargaPerSaham = HARGA_NOMINAL_SAHAM

        if (data.tipePemindahbukuan === 'tabungan_ke_saham' || isBuyback) {
          const [latestPrice] = await tx
            .select({ hargaJual: hargaSaham.hargaJual })
            .from(hargaSaham)
            .orderBy(desc(hargaSaham.createdAt), desc(hargaSaham.id))
            .limit(1)

          if (!latestPrice) {
            throw new HargaSahamNotFoundError()
          }
          hargaPerSaham = latestPrice.hargaJual
        }

        const amounts = calculateSahamAmounts(jumlahSaham, hargaPerSaham, hargaNominalPerSaham)
        if (Object.values(amounts).some((amount) => !Number.isSafeInteger(amount) || amount < 0)) {
          throw isBuyback ? new InvalidBuybackAmountError() : new InvalidSahamAmountError()
        }
        nominal = amounts.nilaiTransaksi
        agioSaham = amounts.agioSaham
      }

      const target = {
        idUserSumber,
        idUserTujuan,
        akunIdSumber:
          data.tipePemindahbukuan === 'saham_ke_saham' || isBuyback ? AkunId.SAHAM50 : AkunId.SIMPANANBERJANGKA,
        akunIdTujuan: isBuyback
          ? AkunId.BANKBSI
          : data.tipePemindahbukuan === 'tabungan_ke_tabungan'
            ? AkunId.SIMPANANBERJANGKA
            : AkunId.SAHAM50,
        tipePemindahbukuan: data.tipePemindahbukuan,
        nominal,
        jumlahSaham,
        hargaPerSaham,
        hargaNominalPerSaham,
        agioSaham,
      }

      await assertActiveAccounts(tx, getRequiredAccountIds(target))
      await assertAvailableBalance(tx, target, balance)

      const tanggalTransaksi = getJakartaDate()
      const kodeTransaksi = await allocateTransactionCode(tx, 'pemindahbukuan', tanggalTransaksi)
      await tx.insert(pemindahbukuan).values({
        ...target,
        kodeTransaksi,
        tanggalTransaksi,
        statusApproved: 'pending',
        keterangan: data.keterangan?.trim() || null,
        createdBy: actorId,
      })
    })
  },

  async deletePemindahbukuan(actorId: number, ids: PemindahbukuanModel.Delete['Body']['ids']) {
    await db.transaction(async (tx) => {
      const access = await getPenggunaAccessCondition(tx, actorId)
      const accessibleUsers =
        access.scope === 'restricted' ? tx.select({ id: user.id }).from(user).where(access.condition) : undefined
      const deleted = await tx
        .delete(pemindahbukuan)
        .where(
          and(
            inArray(pemindahbukuan.id, ids),
            or(
              eq(pemindahbukuan.idUserSumber, actorId),
              eq(pemindahbukuan.createdBy, actorId),
              access.scope === 'all' ? eq(pemindahbukuan.tipePemindahbukuan, 'pembelian_kembali_saham') : undefined,
            ),
            access.scope === 'all' ? undefined : ne(pemindahbukuan.tipePemindahbukuan, 'pembelian_kembali_saham'),
            accessibleUsers ? inArray(pemindahbukuan.idUserSumber, accessibleUsers) : undefined,
            eq(pemindahbukuan.statusApproved, 'pending'),
          ),
        )
        .returning({
          id: pemindahbukuan.id,
        })

      const deletedIds = new Set(deleted.map((item) => item.id))
      const invalidIds = ids.filter((id) => !deletedIds.has(id))
      if (deleted.length === 0 || invalidIds.length > 0) {
        throw new PemindahbukuanNotDeletedError({ ids: invalidIds })
      }
    })
  },

  async approvePemindahbukuan(id: PemindahbukuanModel.ByIdApprovePatch['Params']['id'], adminId: number) {
    await db.transaction(async (tx) => {
      const [target] = await tx.select().from(pemindahbukuan).where(eq(pemindahbukuan.id, id)).for('update')
      if (!target) {
        throw new PemindahbukuanNotFoundError({ id })
      }
      if (target.statusApproved !== 'pending') {
        throw new PemindahbukuanAlreadyProcessedError({ id })
      }

      assertTransferDestination(target)
      const isBuyback = target.tipePemindahbukuan === 'pembelian_kembali_saham'
      if (isBuyback) {
        await assertBuybackAdmin(tx, adminId)
      }
      const userIds = target.idUserTujuan === null ? [target.idUserSumber] : [target.idUserSumber, target.idUserTujuan]
      for (const userId of [...new Set(userIds)].toSorted((a, b) => a - b)) {
        await assertMember(tx, userId)
      }
      const balances = await lockBalances(tx, userIds)
      const source = balances.get(target.idUserSumber)!

      await assertAvailableBalance(tx, target, source, target.id)
      await assertActiveAccounts(tx, getRequiredAccountIds(target))

      if (target.tipePemindahbukuan === 'saham_ke_saham' || isBuyback) {
        await tx
          .update(simpananSaldo)
          .set({
            jumlahSaham: source.jumlahSaham - target.jumlahSaham,
          })
          .where(eq(simpananSaldo.userId, target.idUserSumber))
      } else {
        await tx
          .update(simpananSaldo)
          .set({
            saldoTabungan: source.saldoTabungan - target.nominal,
          })
          .where(eq(simpananSaldo.userId, target.idUserSumber))
      }

      if (target.idUserTujuan !== null) {
        const destination = balances.get(target.idUserTujuan)!
        if (target.tipePemindahbukuan === 'tabungan_ke_tabungan') {
          const nextSaldo = destination.saldoTabungan + target.nominal
          if (!Number.isSafeInteger(nextSaldo)) {
            throw new AmountOverflowError()
          }
          await tx
            .update(simpananSaldo)
            .set({
              saldoTabungan: nextSaldo,
            })
            .where(eq(simpananSaldo.userId, target.idUserTujuan))
        } else {
          const nextJumlahSaham = destination.jumlahSaham + target.jumlahSaham
          if (!Number.isFinite(nextJumlahSaham) || nextJumlahSaham > MAX_JUMLAH_SAHAM) {
            throw new AmountOverflowError()
          }
          await tx
            .update(simpananSaldo)
            .set({
              jumlahSaham: nextJumlahSaham,
            })
            .where(eq(simpananSaldo.userId, target.idUserTujuan))
        }
      }

      const approvedAt = new Date()
      const tanggalJurnal = getJakartaDate(approvedAt)

      const [createdJournal] = await tx
        .insert(jurnal)
        .values({
          kodeTransaksi: target.kodeTransaksi,
          tanggalTransaksi: tanggalJurnal,
          keterangan: target.keterangan,
        })
        .returning({ id: jurnal.id })

      if (!createdJournal) {
        throw new Error('Jurnal gagal dibuat')
      }

      const sahamNominal =
        target.tipePemindahbukuan === 'tabungan_ke_saham' || isBuyback
          ? calculateSahamAmounts(target.jumlahSaham, target.hargaPerSaham, target.hargaNominalPerSaham).nilaiNominal
          : target.nominal
      const nominalTujuan = target.tipePemindahbukuan === 'tabungan_ke_saham' ? sahamNominal : target.nominal
      const details = [
        {
          jurnalId: createdJournal.id,
          akunId: target.akunIdSumber,
          userId: target.idUserSumber,
          debit: isBuyback ? sahamNominal : target.nominal,
          kredit: 0,
        },
        {
          jurnalId: createdJournal.id,
          akunId: target.akunIdTujuan,
          userId: target.idUserTujuan ?? target.idUserSumber,
          debit: 0,
          kredit: nominalTujuan,
        },
      ]

      if ((target.tipePemindahbukuan === 'tabungan_ke_saham' || isBuyback) && target.agioSaham > 0) {
        const isPremium = target.hargaPerSaham > target.hargaNominalPerSaham
        const isDebit = isBuyback ? isPremium : !isPremium
        details.push({
          jurnalId: createdJournal.id,
          akunId: AkunId.AGIOSAHAM,
          userId: target.idUserTujuan ?? target.idUserSumber,
          debit: isDebit ? target.agioSaham : 0,
          kredit: isDebit ? 0 : target.agioSaham,
        })
      }
      await tx.insert(jurnalDetail).values(details)
      await tx
        .update(pemindahbukuan)
        .set({
          statusApproved: 'approved',
          alasanPenolakan: null,
          approvedBy: adminId,
          approvedAt,
        })
        .where(eq(pemindahbukuan.id, id))
    })
  },

  async rejectPemindahbukuan(
    id: PemindahbukuanModel.ByIdRejectPatch['Params']['id'],
    adminId: number,
    reason: PemindahbukuanModel.ByIdRejectPatch['Body']['alasanPenolakan'],
  ) {
    const rejectionReason = reason.trim()
    if (!rejectionReason) {
      throw new InvalidRejectionReasonError()
    }

    await db.transaction(async (tx) => {
      const [target] = await tx
        .select({
          statusApproved: pemindahbukuan.statusApproved,
          tipePemindahbukuan: pemindahbukuan.tipePemindahbukuan,
        })
        .from(pemindahbukuan)
        .where(eq(pemindahbukuan.id, id))
        .for('update')
      if (!target) {
        throw new PemindahbukuanNotFoundError({ id })
      }
      if (target.statusApproved !== 'pending') {
        throw new PemindahbukuanAlreadyProcessedError({ id })
      }

      if (target.tipePemindahbukuan === 'pembelian_kembali_saham') {
        await assertBuybackAdmin(tx, adminId)
      }

      await tx
        .update(pemindahbukuan)
        .set({
          statusApproved: 'rejected',
          alasanPenolakan: rejectionReason,
          approvedBy: adminId,
          approvedAt: new Date(),
        })
        .where(eq(pemindahbukuan.id, id))
    })
  },
}
