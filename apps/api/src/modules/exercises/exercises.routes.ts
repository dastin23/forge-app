import { Router } from 'express'
import { Role } from '@forge/shared'
import type { ApiResponse, ExerciseSummary, Paginated } from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import {
  createExercise,
  duplicateExercise,
  getExercise,
  listExercises,
  updateExercise,
  updateExerciseStatus,
} from './exercises.service'
import {
  createExerciseSchema,
  duplicateExerciseSchema,
  idParamSchema,
  listExercisesQuerySchema,
  updateExerciseSchema,
  updateExerciseStatusSchema,
  type CreateExerciseInput,
  type DuplicateExerciseInput,
  type UpdateExerciseInput,
} from './exercises.schema'

const router = Router()

router.use(authenticate)

router.get(
  '/',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  asyncHandler(async (req, res) => {
    const query = listExercisesQuerySchema.parse(req.query)
    const result = await listExercises(query)
    const body: ApiResponse<Paginated<ExerciseSummary>> = { success: true, data: result }
    res.json(body)
  }),
)

router.post(
  '/',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ body: createExerciseSchema }),
  asyncHandler(async (req, res) => {
    const exercise = await createExercise(req.user!, req.body as CreateExerciseInput)
    const body: ApiResponse<ExerciseSummary> = { success: true, data: exercise }
    res.status(201).json(body)
  }),
)

router.get(
  '/:id',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const exercise = await getExercise(req.params.id!)
    const body: ApiResponse<ExerciseSummary> = { success: true, data: exercise }
    res.json(body)
  }),
)

router.patch(
  '/:id',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: idParamSchema, body: updateExerciseSchema }),
  asyncHandler(async (req, res) => {
    const exercise = await updateExercise(
      req.user!,
      req.params.id!,
      req.body as UpdateExerciseInput,
    )
    const body: ApiResponse<ExerciseSummary> = { success: true, data: exercise }
    res.json(body)
  }),
)

router.patch(
  '/:id/status',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: idParamSchema, body: updateExerciseStatusSchema }),
  asyncHandler(async (req, res) => {
    const { status } = req.body as { status: ExerciseSummary['status'] }
    const exercise = await updateExerciseStatus(req.user!, req.params.id!, status)
    const body: ApiResponse<ExerciseSummary> = { success: true, data: exercise }
    res.json(body)
  }),
)

router.post(
  '/:id/duplicate',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: idParamSchema, body: duplicateExerciseSchema }),
  asyncHandler(async (req, res) => {
    const exercise = await duplicateExercise(
      req.user!,
      req.params.id!,
      req.body as DuplicateExerciseInput,
    )
    const body: ApiResponse<ExerciseSummary> = { success: true, data: exercise }
    res.status(201).json(body)
  }),
)

export default router
