import { Router } from 'express'
import { Role } from '@forge/shared'
import type {
  ApiResponse,
  AttendanceListResult,
  AttendanceQrToken,
  AttendanceSummary,
  SelfCheckInInput,
} from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import {
  createAttendance,
  generateAttendanceQrToken,
  getAttendance,
  listAttendance,
  selfCheckIn,
  updateAttendance,
} from './attendance.service'
import {
  createAttendanceSchema,
  idParamSchema,
  listAttendanceQuerySchema,
  selfCheckInSchema,
  updateAttendanceSchema,
  type CreateAttendanceInput,
  type ListAttendanceQuery,
  type UpdateAttendanceInput,
} from './attendance.schema'

const router = Router()

router.use(authenticate)

router.get(
  '/',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  asyncHandler(async (req, res) => {
    const query = listAttendanceQuerySchema.parse(req.query)
    const result = await listAttendance(req.user!, query as ListAttendanceQuery)
    const body: ApiResponse<AttendanceListResult> = { success: true, data: result }
    res.json(body)
  }),
)

router.post(
  '/',
  authorize(Role.Owner, Role.Admin),
  validate({ body: createAttendanceSchema }),
  asyncHandler(async (req, res) => {
    const attendance = await createAttendance(
      req.user!,
      req.body as CreateAttendanceInput,
    )
    const body: ApiResponse<AttendanceSummary> = { success: true, data: attendance }
    res.status(201).json(body)
  }),
)

router.get(
  '/qr-token',
  authorize(Role.Owner, Role.Admin),
  asyncHandler(async (req, res) => {
    const qr = await generateAttendanceQrToken()
    const body: ApiResponse<AttendanceQrToken> = { success: true, data: qr }
    res.json(body)
  }),
)

router.post(
  '/self-check-in',
  authorize(Role.Member),
  validate({ body: selfCheckInSchema }),
  asyncHandler(async (req, res) => {
    const attendance = await selfCheckIn(req.user!, req.body as SelfCheckInInput)
    const body: ApiResponse<AttendanceSummary> = { success: true, data: attendance }
    res.status(201).json(body)
  }),
)

router.get(
  '/:id',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const attendance = await getAttendance(req.user!, req.params.id!)
    const body: ApiResponse<AttendanceSummary> = { success: true, data: attendance }
    res.json(body)
  }),
)

router.patch(
  '/:id',
  authorize(Role.Owner, Role.Admin),
  validate({ params: idParamSchema, body: updateAttendanceSchema }),
  asyncHandler(async (req, res) => {
    const attendance = await updateAttendance(
      req.user!,
      req.params.id!,
      req.body as UpdateAttendanceInput,
    )
    const body: ApiResponse<AttendanceSummary> = { success: true, data: attendance }
    res.json(body)
  }),
)

export default router
