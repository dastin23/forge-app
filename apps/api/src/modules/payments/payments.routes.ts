import { Router } from 'express'
import { Role } from '@forge/shared'
import type { ApiResponse, Paginated, PaymentSummary } from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import { createPayment, getPayment, listPayments, updatePaymentStatus } from './payments.service'
import {
  createPaymentSchema,
  idParamSchema,
  listPaymentsQuerySchema,
  updatePaymentStatusSchema,
  type CreatePaymentInput,
  type UpdatePaymentStatusInput,
} from './payments.schema'

const router = Router()

router.use(authenticate)

router.get(
  '/',
  authorize(Role.Owner, Role.Admin, Role.Member),
  asyncHandler(async (req, res) => {
    const query = listPaymentsQuerySchema.parse(req.query)
    const result = await listPayments(req.user!, query)
    const body: ApiResponse<Paginated<PaymentSummary>> = { success: true, data: result }
    res.json(body)
  }),
)

router.post(
  '/',
  authorize(Role.Owner, Role.Admin),
  validate({ body: createPaymentSchema }),
  asyncHandler(async (req, res) => {
    const payment = await createPayment(req.user!, req.body as CreatePaymentInput)
    const body: ApiResponse<PaymentSummary> = { success: true, data: payment }
    res.status(201).json(body)
  }),
)

router.get(
  '/:id',
  authorize(Role.Owner, Role.Admin, Role.Member),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const payment = await getPayment(req.user!, req.params.id!)
    const body: ApiResponse<PaymentSummary> = { success: true, data: payment }
    res.json(body)
  }),
)

router.patch(
  '/:id/status',
  authorize(Role.Owner, Role.Admin),
  validate({ params: idParamSchema, body: updatePaymentStatusSchema }),
  asyncHandler(async (req, res) => {
    const payment = await updatePaymentStatus(
      req.user!,
      req.params.id!,
      req.body as UpdatePaymentStatusInput,
    )
    const body: ApiResponse<PaymentSummary> = { success: true, data: payment }
    res.json(body)
  }),
)

export default router
