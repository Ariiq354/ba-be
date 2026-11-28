import Elysia from 'elysia'

import { auth } from '#/libs/auth'
import { ForbiddenError, UnauthorizedError } from '#/libs/errors'
import { isUserBanned } from '#/libs/penggunaAccess'

export const AuthMacro = new Elysia({ name: 'AuthMacro' }).macro({
  auth: {
    async derive({ request: { headers } }) {
      const session = await auth.api.getSession({
        headers,
        query: {
          disableCookieCache: true,
        },
      })

      if (!session) {
        return new UnauthorizedError()
      }

      if (isUserBanned(session.user)) {
        return new ForbiddenError()
      }

      return {
        user: {
          ...session.user,
          id: Number(session.user.id),
        },
        session: session.session,
      }
    },
  },
  admin: {
    async derive({ request: { headers } }) {
      const session = await auth.api.getSession({
        headers,
        query: {
          disableCookieCache: true,
        },
      })

      if (!session) {
        return new UnauthorizedError()
      }

      if (isUserBanned(session.user) || session.user.role !== 'admin') {
        return new ForbiddenError()
      }

      return {
        user: {
          ...session.user,
          id: Number(session.user.id),
        },
        session: session.session,
      }
    },
  },
})
