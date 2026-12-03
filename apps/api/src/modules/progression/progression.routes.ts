import { Router } from 'express'
import { Role } from '@forge/shared'
import type {
  ApiResponse,
  ExerciseProgressionDetail,
  ProgressionSummary,
} from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import { getExerciseProgression, getProgressionSummary } from './progression.service'
import {
  exerciseProgressionQuerySchema,
  progressionExerciseParamSchema,
  progressionSummaryQuerySchema,
  type ExerciseProgressionQuery,
  type ProgressionSummaryQuery,
} from './progression.schema'

const router = Router()

router.use(authenticate)

const allRoles = [Role.Owner, Role.Admin, Role.Trainer, Role.Member] as const

router.get(
  '/summary',
  authorize(...allRoles),
  asyncHandler(async (req, res) => {
    const query = progressionSummaryQuerySchema.parse(req.query)
    const summary = await getProgressionSummary(req.user!, query as ProgressionSummaryQuery)
    const body: ApiResponse<ProgressionSummary> = { success: true, data: summary }
    res.json(body)
  }),
)

router.get(
  '/exercises/:exerciseId',
  authorize(...allRoles),
  validate({ params: progressionExerciseParamSchema }),
  asyncHandler(async (req, res) => {
    const query = exerciseProgressionQuerySchema.parse(req.query)
    const detail = await getExerciseProgression(
      req.user!,
      req.params.exerciseId!,
      query as ExerciseProgressionQuery,
    )
    const body: ApiResponse<ExerciseProgressionDetail> = { success: true, data: detail }
    res.json(body)
  }),
)

export default router
