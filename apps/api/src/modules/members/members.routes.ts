import { Router } from 'express'
import { Role } from '@forge/shared'
import type {
  ApiResponse,
  LinkableMemberUser,
  MemberSummary,
  Paginated,
  TrainerOption,
} from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import {
  assignTrainer,
  createMember,
  exportMembersCsv,
  getMember,
  listLinkableUsers,
  listMembers,
  listTrainerOptions,
  updateMember,
  updateMemberStatus,
} from './members.service'
import {
  assignTrainerSchema,
  createMemberSchema,
  idParamSchema,
  listMembersQuerySchema,
  updateMemberSchema,
  updateMemberStatusSchema,
  type AssignTrainerInput,
  type CreateMemberInput,
  type UpdateMemberInput,
  type UpdateMemberStatusInput,
} from './members.schema'

const router = Router()

router.use(authenticate)

router.get(
  '/trainers',
  authorize(Role.Owner, Role.Admin),
  asyncHandler(async (_req, res) => {
    const trainers = await listTrainerOptions()
    const body: ApiResponse<TrainerOption[]> = { success: true, data: trainers }
    res.json(body)
  }),
)

router.get(
  '/linkable-users',
  authorize(Role.Owner, Role.Admin),
  asyncHandler(async (_req, res) => {
    const users = await listLinkableUsers()
    const body: ApiResponse<LinkableMemberUser[]> = { success: true, data: users }
    res.json(body)
  }),
)

router.get(
  '/export',
  authorize(Role.Owner, Role.Admin, Role.Trainer),
  asyncHandler(async (req, res) => {
    const csv = await exportMembersCsv(req.user!)
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', 'attachment; filename="forge-members.csv"')
    res.send(`\uFEFF${csv}`)
  }),
)

router.get(
  '/',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  asyncHandler(async (req, res) => {
    const query = listMembersQuerySchema.parse(req.query)
    const result = await listMembers(req.user!, query)
    const body: ApiResponse<Paginated<MemberSummary>> = { success: true, data: result }
    res.json(body)
  }),
)

router.post(
  '/',
  authorize(Role.Owner, Role.Admin),
  validate({ body: createMemberSchema }),
  asyncHandler(async (req, res) => {
    const member = await createMember(req.user!, req.body as CreateMemberInput)
    const body: ApiResponse<MemberSummary> = { success: true, data: member }
    res.status(201).json(body)
  }),
)

router.get(
  '/:id',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const member = await getMember(req.user!, req.params.id!)
    const body: ApiResponse<MemberSummary> = { success: true, data: member }
    res.json(body)
  }),
)

router.patch(
  '/:id',
  authorize(Role.Owner, Role.Admin),
  validate({ params: idParamSchema, body: updateMemberSchema }),
  asyncHandler(async (req, res) => {
    const member = await updateMember(req.user!, req.params.id!, req.body as UpdateMemberInput)
    const body: ApiResponse<MemberSummary> = { success: true, data: member }
    res.json(body)
  }),
)

router.patch(
  '/:id/status',
  authorize(Role.Owner, Role.Admin),
  validate({ params: idParamSchema, body: updateMemberStatusSchema }),
  asyncHandler(async (req, res) => {
    const { status } = req.body as UpdateMemberStatusInput
    const member = await updateMemberStatus(req.user!, req.params.id!, status)
    const body: ApiResponse<MemberSummary> = { success: true, data: member }
    res.json(body)
  }),
)

router.patch(
  '/:id/trainer',
  authorize(Role.Owner, Role.Admin),
  validate({ params: idParamSchema, body: assignTrainerSchema }),
  asyncHandler(async (req, res) => {
    const member = await assignTrainer(req.user!, req.params.id!, req.body as AssignTrainerInput)
    const body: ApiResponse<MemberSummary> = { success: true, data: member }
    res.json(body)
  }),
)

export default router
