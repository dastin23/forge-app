import { Router } from 'express'
import { Role } from '@forge/shared'
import type { ApiResponse, DashboardResult } from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { dashboardQuerySchema, type DashboardQuery } from './dashboard.schema'
import { getDashboard } from './dashboard.service'

const router = Router()

router.use(authenticate)

router.get(
  '/',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  asyncHandler(async (req, res) => {
    const query = dashboardQuerySchema.parse(req.query)
    const result = await getDashboard(req.user!, query as DashboardQuery)
    const body: ApiResponse<DashboardResult> = { success: true, data: result }
    res.json(body)
  }),
)

export default router
