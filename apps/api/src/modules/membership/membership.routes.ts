import { Router } from 'express'
import { Role } from '@forge/shared'
import type {
  ApiResponse,
  MembershipPlanSummary,
  MembershipSummary,
  Paginated,
} from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import {
  cancelMembership,
  createMembership,
  createPlan,
  getMembership,
  listMemberships,
  listPlans,
  renewMembership,
  updatePlan,
} from './membership.service'
import {
  cancelMembershipSchema,
  createMembershipSchema,
  createPlanSchema,
  idParamSchema,
  listMembershipsQuerySchema,
  listPlansQuerySchema,
  renewMembershipSchema,
  updatePlanSchema,
  type CancelMembershipInput,
  type CreateMembershipInput,
  type CreatePlanInput,
  type RenewMembershipInput,
  type UpdatePlanInput,
} from './membership.schema'

const router = Router()

router.use(authenticate)

// Membership packages. All authenticated roles can view; only Owner/Admin can change.
router.get(
  '/plans',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  asyncHandler(async (req, res) => {
    const query = listPlansQuerySchema.parse(req.query)
    const result = await listPlans(query)
    const body: ApiResponse<Paginated<MembershipPlanSummary>> = { success: true, data: result }
    res.json(body)
  }),
)

router.post(
  '/plans',
  authorize(Role.Owner, Role.Admin),
  validate({ body: createPlanSchema }),
  asyncHandler(async (req, res) => {
    const plan = await createPlan(req.user!, req.body as CreatePlanInput)
    const body: ApiResponse<MembershipPlanSummary> = { success: true, data: plan }
    res.status(201).json(body)
  }),
)

router.patch(
  '/plans/:id',
  authorize(Role.Owner, Role.Admin),
  validate({ params: idParamSchema, body: updatePlanSchema }),
  asyncHandler(async (req, res) => {
    const plan = await updatePlan(req.user!, req.params.id!, req.body as UpdatePlanInput)
    const body: ApiResponse<MembershipPlanSummary> = { success: true, data: plan }
    res.json(body)
  }),
)

// Membership records.
router.get(
  '/',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  asyncHandler(async (req, res) => {
    const query = listMembershipsQuerySchema.parse(req.query)
    const result = await listMemberships(req.user!, query)
    const body: ApiResponse<Paginated<MembershipSummary>> = { success: true, data: result }
    res.json(body)
  }),
)

router.post(
  '/',
  authorize(Role.Owner, Role.Admin),
  validate({ body: createMembershipSchema }),
  asyncHandler(async (req, res) => {
    const membership = await createMembership(req.user!, req.body as CreateMembershipInput)
    const body: ApiResponse<MembershipSummary> = { success: true, data: membership }
    res.status(201).json(body)
  }),
)

router.get(
  '/:id',
  authorize(Role.Owner, Role.Admin, Role.Trainer, Role.Member),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const membership = await getMembership(req.user!, req.params.id!)
    const body: ApiResponse<MembershipSummary> = { success: true, data: membership }
    res.json(body)
  }),
)

router.post(
  '/:id/renew',
  authorize(Role.Owner, Role.Admin),
  validate({ params: idParamSchema, body: renewMembershipSchema }),
  asyncHandler(async (req, res) => {
    const membership = await renewMembership(
      req.user!,
      req.params.id!,
      req.body as RenewMembershipInput,
    )
    const body: ApiResponse<MembershipSummary> = { success: true, data: membership }
    res.status(201).json(body)
  }),
)

router.patch(
  '/:id/cancel',
  authorize(Role.Owner, Role.Admin),
  validate({ params: idParamSchema, body: cancelMembershipSchema }),
  asyncHandler(async (req, res) => {
    const membership = await cancelMembership(
      req.user!,
      req.params.id!,
      req.body as CancelMembershipInput,
    )
    const body: ApiResponse<MembershipSummary> = { success: true, data: membership }
    res.json(body)
  }),
)

export default router
