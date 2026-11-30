import Elysia from 'elysia'

import { getFreshSession } from '#/libs/auth'
import { ForbiddenError, UnauthorizedError } from '#/libs/errors'
import { isUserBanned } from '#/libs/penggunaAccess'

async function resolveSession(headers: Headers, adminOnly = false) {
  const session = await getFreshSession(headers)

  if (!session) {
    return new UnauthorizedError()
  }

  if (isUserBanned(session.user) || (adminOnly && session.user.role !== 'admin')) {
    return new ForbiddenError()
  }

  return {
    user: {
      ...session.user,
      id: Number(session.user.id),
    },
    session: session.session,
  }
}

export const AuthMacro = new Elysia({ name: 'AuthMacro' }).macro({
  auth: {
    async derive({ request }) {
      return resolveSession(request.headers)
    },
  },
  admin: {
    async derive({ request }) {
      return resolveSession(request.headers, true)
    },
  },
})
