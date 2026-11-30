import type { ElysiaOpenAPIConfig } from '@elysia/openapi'
import type { Elysia } from 'elysia'

import { openapi } from '@elysia/openapi'
import { problem } from 'elysia'
import { Buffer } from 'node:buffer'
import { timingSafeEqual } from 'node:crypto'
import process from 'node:process'

import { auth } from '#/libs/auth'

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) {
    return false
  }
  return timingSafeEqual(bufA, bufB)
}

const { components, paths: authPaths } = await auth.api.generateOpenAPISchema()
const paths: typeof authPaths = {}

for (const [path, methods] of Object.entries(authPaths)) {
  for (const operation of Object.values(methods)) {
    if (operation) {
      operation.tags = ['Better Auth']
    }
  }
  paths[`/api/auth${path}`] = methods
}

// OpenAPI captures its host app; a separate Elysia instance cannot see sibling routes.
export const OpenApiPlugin = (app: Elysia) =>
  app
    .onBeforeHandle(({ headers, path, set }) => {
      if (path.startsWith('/api/docs')) {
        const username = process.env.DOCS_USERNAME
        const password = process.env.DOCS_PASSWORD

        if (!username || !password) {
          if (process.env.NODE_ENV === 'production') {
            return problem(404, { type: 'NOT_FOUND', code: 'NOT_FOUND', detail: 'Not Found' })
          }
          return
        }

        const authHeader = headers.authorization

        if (authHeader && authHeader.startsWith('Basic ')) {
          const credentials = Buffer.from(authHeader.slice(6), 'base64').toString('utf-8')
          const separatorIndex = credentials.indexOf(':')

          if (separatorIndex !== -1) {
            const reqUser = credentials.slice(0, separatorIndex)
            const reqPass = credentials.slice(separatorIndex + 1)

            if (reqUser && reqPass && safeCompare(reqUser, username) && safeCompare(reqPass, password)) {
              return
            }
          }
        }

        set.headers['www-authenticate'] = 'Basic realm="API Documentation"'
        return problem(401, { type: 'UNAUTHORIZED', code: 'UNAUTHORIZED', detail: 'Unauthorized' })
      }
    })
    .use(
      openapi({
        specPath: '/api/docs/json',
        path: '/api/docs',
        scalar: {
          url: '/api/docs/json',
          defaultHttpClient: { targetKey: 'js', clientKey: 'fetch' },
        },
        documentation: {
          info: {
            title: 'Berkah Amanah Backend Documentation',
            version: '1.0.0',
            description: 'Berkah Amanah Backend API',
          },
          components,
          paths,
        } as ElysiaOpenAPIConfig['documentation'],
      }),
    )
