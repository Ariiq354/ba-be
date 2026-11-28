import type { UnwrapModels } from 'elysia'

import { t } from 'elysia'

import { ErrorSchema, ForbiddenSchema, UnauthorizedSchema, ValidationErrorSchema } from '#/libs/errors'

export const PresignedPost = {
  Body: t.Object({
    dir: t.String({ minLength: 1, maxLength: 64 }),
    filename: t.String({ minLength: 1, maxLength: 255 }),
    filesize: t.Integer({ minimum: 1, maximum: 2_147_483_647 }),
    fileType: t.String({ minLength: 1, maxLength: 100 }),
  }),

  Response: {
    201: t.Object({
      uploadUrl: t.String(),
      key: t.String(),
    }),
    400: ErrorSchema,
    401: UnauthorizedSchema,
    403: ForbiddenSchema,
    422: ValidationErrorSchema,
    429: ErrorSchema,
  },
} as const

export type PresignedPost = UnwrapModels<typeof PresignedPost>
