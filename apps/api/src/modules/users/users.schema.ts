import { z } from 'zod'
import { Role, UserAccountStatus } from '@forge/shared'

const roleValues = [Role.Owner, Role.Admin, Role.Trainer, Role.Member] as const
const statusValues = [UserAccountStatus.Active, UserAccountStatus.Inactive] as const

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  role: z.enum(roleValues).optional(),
  status: z.enum(statusValues).optional(),
})

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(72),
  role: z.enum(roleValues),
})

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().transform((value) => value.toLowerCase()).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(72).optional(),
    role: z.enum(roleValues).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field is required.',
  })

export const updateStatusSchema = z.object({
  status: z.enum(statusValues),
})

export const idParamSchema = z.object({
  id: z.string().min(1),
})

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>
export type CreateUserInput = z.infer<typeof createUserSchema>
export type UpdateUserInput = z.infer<typeof updateUserSchema>
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>
