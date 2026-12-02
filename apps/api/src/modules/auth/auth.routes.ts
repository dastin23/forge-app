import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import type { ApiResponse, AuthUser, LoginResult } from '@forge/shared'
import { asyncHandler } from '../../utils/async-handler'
import { validate } from '../../middleware/validate'
import { authenticate } from '../../middleware/auth'
import {
  getCurrentUser,
  login,
  logout,
  requestPasswordReset,
  resetPassword,
} from './auth.service'
import { loginSchema, resetConfirmSchema, resetRequestSchema } from './auth.schema'

const router = Router()

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => {
    const body: ApiResponse = {
      success: false,
      error: 'Too many attempts. Please try again later.',
    }
    res.status(429).json(body)
  },
})

router.post(
  '/login',
  authLimiter,
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as { email: string; password: string }
    const result = await login(email, password)
    const body: ApiResponse<LoginResult> = { success: true, data: result }
    res.json(body)
  }),
)

router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    await logout(req.user!.id)
    const body: ApiResponse = { success: true }
    res.json(body)
  }),
)

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await getCurrentUser(req.user!.id)
    const body: ApiResponse<AuthUser> = { success: true, data: user }
    res.json(body)
  }),
)

router.post(
  '/password-reset/request',
  authLimiter,
  validate({ body: resetRequestSchema }),
  asyncHandler(async (req, res) => {
    const { email } = req.body as { email: string }
    const result = await requestPasswordReset(email)
    const body: ApiResponse<{ token?: string }> = { success: true, data: result }
    res.json(body)
  }),
)

router.post(
  '/password-reset/confirm',
  authLimiter,
  validate({ body: resetConfirmSchema }),
  asyncHandler(async (req, res) => {
    const { token, password } = req.body as { token: string; password: string }
    await resetPassword(token, password)
    const body: ApiResponse = { success: true }
    res.json(body)
  }),
)

export default router
