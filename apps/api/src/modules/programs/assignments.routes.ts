import { Router } from 'express'
import { Role } from '@forge/shared'
import type {
  ApiResponse,
  Paginated,
  ProgramAssignmentDetail,
  ProgramAssignmentSummary,
} from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import {
  createAssignment,
  getAssignment,
  listAssignments,
  updateAssignment,
} from './programs.service'
import {
  createAssignmentSchema,
  idParamSchema,
  listAssignmentsQuerySchema,
  updateAssignmentSchema,
  type CreateAssignmentInput,
  type UpdateAssignmentInput,
} from './programs.schema'

const router = Router()

router.use(authenticate)

router.get(
  '/',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  asyncHandler(async (req, res) => {
    const query = listAssignmentsQuerySchema.parse(req.query)
    const result = await listAssignments(req.user!, query)
    const body: ApiResponse<Paginated<ProgramAssignmentSummary>> = {
      success: true,
      data: result,
    }
    res.json(body)
  }),
)

router.post(
  '/',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ body: createAssignmentSchema }),
  asyncHandler(async (req, res) => {
    const assignment = await createAssignment(
      req.user!,
      req.body as CreateAssignmentInput,
    )
    const body: ApiResponse<ProgramAssignmentDetail> = {
      success: true,
      data: assignment,
    }
    res.status(201).json(body)
  }),
)

router.get(
  '/:id',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const assignment = await getAssignment(req.user!, req.params.id!)
    const body: ApiResponse<ProgramAssignmentDetail> = {
      success: true,
      data: assignment,
    }
    res.json(body)
  }),
)

router.patch(
  '/:id',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  validate({ params: idParamSchema, body: updateAssignmentSchema }),
  asyncHandler(async (req, res) => {
    const assignment = await updateAssignment(
      req.user!,
      req.params.id!,
      req.body as UpdateAssignmentInput,
    )
    const body: ApiResponse<ProgramAssignmentDetail> = {
      success: true,
      data: assignment,
    }
    res.json(body)
  }),
)

export default router
