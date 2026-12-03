import { Router } from 'express'
import { Role } from '@forge/shared'
import type {
  ApiResponse,
  BodyMetricListResult,
  BodyMetricSummary,
  BodyMetricTrendResult,
} from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import {
  createBodyMetric,
  getBodyMetric,
  getBodyMetricTrend,
  listBodyMetrics,
  updateBodyMetric,
} from './body-metrics.service'
import {
  bodyMetricTrendQuerySchema,
  createBodyMetricSchema,
  idParamSchema,
  listBodyMetricsQuerySchema,
  updateBodyMetricSchema,
  type BodyMetricTrendQuery,
  type CreateBodyMetricInput,
  type ListBodyMetricsQuery,
  type UpdateBodyMetricInput,
} from './body-metrics.schema'

const router = Router()

router.use(authenticate)

const allRoles = [Role.Owner, Role.Admin, Role.Trainer, Role.Member] as const
const writeRoles = [Role.Owner, Role.Admin, Role.Trainer] as const

router.get(
  '/',
  authorize(...allRoles),
  asyncHandler(async (req, res) => {
    const query = listBodyMetricsQuerySchema.parse(req.query)
    const result = await listBodyMetrics(req.user!, query as ListBodyMetricsQuery)
    const body: ApiResponse<BodyMetricListResult> = { success: true, data: result }
    res.json(body)
  }),
)

router.get(
  '/trend',
  authorize(...allRoles),
  asyncHandler(async (req, res) => {
    const query = bodyMetricTrendQuerySchema.parse(req.query)
    const result = await getBodyMetricTrend(req.user!, query as BodyMetricTrendQuery)
    const body: ApiResponse<BodyMetricTrendResult> = { success: true, data: result }
    res.json(body)
  }),
)

router.post(
  '/',
  authorize(...writeRoles),
  validate({ body: createBodyMetricSchema }),
  asyncHandler(async (req, res) => {
    const metric = await createBodyMetric(req.user!, req.body as CreateBodyMetricInput)
    const body: ApiResponse<BodyMetricSummary> = { success: true, data: metric }
    res.status(201).json(body)
  }),
)

router.get(
  '/:id',
  authorize(...allRoles),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const metric = await getBodyMetric(req.user!, req.params.id!)
    const body: ApiResponse<BodyMetricSummary> = { success: true, data: metric }
    res.json(body)
  }),
)

router.patch(
  '/:id',
  authorize(...writeRoles),
  validate({ params: idParamSchema, body: updateBodyMetricSchema }),
  asyncHandler(async (req, res) => {
    const metric = await updateBodyMetric(
      req.user!,
      req.params.id!,
      req.body as UpdateBodyMetricInput,
    )
    const body: ApiResponse<BodyMetricSummary> = { success: true, data: metric }
    res.json(body)
  }),
)

export default router
