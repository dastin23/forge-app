import { Router } from 'express'
import { Role } from '@forge/shared'
import type {
  ApiResponse,
  NotificationListResult,
  NotificationSummary,
  NotificationUnreadCount,
} from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { authenticate, authorize } from '../../middleware/auth'
import { validate } from '../../middleware/validate'
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notifications.service'
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
  type ListNotificationsQuery,
} from './notifications.schema'

const router = Router()

router.use(authenticate)

const allRoles = [Role.Owner, Role.Admin, Role.Trainer, Role.Member] as const

router.get(
  '/',
  authorize(...allRoles),
  asyncHandler(async (req, res) => {
    const query = listNotificationsQuerySchema.parse(req.query)
    const result = await listNotifications(req.user!, query as ListNotificationsQuery)
    const body: ApiResponse<NotificationListResult> = { success: true, data: result }
    res.json(body)
  }),
)

router.get(
  '/unread-count',
  authorize(...allRoles),
  asyncHandler(async (req, res) => {
    const result = await getUnreadCount(req.user!)
    const body: ApiResponse<NotificationUnreadCount> = { success: true, data: result }
    res.json(body)
  }),
)

router.post(
  '/read-all',
  authorize(...allRoles),
  asyncHandler(async (req, res) => {
    const result = await markAllNotificationsRead(req.user!)
    const body: ApiResponse<{ updated: number; unreadCount: number }> = {
      success: true,
      data: result,
    }
    res.json(body)
  }),
)

router.patch(
  '/:id/read',
  authorize(...allRoles),
  validate({ params: notificationIdParamSchema }),
  asyncHandler(async (req, res) => {
    const notification = await markNotificationRead(req.user!, req.params.id!)
    const body: ApiResponse<NotificationSummary> = { success: true, data: notification }
    res.json(body)
  }),
)

export default router
