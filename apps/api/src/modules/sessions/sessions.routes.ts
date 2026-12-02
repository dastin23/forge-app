import { Router } from 'express'
import { Role } from '@forge/shared'
import type {
  ApiResponse,
  Paginated,
  SetLogDetail,
  WorkoutSessionDetail,
  WorkoutSessionSummary,
} from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import {
  getSession,
  listSessions,
  startSession,
  updateExerciseLog,
  updateSession,
  upsertSetLog,
} from './sessions.service'
import {
  exerciseLogParamSchema,
  listSessionsQuerySchema,
  sessionParamSchema,
  setLogParamSchema,
  startSessionSchema,
  updateExerciseLogSchema,
  updateSessionSchema,
  upsertSetLogSchema,
  type ListSessionsQuery,
  type StartSessionInput,
  type UpdateExerciseLogInput,
  type UpdateSessionInput,
  type UpsertSetLogInput,
} from './sessions.schema'

const router = Router()

router.use(authenticate)

const allRoles = [Role.Owner, Role.Admin, Role.Trainer, Role.Member] as const

router.get(
  '/',
  authorize(...allRoles),
  asyncHandler(async (req, res) => {
    const query = listSessionsQuerySchema.parse(req.query)
    const result = await listSessions(req.user!, query as ListSessionsQuery)
    const body: ApiResponse<Paginated<WorkoutSessionSummary>> = {
      success: true,
      data: result,
    }
    res.json(body)
  }),
)

router.post(
  '/',
  authorize(...allRoles),
  validate({ body: startSessionSchema }),
  asyncHandler(async (req, res) => {
    const session = await startSession(req.user!, req.body as StartSessionInput)
    const body: ApiResponse<WorkoutSessionDetail> = { success: true, data: session }
    res.status(201).json(body)
  }),
)

router.get(
  '/:id',
  authorize(...allRoles),
  validate({ params: sessionParamSchema }),
  asyncHandler(async (req, res) => {
    const session = await getSession(req.user!, req.params.id!)
    const body: ApiResponse<WorkoutSessionDetail> = { success: true, data: session }
    res.json(body)
  }),
)

router.patch(
  '/:id',
  authorize(...allRoles),
  validate({ params: sessionParamSchema, body: updateSessionSchema }),
  asyncHandler(async (req, res) => {
    const session = await updateSession(
      req.user!,
      req.params.id!,
      req.body as UpdateSessionInput,
    )
    const body: ApiResponse<WorkoutSessionDetail> = { success: true, data: session }
    res.json(body)
  }),
)

router.patch(
  '/:id/exercises/:exerciseLogId',
  authorize(...allRoles),
  validate({ params: exerciseLogParamSchema, body: updateExerciseLogSchema }),
  asyncHandler(async (req, res) => {
    const session = await updateExerciseLog(
      req.user!,
      req.params.id!,
      req.params.exerciseLogId!,
      req.body as UpdateExerciseLogInput,
    )
    const body: ApiResponse<WorkoutSessionDetail> = { success: true, data: session }
    res.json(body)
  }),
)

router.put(
  '/:id/exercises/:exerciseLogId/sets/:setNumber',
  authorize(...allRoles),
  validate({ params: setLogParamSchema, body: upsertSetLogSchema }),
  asyncHandler(async (req, res) => {
    const set = await upsertSetLog(
      req.user!,
      req.params.id!,
      req.params.exerciseLogId!,
      Number(req.params.setNumber),
      req.body as UpsertSetLogInput,
    )
    const body: ApiResponse<SetLogDetail> = { success: true, data: set }
    res.json(body)
  }),
)

export default router
