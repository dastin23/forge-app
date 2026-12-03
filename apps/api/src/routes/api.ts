import { Router } from 'express'
import type { ApiResponse } from '@forge/shared'
import { prisma } from '../lib/prisma'
import authRouter from '../modules/auth/auth.routes'
import usersRouter from '../modules/users/users.routes'
import membersRouter from '../modules/members/members.routes'
import membershipRouter from '../modules/membership/membership.routes'
import paymentsRouter from '../modules/payments/payments.routes'
import exercisesRouter from '../modules/exercises/exercises.routes'
import programsRouter from '../modules/programs/programs.routes'
import assignmentsRouter from '../modules/programs/assignments.routes'
import sessionsRouter from '../modules/sessions/sessions.routes'
import progressionRouter from '../modules/progression/progression.routes'
import attendanceRouter from '../modules/attendance/attendance.routes'
import bodyMetricsRouter from '../modules/body-metrics/body-metrics.routes'
import notificationsRouter from '../modules/notifications/notifications.routes'
import dashboardRouter from '../modules/dashboard/dashboard.routes'
import analyticsRouter from '../modules/analytics/analytics.routes'
import settingsRouter from '../modules/settings/settings.routes'

const router = Router()

router.get('/health', (_req, res) => {
  const body: ApiResponse<{ status: string }> = {
    success: true,
    data: { status: 'ok' },
  }

  res.json(body)
})

router.get('/health/db', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    const body: ApiResponse<{ status: string; database: string }> = {
      success: true,
      data: { status: 'ok', database: 'connected' },
    }
    res.json(body)
  } catch (error) {
    const body: ApiResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Database connection failed',
    }
    res.status(503).json(body)
  }
})

router.use('/auth', authRouter)
router.use('/users', usersRouter)
router.use('/members', membersRouter)
router.use('/membership', membershipRouter)
router.use('/payments', paymentsRouter)
router.use('/exercises', exercisesRouter)
router.use('/programs', programsRouter)
router.use('/assignments', assignmentsRouter)
router.use('/sessions', sessionsRouter)
router.use('/progression', progressionRouter)
router.use('/attendance', attendanceRouter)
router.use('/body-metrics', bodyMetricsRouter)
router.use('/notifications', notificationsRouter)
router.use('/dashboard', dashboardRouter)
router.use('/analytics', analyticsRouter)
router.use('/settings', settingsRouter)

export default router

