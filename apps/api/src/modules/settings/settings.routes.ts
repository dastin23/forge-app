import { Router } from 'express'
import { Role } from '@forge/shared'
import type { ApiResponse, GymSettings } from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import { readGymSettings, updateGymSettings } from './settings.service'
import {
  updateGymSettingsSchema,
  type UpdateGymSettingsSchemaInput,
} from './settings.schema'

const router = Router()

router.use(authenticate, authorize(Role.Owner, Role.Admin))

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const settings = await readGymSettings()
    const body: ApiResponse<GymSettings> = { success: true, data: settings }
    res.json(body)
  }),
)

router.patch(
  '/',
  validate({ body: updateGymSettingsSchema }),
  asyncHandler(async (req, res) => {
    const settings = await updateGymSettings(
      req.user!,
      req.body as UpdateGymSettingsSchemaInput,
    )
    const body: ApiResponse<GymSettings> = { success: true, data: settings }
    res.json(body)
  }),
)

export default router
