import { z } from 'zod'
import { AttendanceMethod, AttendanceStatus } from '@forge/shared'

const methodValues = [
  AttendanceMethod.Manual,
  AttendanceMethod.Qr,
  AttendanceMethod.Self,
] as const
const statusValues = [AttendanceStatus.CheckedIn, AttendanceStatus.CheckedOut] as const

const dateOnly = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD.')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }, 'Tanggal tidak valid.')

export const listAttendanceQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  memberId: z.string().min(1).optional(),
  status: z.enum(statusValues).optional(),
  method: z.enum(methodValues).optional(),
  date: dateOnly.optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
})

export const createAttendanceSchema = z
  .object({
    memberId: z.string().min(1),
    checkInAt: z.coerce.date().optional(),
    checkOutAt: z.coerce.date().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => !data.checkOutAt || !data.checkInAt || data.checkOutAt >= data.checkInAt, {
    message: 'Waktu check-out harus setelah check-in.',
    path: ['checkOutAt'],
  })

export const updateAttendanceSchema = z
  .object({
    checkOutAt: z.union([z.null(), z.string().trim().min(1).pipe(z.coerce.date())]).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => data.checkOutAt !== undefined || data.notes !== undefined, {
    message: 'Minimal satu field harus diisi.',
  })

export const selfCheckInSchema = z.object({
  token: z.string().trim().min(1).optional(),
  notes: z.string().trim().max(500).optional(),
})

export const idParamSchema = z.object({
  id: z.string().min(1),
})

export type ListAttendanceQuery = z.infer<typeof listAttendanceQuerySchema>
export type CreateAttendanceInput = z.infer<typeof createAttendanceSchema>
export type UpdateAttendanceInput = z.infer<typeof updateAttendanceSchema>
export type SelfCheckInSchemaInput = z.infer<typeof selfCheckInSchema>
