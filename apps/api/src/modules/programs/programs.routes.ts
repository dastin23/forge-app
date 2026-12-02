import { Router } from 'express'
import { Role } from '@forge/shared'
import type {
  ApiResponse,
  Paginated,
  ProgramVersionDetail,
  WorkoutProgramDetail,
  WorkoutProgramSummary,
} from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import {
  addProgramExercise,
  createProgram,
  createProgramDay,
  deleteProgramDay,
  deleteProgramExercise,
  duplicateProgram,
  getProgram,
  getProgramVersion,
  listPrograms,
  publishProgramVersion,
  reorderProgramDays,
  reorderProgramExercises,
  updateProgram,
  updateProgramDay,
  updateProgramExercise,
} from './programs.service'
import {
  createProgramDaySchema,
  createProgramExerciseSchema,
  createProgramSchema,
  dayParamSchema,
  exerciseParamSchema,
  idParamSchema,
  listProgramsQuerySchema,
  publishVersionSchema,
  reorderSchema,
  updateProgramDaySchema,
  updateProgramExerciseSchema,
  updateProgramSchema,
  versionParamSchema,
  type CreateProgramDayInput,
  type CreateProgramExerciseInput,
  type CreateProgramInput,
  type PublishVersionInput,
  type ReorderInput,
  type UpdateProgramDayInput,
  type UpdateProgramExerciseInput,
  type UpdateProgramInput,
} from './programs.schema'

const router = Router()

router.use(authenticate)

router.get(
  '/',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  asyncHandler(async (req, res) => {
    const query = listProgramsQuerySchema.parse(req.query)
    const result = await listPrograms(query)
    const body: ApiResponse<Paginated<WorkoutProgramSummary>> = {
      success: true,
      data: result,
    }
    res.json(body)
  }),
)

router.post(
  '/',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ body: createProgramSchema }),
  asyncHandler(async (req, res) => {
    const program = await createProgram(req.user!, req.body as CreateProgramInput)
    const body: ApiResponse<WorkoutProgramSummary> = { success: true, data: program }
    res.status(201).json(body)
  }),
)

router.get(
  '/:id',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const program = await getProgram(req.params.id!)
    const body: ApiResponse<WorkoutProgramDetail> = { success: true, data: program }
    res.json(body)
  }),
)

router.patch(
  '/:id',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: idParamSchema, body: updateProgramSchema }),
  asyncHandler(async (req, res) => {
    const program = await updateProgram(req.user!, req.params.id!, req.body as UpdateProgramInput)
    const body: ApiResponse<WorkoutProgramDetail> = { success: true, data: program }
    res.json(body)
  }),
)

router.post(
  '/:id/duplicate',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const program = await duplicateProgram(req.user!, req.params.id!)
    const body: ApiResponse<WorkoutProgramSummary> = { success: true, data: program }
    res.status(201).json(body)
  }),
)

router.post(
  '/:id/versions',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: idParamSchema, body: publishVersionSchema }),
  asyncHandler(async (req, res) => {
    const version = await publishProgramVersion(
      req.user!,
      req.params.id!,
      req.body as PublishVersionInput,
    )
    const body: ApiResponse<ProgramVersionDetail> = { success: true, data: version }
    res.status(201).json(body)
  }),
)

router.get(
  '/:id/versions/:versionId',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: versionParamSchema }),
  asyncHandler(async (req, res) => {
    const version = await getProgramVersion(req.params.id!, req.params.versionId!)
    const body: ApiResponse<ProgramVersionDetail> = { success: true, data: version }
    res.json(body)
  }),
)

router.post(
  '/:id/days',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: idParamSchema, body: createProgramDaySchema }),
  asyncHandler(async (req, res) => {
    const program = await createProgramDay(
      req.user!,
      req.params.id!,
      req.body as CreateProgramDayInput,
    )
    const body: ApiResponse<WorkoutProgramDetail> = { success: true, data: program }
    res.status(201).json(body)
  }),
)

router.post(
  '/:id/days/reorder',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: idParamSchema, body: reorderSchema }),
  asyncHandler(async (req, res) => {
    const program = await reorderProgramDays(
      req.user!,
      req.params.id!,
      req.body as ReorderInput,
    )
    const body: ApiResponse<WorkoutProgramDetail> = { success: true, data: program }
    res.json(body)
  }),
)

router.patch(
  '/:id/days/:dayId',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: dayParamSchema, body: updateProgramDaySchema }),
  asyncHandler(async (req, res) => {
    const program = await updateProgramDay(
      req.user!,
      req.params.id!,
      req.params.dayId!,
      req.body as UpdateProgramDayInput,
    )
    const body: ApiResponse<WorkoutProgramDetail> = { success: true, data: program }
    res.json(body)
  }),
)

router.delete(
  '/:id/days/:dayId',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: dayParamSchema }),
  asyncHandler(async (req, res) => {
    const program = await deleteProgramDay(req.user!, req.params.id!, req.params.dayId!)
    const body: ApiResponse<WorkoutProgramDetail> = { success: true, data: program }
    res.json(body)
  }),
)

router.post(
  '/:id/days/:dayId/exercises',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: dayParamSchema, body: createProgramExerciseSchema }),
  asyncHandler(async (req, res) => {
    const program = await addProgramExercise(
      req.user!,
      req.params.id!,
      req.params.dayId!,
      req.body as CreateProgramExerciseInput,
    )
    const body: ApiResponse<WorkoutProgramDetail> = { success: true, data: program }
    res.status(201).json(body)
  }),
)

router.post(
  '/:id/days/:dayId/exercises/reorder',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: dayParamSchema, body: reorderSchema }),
  asyncHandler(async (req, res) => {
    const program = await reorderProgramExercises(
      req.user!,
      req.params.id!,
      req.params.dayId!,
      req.body as ReorderInput,
    )
    const body: ApiResponse<WorkoutProgramDetail> = { success: true, data: program }
    res.json(body)
  }),
)

router.patch(
  '/:id/days/:dayId/exercises/:exerciseRowId',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: exerciseParamSchema, body: updateProgramExerciseSchema }),
  asyncHandler(async (req, res) => {
    const program = await updateProgramExercise(
      req.user!,
      req.params.id!,
      req.params.dayId!,
      req.params.exerciseRowId!,
      req.body as UpdateProgramExerciseInput,
    )
    const body: ApiResponse<WorkoutProgramDetail> = { success: true, data: program }
    res.json(body)
  }),
)

router.delete(
  '/:id/days/:dayId/exercises/:exerciseRowId',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: exerciseParamSchema }),
  asyncHandler(async (req, res) => {
    const program = await deleteProgramExercise(
      req.user!,
      req.params.id!,
      req.params.dayId!,
      req.params.exerciseRowId!,
    )
    const body: ApiResponse<WorkoutProgramDetail> = { success: true, data: program }
    res.json(body)
  }),
)

export default router
