import { Router } from 'express'
import { Role } from '@forge/shared'
import type { AnalyticsOverview, ApiResponse } from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { analyticsQuerySchema, type AnalyticsQuery } from './analytics.schema'
import { getAnalyticsOverview } from './analytics.service'

const router = Router()

router.use(authenticate)

router.get(
  '/overview',
  authorize(Role.Owner, Role.Admin),
  asyncHandler(async (req, res) => {
    const query = analyticsQuerySchema.parse(req.query)
    const result = await getAnalyticsOverview(req.user!, query as AnalyticsQuery)
    const body: ApiResponse<AnalyticsOverview> = { success: true, data: result }
    res.json(body)
  }),
)

export default router
