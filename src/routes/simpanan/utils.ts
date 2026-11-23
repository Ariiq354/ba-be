import { alias } from 'drizzle-orm/pg-core'

import { user } from '#/libs/database/schema/auth'

export const member = alias(user, 'member')
export const creator = alias(user, 'creator')
export const approver = alias(user, 'approver')
