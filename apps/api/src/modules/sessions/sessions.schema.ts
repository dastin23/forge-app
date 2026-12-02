import { z } from 'zod'
import { WorkoutSessionStatus } from '@forge/shared'

const statusValues = [
  WorkoutSessionStatus.InProgress,
  WorkoutSessionStatus.Completed,
  WorkoutSessionStatus.Abandoned,
] as const

const finishStatusValues = [
  WorkoutSessionStatus.Completed,
  WorkoutSessionStatus.Abandoned,
] as const

export const listSessionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z.enum(statusValues).optional(),
  memberId: z.string().min(1).optional(),
  assignmentId: z.string().min(1).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
})

export const startSessionSchema = z.object({
  memberId: z.string().min(1).optional(),
  assignmentId: z.string().min(1).optional(),
  dayOrder: z.coerce.number().int().min(1).max(365),
  notes: z.string().trim().max(1000).optional(),
})

export const updateSessionSchema = z
  .object({
    status: z.enum(finishStatusValues).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((data) => data.status !== undefined || data.notes !== undefined, {
    message: 'Minimal satu field harus diisi.',
  })

export const upsertSetLogSchema = z
  .object({
    weight: z.coerce.number().min(0).max(10000).optional(),
    reps: z.coerce.number().int().min(1).max(1000).optional(),
    rpe: z.coerce.number().min(1).max(10).optional(),
    completed: z.boolean().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field harus diisi.',
  })
  .refine((data) => data.completed !== true || data.reps !== undefined, {
    message: 'Repetisi wajib diisi saat set ditandai selesai.',
    path: ['reps'],
  })

export const updateExerciseLogSchema = z
  .object({
    exerciseId: z.string().min(1).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => data.exerciseId !== undefined || data.notes !== undefined, {
    message: 'Minimal satu field harus diisi.',
  })

export const sessionParamSchema = z.object({
  id: z.string().min(1),
})

export const exerciseLogParamSchema = z.object({
  id: z.string().min(1),
  exerciseLogId: z.string().min(1),
})

export const setLogParamSchema = z.object({
  id: z.string().min(1),
  exerciseLogId: z.string().min(1),
  setNumber: z.coerce.number().int().min(1).max(50),
})

export type ListSessionsQuery = z.infer<typeof listSessionsQuerySchema>
export type StartSessionInput = z.infer<typeof startSessionSchema>
export type UpdateSessionInput = z.infer<typeof updateSessionSchema>
export type UpsertSetLogInput = z.infer<typeof upsertSetLogSchema>
export type UpdateExerciseLogInput = z.infer<typeof updateExerciseLogSchema>
