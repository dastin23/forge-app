import { z } from 'zod'

const emailSchema = z.string().trim().email().transform((value) => value.toLowerCase())

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.'),
})

export const resetRequestSchema = z.object({
  email: emailSchema,
})

export const resetConfirmSchema = z.object({
  token: z.string().min(20, 'Reset token is invalid.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(72),
})
