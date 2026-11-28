import { and, asc, desc, eq, ilike, isNotNull, isNull, like, ne, notExists, or, sql } from 'drizzle-orm'

import { AVATAR_MAX_SIZE } from '#/libs/config'
import { db, escapeLikePattern } from '#/libs/database'
import { user } from '#/libs/database/schema/auth'
import { files } from '#/libs/database/schema/files'
import { kelompok } from '#/libs/database/schema/kelompok'
import { userProfile } from '#/libs/database/schema/users'
import { kecamatan, kelurahan, kota, provinsi } from '#/libs/database/schema/wilayah'
import { getJakartaDate } from '#/libs/date'
import { ItemNotFoundError, logUnhandledError } from '#/libs/errors'
import { deleteFiles, verifyUploadedFile } from '#/libs/file'
import { getPenggunaAccessCondition } from '#/libs/penggunaAccess'
import { isUniqueViolation } from '#/libs/pgcode'

import type * as PenggunaModel from './model'

import {
  DuplicateNikError,
  InvalidProfileImageError,
  InvalidProfileWilayahError,
  KelompokNotFoundError,
  PenggunaAlreadyVerifiedError,
  ProfileImageRequiredError,
} from './errors'

export const PenggunaService = {
  async getPenggunaOptions(actorId: number, query: PenggunaModel.OptionsGet['Query']) {
    const access = await getPenggunaAccessCondition(db, actorId)
    const condition = query.all
      ? and(
          isNotNull(userProfile.noAnggota),
          ne(sql`btrim(${userProfile.noAnggota})`, ''),
          or(eq(user.banned, false), isNull(user.banned)),
        )
      : access.scope === 'all'
        ? undefined
        : access.condition
    const data = await db
      .select({
        id: user.id,
        name: user.name,
        noAnggota: userProfile.noAnggota,
        namaKelompok: kelompok.namaKelompok,
      })
      .from(user)
      .leftJoin(userProfile, eq(userProfile.idUser, user.id))
      .innerJoin(kelompok, eq(kelompok.id, user.idKelompok))
      .where(condition)
      .orderBy(asc(user.name), asc(user.id))

    return { data } satisfies PenggunaModel.OptionsGet['Response'][200]
  },

  async getProfile(penggunaId: number) {
    const [profile] = await db
      .select({
        name: user.name,
        image: user.image,
        noHp: user.noHp,
        nik: userProfile.nik,
        namaBank: userProfile.namaBank,
        noRekening: userProfile.noRekening,
        pemilikRekening: userProfile.pemilikRekening,
        jalan: userProfile.jalan,
        idProvinsi: userProfile.idProvinsi,
        idKabupatenKota: userProfile.idKota,
        idKecamatan: userProfile.idKecamatan,
        idDesaKelurahan: userProfile.idKelurahan,
      })
      .from(user)
      .leftJoin(userProfile, eq(userProfile.idUser, user.id))
      .where(eq(user.id, penggunaId))

    if (!profile) {
      throw new ItemNotFoundError({
        id: penggunaId,
        message: 'Data profil pengguna tidak ditemukan',
      })
    }

    return profile satisfies PenggunaModel.ProfileGet['Response'][200]
  },

  async updateProfile(penggunaId: number, data: PenggunaModel.ProfilePatch['Body']) {
    type ProfileWilayah = Pick<typeof userProfile.$inferSelect, 'idProvinsi' | 'idKota' | 'idKecamatan' | 'idKelurahan'>

    const imageAction = data.imageAction ?? 'keep'

    if (imageAction === 'update') {
      const image = data.image?.trim()
      if (!image) {
        throw new ProfileImageRequiredError()
      }

      if (!image.startsWith('avatar/') || image.includes('..')) {
        throw new InvalidProfileImageError()
      }

      const [pendingFile] = await db
        .select({
          publicId: files.publicId,
          mimeType: files.mimeType,
          size: files.size,
        })
        .from(files)
        .where(and(eq(files.publicId, image), eq(files.status, 'pending'), like(files.publicId, 'avatar/%')))

      if (
        !pendingFile ||
        !(await verifyUploadedFile(pendingFile.publicId, {
          maxSize: AVATAR_MAX_SIZE,
          expectedMimeType: pendingFile.mimeType,
          expectedSize: pendingFile.size,
        }))
      ) {
        throw new InvalidProfileImageError()
      }
    }

    const { oldImageToDelete } = await db.transaction(async (tx) => {
      const [targetPengguna] = await tx
        .select({
          image: user.image,
        })
        .from(user)
        .where(eq(user.id, penggunaId))
        .for('update')

      if (!targetPengguna) {
        throw new ItemNotFoundError({
          id: penggunaId,
          message: 'Data pengguna tidak ditemukan',
        })
      }

      const penggunaData = {
        name: data.name?.trim(),
        noHp: data.noHp.trim(),
        image: undefined as string | undefined,
      }

      let oldImageToDelete: string | null = null

      if (imageAction === 'update') {
        const [pendingImage] = await tx
          .select({
            publicId: files.publicId,
          })
          .from(files)
          .where(
            and(
              eq(files.publicId, data.image!.trim()),
              eq(files.status, 'pending'),
              like(files.publicId, 'avatar/%'),
              notExists(tx.select({ id: user.id }).from(user).where(eq(user.image, files.publicId))),
            ),
          )
          .for('update')

        if (!pendingImage) {
          throw new InvalidProfileImageError()
        }

        await tx
          .update(files)
          .set({
            status: 'success',
          })
          .where(eq(files.publicId, pendingImage.publicId))

        penggunaData.image = pendingImage.publicId

        if (targetPengguna.image && targetPengguna.image !== pendingImage.publicId) {
          oldImageToDelete = targetPengguna.image
        }
      }

      await tx.update(user).set(penggunaData).where(eq(user.id, penggunaId))

      const wilayahUpdates: Partial<ProfileWilayah> = {
        idProvinsi: data.idProvinsi?.trim(),
        idKota: data.idKabupatenKota?.trim(),
        idKecamatan: data.idKecamatan?.trim(),
        idKelurahan: data.idDesaKelurahan?.trim(),
      }

      const trimmedNik = data.nik?.trim()
      const profileData = {
        nik: trimmedNik,
        namaBank: data.namaBank?.trim(),
        noRekening: data.noRekening?.trim(),
        pemilikRekening: data.pemilikRekening?.trim(),
        jalan: data.jalan?.trim(),
        ...wilayahUpdates,
      }

      if (Object.values(profileData).some((value) => value !== undefined)) {
        if (Object.values(wilayahUpdates).some((value) => value !== undefined)) {
          const [currentWilayah] = await tx
            .select({
              idProvinsi: userProfile.idProvinsi,
              idKota: userProfile.idKota,
              idKecamatan: userProfile.idKecamatan,
              idKelurahan: userProfile.idKelurahan,
            })
            .from(userProfile)
            .where(eq(userProfile.idUser, penggunaId))

          const nextWilayah: ProfileWilayah = {
            idProvinsi: currentWilayah?.idProvinsi ?? null,
            idKota: currentWilayah?.idKota ?? null,
            idKecamatan: currentWilayah?.idKecamatan ?? null,
            idKelurahan: currentWilayah?.idKelurahan ?? null,
          }
          const fields = ['idProvinsi', 'idKota', 'idKecamatan', 'idKelurahan'] as const
          let ancestorChanged = false

          for (const field of fields) {
            const value = wilayahUpdates[field]
            if (value !== undefined) {
              ancestorChanged ||= value !== nextWilayah[field]
              nextWilayah[field] = value
            } else if (ancestorChanged) {
              wilayahUpdates[field] = null
              nextWilayah[field] = null
            }
          }

          let hierarchy: Partial<ProfileWilayah> | undefined

          if (nextWilayah.idKelurahan) {
            ;[hierarchy] = await tx
              .select({
                idProvinsi: kota.idProvinsi,
                idKota: kecamatan.idKota,
                idKecamatan: kecamatan.id,
                idKelurahan: kelurahan.id,
              })
              .from(kelurahan)
              .innerJoin(kecamatan, eq(kecamatan.id, kelurahan.idKecamatan))
              .innerJoin(kota, eq(kota.id, kecamatan.idKota))
              .where(eq(kelurahan.id, nextWilayah.idKelurahan))
          } else if (nextWilayah.idKecamatan) {
            ;[hierarchy] = await tx
              .select({
                idProvinsi: kota.idProvinsi,
                idKota: kecamatan.idKota,
                idKecamatan: kecamatan.id,
              })
              .from(kecamatan)
              .innerJoin(kota, eq(kota.id, kecamatan.idKota))
              .where(eq(kecamatan.id, nextWilayah.idKecamatan))
          } else if (nextWilayah.idKota) {
            ;[hierarchy] = await tx
              .select({ idProvinsi: kota.idProvinsi, idKota: kota.id })
              .from(kota)
              .where(eq(kota.id, nextWilayah.idKota))
          } else if (nextWilayah.idProvinsi) {
            ;[hierarchy] = await tx
              .select({ idProvinsi: provinsi.id })
              .from(provinsi)
              .where(eq(provinsi.id, nextWilayah.idProvinsi))
          }

          if (
            fields.some((field) => nextWilayah[field]) &&
            (!hierarchy ||
              fields.some((field) => hierarchy[field] !== undefined && nextWilayah[field] !== hierarchy[field]))
          ) {
            throw new InvalidProfileWilayahError()
          }

          Object.assign(profileData, wilayahUpdates)
        }

        try {
          await tx
            .insert(userProfile)
            .values({
              idUser: penggunaId,
              ...profileData,
            })
            .onConflictDoUpdate({
              target: userProfile.idUser,
              set: profileData,
            })
        } catch (error) {
          if (typeof trimmedNik === 'string' && isUniqueViolation(error)) {
            throw new DuplicateNikError({ nik: trimmedNik })
          }
          throw error
        }
      }

      if (oldImageToDelete) {
        const [otherOwner] = await tx
          .select({ id: user.id })
          .from(user)
          .where(and(eq(user.image, oldImageToDelete), ne(user.id, penggunaId)))
          .limit(1)

        if (otherOwner) {
          oldImageToDelete = null
        } else {
          const [markedFile] = await tx
            .update(files)
            .set({ status: 'pending_delete' })
            .where(and(eq(files.publicId, oldImageToDelete), like(files.publicId, 'avatar/%')))
            .returning({ publicId: files.publicId })
          oldImageToDelete = markedFile?.publicId ?? null
        }
      }

      return {
        oldImageToDelete,
      }
    })

    if (oldImageToDelete) {
      try {
        await deleteFiles([oldImageToDelete])
        await db.delete(files).where(and(eq(files.publicId, oldImageToDelete), eq(files.status, 'pending_delete')))
      } catch (error) {
        logUnhandledError(error)
      }
    }
  },

  async getPaginatedPengguna(query: PenggunaModel.Get['Query']) {
    const conditions = []

    if (query.status === 'pending') {
      conditions.push(
        and(
          or(isNull(userProfile.noAnggota), eq(sql`btrim(${userProfile.noAnggota})`, '')),
          or(isNull(user.role), ne(user.role, 'admin')),
        ),
      )
    } else if (query.status === 'verified') {
      conditions.push(
        or(and(isNotNull(userProfile.noAnggota), ne(sql`btrim(${userProfile.noAnggota})`, '')), eq(user.role, 'admin')),
      )
    }

    if (query.search) {
      const searchPattern = escapeLikePattern(query.search)
      conditions.push(
        or(
          ilike(user.name, searchPattern),
          ilike(user.email, searchPattern),
          ilike(userProfile.noAnggota, searchPattern),
        ),
      )
    }

    const whereCondition = and(...conditions)
    const offset = (query.page - 1) * query.limit
    const needsProfileJoin = Boolean(query.search) || query.status !== 'all'
    const countQuery = needsProfileJoin
      ? db
          .select({ id: user.id })
          .from(user)
          .leftJoin(userProfile, eq(userProfile.idUser, user.id))
          .where(whereCondition)
      : undefined
    const [total, data] = await Promise.all([
      countQuery ? db.$count(countQuery) : db.$count(user, whereCondition),
      db
        .select({
          id: user.id,
          name: user.name,
          image: user.image,
          username: user.username,
          noHp: user.noHp,
          role: user.role,
          banned: user.banned,
          banReason: user.banReason,
          namaKelompok: kelompok.namaKelompok,
          kodeKelompok: kelompok.kodeKelompok,
          noAnggota: userProfile.noAnggota,
          createdAt: user.createdAt,
        })
        .from(user)
        .leftJoin(userProfile, eq(userProfile.idUser, user.id))
        .innerJoin(kelompok, eq(kelompok.id, user.idKelompok))
        .where(whereCondition)
        .orderBy(desc(user.createdAt), desc(user.id))
        .limit(query.limit)
        .offset(offset),
    ])

    return { total, data } satisfies PenggunaModel.Get['Response'][200]
  },

  async verifyPengguna(penggunaId: PenggunaModel.ByIdVerifikasiPatch['Params']['id']) {
    return db.transaction(async (tx) => {
      const [targetPengguna] = await tx
        .select({
          idKelompok: user.idKelompok,
        })
        .from(user)
        .where(eq(user.id, penggunaId))
        .for('update')

      if (!targetPengguna) {
        throw new ItemNotFoundError({
          id: penggunaId,
          message: 'Pengguna tidak ditemukan',
        })
      }

      const [existingProfile] = await tx
        .select({
          noAnggota: userProfile.noAnggota,
        })
        .from(userProfile)
        .where(eq(userProfile.idUser, penggunaId))
        .for('update')

      if (existingProfile?.noAnggota?.trim()) {
        throw new PenggunaAlreadyVerifiedError({
          penggunaId,
        })
      }

      const today = getJakartaDate()
      const period = `${today.slice(5, 7)}${today.slice(2, 4)}`
      const lockKey = `nomor-anggota:${targetPengguna.idKelompok}:${period}`

      await tx.execute(sql`
            select pg_advisory_xact_lock(
              hashtextextended(${lockKey}, 0)
            )
          `)

      const [targetKelompok] = await tx
        .select({
          kodeKelompok: kelompok.kodeKelompok,
        })
        .from(kelompok)
        .where(eq(kelompok.id, targetPengguna.idKelompok))

      if (!targetKelompok) {
        throw new KelompokNotFoundError({
          idKelompok: targetPengguna.idKelompok,
        })
      }

      const prefix = `${targetKelompok.kodeKelompok}-${period}-`
      const escapedPrefix = `${prefix.replace(/[\\%_]/g, '\\$&')}%`
      const suffix = sql`substr(${userProfile.noAnggota}, ${prefix.length + 1})`
      const [sequenceRow] = await tx
        .select({
          maxSequence:
            sql<number>`coalesce(max(case when ${suffix} ~ '^[0-9]+$' then (${suffix})::bigint end), 0)`.mapWith(
              Number,
            ),
        })
        .from(userProfile)
        .where(like(userProfile.noAnggota, escapedPrefix))

      const maxSequence = sequenceRow?.maxSequence ?? 0
      const noAnggota = `${prefix}${String(maxSequence + 1).padStart(4, '0')}`

      await tx
        .update(user)
        .set({
          banned: false,
          banReason: null,
          banExpires: null,
        })
        .where(eq(user.id, penggunaId))

      await tx
        .insert(userProfile)
        .values({
          idUser: penggunaId,
          noAnggota,
        })
        .onConflictDoUpdate({
          target: userProfile.idUser,
          set: {
            noAnggota,
          },
        })

      return {
        noAnggota,
      } satisfies PenggunaModel.ByIdVerifikasiPatch['Response'][200]
    })
  },
}
