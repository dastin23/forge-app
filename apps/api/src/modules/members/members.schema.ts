import { z } from 'zod'
import { MemberGender, MemberStatus } from '@forge/shared'

const statusValues = [
  MemberStatus.Active,
  MemberStatus.Inactive,
  MemberStatus.Suspended,
  MemberStatus.Archived,
] as const

const genderValues = [MemberGender.Male, MemberGender.Female, MemberGender.Other] as const

const optionalEmail = z
  .string()
  .trim()
  .email()
  .optional()
  .or(z.literal('').transform(() => undefined))

const optionalDate = z.coerce.date().optional()

export const listMembersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z.enum(statusValues).optional(),
  trainerId: z.string().min(1).optional(),
})

export const createMemberSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(120),
  email: optionalEmail,
  phone: z.string().trim().min(6, 'Nomor telepon minimal 6 karakter.').max(30),
  gender: z.enum(genderValues).optional(),
  birthDate: optionalDate,
  address: z.string().trim().max(500).optional(),
  photoUrl: z.string().trim().url().optional(),
  joinDate: optionalDate,
  status: z.enum(statusValues).optional(),
  emergencyContact: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(1000).optional(),
  assignedTrainerId: z.string().min(1).optional(),
  userId: z.string().min(1).optional(),
})

export const updateMemberSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    email: optionalEmail,
    phone: z.string().trim().min(6).max(30).optional(),
    gender: z.enum(genderValues).optional(),
    birthDate: optionalDate,
    address: z.string().trim().max(500).optional(),
    photoUrl: z.string().trim().url().optional(),
    joinDate: optionalDate,
    status: z.enum(statusValues).optional(),
    emergencyContact: z.string().trim().max(200).optional(),
    notes: z.string().trim().max(1000).optional(),
    assignedTrainerId: z.string().min(1).optional(),
    userId: z.string().min(1).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field harus diisi.',
  })

export const updateMemberStatusSchema = z.object({
  status: z.enum(statusValues),
})

export const assignTrainerSchema = z.object({
  trainerId: z.string().min(1).nullable(),
})

export const idParamSchema = z.object({
  id: z.string().min(1),
})

export type ListMembersQuery = z.infer<typeof listMembersQuerySchema>
export type CreateMemberInput = z.infer<typeof createMemberSchema>
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>
export type UpdateMemberStatusInput = z.infer<typeof updateMemberStatusSchema>
export type AssignTrainerInput = z.infer<typeof assignTrainerSchema>
