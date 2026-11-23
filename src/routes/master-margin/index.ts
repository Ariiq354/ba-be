import Elysia, { status } from 'elysia'

import { AuthMacro } from '#/plugins/macro'

import * as MasterMarginModel from './model'
import { MasterMarginService } from './service'

export const MasterMarginRoutes = new Elysia({
  prefix: 'master-margin',
  tags: ['Master Margin'],
})
  .use(AuthMacro)
  .get(
    '/',
    {
      admin: true,
      query: MasterMarginModel.Get.Query,
      response: MasterMarginModel.Get.Response,
    },
    async ({ query }) => MasterMarginService.getPaginatedMargin(query),
  )
  .post(
    '/',
    {
      admin: true,
      body: MasterMarginModel.Post.Body,
      response: MasterMarginModel.Post.Response,
    },
    async ({ body }) => {
      await MasterMarginService.createMargin(body)
      return status(201, { message: 'Success' })
    },
  )
  .patch(
    '/:id',
    {
      admin: true,
      params: MasterMarginModel.ByIdPatch.Params,
      body: MasterMarginModel.ByIdPatch.Body,
      response: MasterMarginModel.ByIdPatch.Response,
    },
    async ({ params, body }) => {
      await MasterMarginService.updateMargin(params.id, body)
      return status(200, { message: 'Success' })
    },
  )
  .delete(
    '/',
    {
      admin: true,
      body: MasterMarginModel.Delete.Body,
      response: MasterMarginModel.Delete.Response,
    },
    async ({ body }) => {
      await MasterMarginService.deleteMargin(body.ids)
      return status(200, { message: 'Success' })
    },
  )
