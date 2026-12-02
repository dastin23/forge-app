import { Router } from 'express'
import { Role } from '@forge/shared'
import type { ApiResponse, Paginated, UserSummary } from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import {
  createUser,
  listUsers,
  updateUser,
  updateUserStatus,
} from './users.service'
import {
  createUserSchema,
  idParamSchema,
  listUsersQuerySchema,
  updateStatusSchema,
  updateUserSchema,
  type CreateUserInput,
  type UpdateStatusInput,
  type UpdateUserInput,
} from './users.schema'

const router = Router()

router.use(authenticate, authorize(Role.Owner, Role.Admin))

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = listUsersQuerySchema.parse(req.query)
    const result = await listUsers(query)
    const body: ApiResponse<Paginated<UserSummary>> = { success: true, data: result }
    res.json(body)
  }),
)

router.post(
  '/',
  validate({ body: createUserSchema }),
  asyncHandler(async (req, res) => {
    const user = await createUser(req.user!, req.body as CreateUserInput)
    const body: ApiResponse<UserSummary> = { success: true, data: user }
    res.status(201).json(body)
  }),
)

router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateUserSchema }),
  asyncHandler(async (req, res) => {
    const user = await updateUser(req.user!, req.params.id!, req.body as UpdateUserInput)
    const body: ApiResponse<UserSummary> = { success: true, data: user }
    res.json(body)
  }),
)

router.patch(
  '/:id/status',
  validate({ params: idParamSchema, body: updateStatusSchema }),
  asyncHandler(async (req, res) => {
    const { status } = req.body as UpdateStatusInput
    const user = await updateUserStatus(req.user!, req.params.id!, status)
    const body: ApiResponse<UserSummary> = { success: true, data: user }
    res.json(body)
  }),
)

export default router
