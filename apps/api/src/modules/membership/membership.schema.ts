import { z } from 'zod'
import { DurationUnit, MembershipStatus, PlanStatus } from '@forge/shared'

const durationUnitValues = [DurationUnit.Days, DurationUnit.Weeks, DurationUnit.Months] as const
const planStatusValues = [PlanStatus.Active, PlanStatus.Inactive] as const
const membershipStatusValues = [
  MembershipStatus.Pending,
  MembershipStatus.Active,
  MembershipStatus.Expired,
  MembershipStatus.Cancelled,
  MembershipStatus.Frozen,
] as const

export const listPlansQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z.enum(planStatusValues).optional(),
})

export const createPlanSchema = z.object({
  name: z.string().trim().min(2, 'Nama paket minimal 2 karakter.').max(120),
  duration: z.coerce.number().int().min(1).max(3650),
  durationUnit: z.enum(durationUnitValues),
  price: z.coerce.number().min(0, 'Harga tidak boleh negatif.'),
  description: z.string().trim().max(500).optional(),
  status: z.enum(planStatusValues).optional(),
  benefits: z.string().trim().max(1000).optional(),
  sessionsLimit: z.coerce.number().int().min(1).max(10000).optional(),
  freezeEligible: z.boolean().optional(),
})

export const updatePlanSchema = createPlanSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field harus diisi.',
  })

export const listMembershipsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z.enum(membershipStatusValues).optional(),
  memberId: z.string().min(1).optional(),
  planId: z.string().min(1).optional(),
})

export const createMembershipSchema = z.object({
  memberId: z.string().min(1),
  planId: z.string().min(1),
  startDate: z.coerce.date().optional(),
  notes: z.string().trim().max(1000).optional(),
})

export const renewMembershipSchema = z.object({
  planId: z.string().min(1).optional(),
  startDate: z.coerce.date().optional(),
})

export const cancelMembershipSchema = z.object({
  reason: z.string().trim().min(3, 'Alasan pembatalan wajib diisi.').max(500),
})

export const idParamSchema = z.object({
  id: z.string().min(1),
})

export type ListPlansQuery = z.infer<typeof listPlansQuerySchema>
export type CreatePlanInput = z.infer<typeof createPlanSchema>
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>
export type ListMembershipsQuery = z.infer<typeof listMembershipsQuerySchema>
export type CreateMembershipInput = z.infer<typeof createMembershipSchema>
export type RenewMembershipInput = z.infer<typeof renewMembershipSchema>
export type CancelMembershipInput = z.infer<typeof cancelMembershipSchema>
