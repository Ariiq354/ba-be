import { Elysia, t } from 'elysia'

import { auth } from './libs/auth'
import { logUnhandledError } from './libs/errors'
import { CorsPlugin } from './plugins/cors'
import { OpenApiPlugin } from './plugins/openapi'
import { Routes } from './routes'

export const app = new Elysia()
  .onError('global', ({ error }) => {
    logUnhandledError(error)
  })
  .get(
    '/health',
    {
      response: {
        200: t.Object({
          status: t.Literal('ok'),
        }),
      },
      detail: {
        hide: true,
      },
    },
    () => ({ status: 'ok' as const }),
  )
  .use(OpenApiPlugin)
  .use(CorsPlugin)
  .use(Routes)
  .mount(auth.handler)

export type App = typeof app
