import { z } from 'zod'
import {
  ProgramDifficulty,
  ProgramGoal,
  ProgramStatus,
  AssignmentStatus,
} from '@forge/shared'

const goalValues = [
  ProgramGoal.Strength,
  ProgramGoal.Hypertrophy,
  ProgramGoal.Endurance,
  ProgramGoal.GeneralFitness,
] as const
const difficultyValues = [
  ProgramDifficulty.Beginner,
  ProgramDifficulty.Intermediate,
  ProgramDifficulty.Advanced,
] as const
const statusValues = [ProgramStatus.Draft, ProgramStatus.Active, ProgramStatus.Archived] as const
const assignmentStatusValues = [
  AssignmentStatus.Active,
  AssignmentStatus.Completed,
  AssignmentStatus.Cancelled,
] as const

export const listProgramsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z.enum(statusValues).optional(),
  goal: z.enum(goalValues).optional(),
})

export const createProgramSchema = z.object({
  name: z.string().trim().min(2, 'Nama program minimal 2 karakter.').max(120),
  description: z.string().trim().max(1000).optional(),
  goal: z.enum(goalValues).optional(),
  difficulty: z.enum(difficultyValues).optional(),
  durationWeeks: z.coerce.number().int().min(1).max(104).optional(),
})

export const updateProgramSchema = createProgramSchema
  .partial()
  .extend({ status: z.enum(statusValues).optional() })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field harus diisi.',
  })

export const createProgramDaySchema = z.object({
  name: z.string().trim().min(2, 'Nama hari minimal 2 karakter.').max(80),
  isRestDay: z.boolean().optional(),
})

export const updateProgramDaySchema = createProgramDaySchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field harus diisi.',
  })

export const createProgramExerciseSchema = z
  .object({
    exerciseId: z.string().min(1),
    targetSets: z.coerce.number().int().min(1, 'Set minimal 1.').max(20),
    targetRepsMin: z.coerce.number().int().min(1).max(100).optional(),
    targetRepsMax: z.coerce.number().int().min(1).max(100).optional(),
    targetWeight: z.coerce.number().min(0).max(10000).optional(),
    targetRpe: z.coerce.number().min(1).max(10).optional(),
    restSeconds: z.coerce.number().int().min(0).max(3600).optional(),
    tempo: z.string().trim().max(20).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) =>
      data.targetRepsMin === undefined ||
      data.targetRepsMax === undefined ||
      data.targetRepsMax >= data.targetRepsMin,
    { message: 'Rep maksimal harus lebih besar atau sama dengan rep minimal.' },
  )

export const updateProgramExerciseSchema = z
  .object({
    exerciseId: z.string().min(1).optional(),
    targetSets: z.coerce.number().int().min(1).max(20).optional(),
    targetRepsMin: z.coerce.number().int().min(1).max(100).optional(),
    targetRepsMax: z.coerce.number().int().min(1).max(100).optional(),
    targetWeight: z.coerce.number().min(0).max(10000).optional(),
    targetRpe: z.coerce.number().min(1).max(10).optional(),
    restSeconds: z.coerce.number().int().min(0).max(3600).optional(),
    tempo: z.string().trim().max(20).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field harus diisi.',
  })

export const reorderSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, 'Urutan tidak boleh kosong.').max(200),
})

export const publishVersionSchema = z.object({
  notes: z.string().trim().max(500).optional(),
})

export const listAssignmentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z.enum(assignmentStatusValues).optional(),
  memberId: z.string().min(1).optional(),
  programId: z.string().min(1).optional(),
  trainerId: z.string().min(1).optional(),
})

export const createAssignmentSchema = z
  .object({
    memberId: z.string().min(1),
    programId: z.string().min(1).optional(),
    programVersionId: z.string().min(1).optional(),
    trainerId: z.string().min(1).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => Boolean(data.programId || data.programVersionId), {
    message: 'Program atau versi program wajib dipilih.',
    path: ['programId'],
  })
  .refine(
    (data) => !data.startDate || !data.endDate || data.endDate >= data.startDate,
    { message: 'Tanggal selesai harus setelah tanggal mulai.' },
  )

export const updateAssignmentSchema = z
  .object({
    status: z.enum(assignmentStatusValues),
    endDate: z.coerce.date().optional(),
    notes: z.string().trim().max(500).optional(),
  })

export const idParamSchema = z.object({
  id: z.string().min(1),
})

export const dayParamSchema = z.object({
  id: z.string().min(1),
  dayId: z.string().min(1),
})

export const exerciseParamSchema = z.object({
  id: z.string().min(1),
  dayId: z.string().min(1),
  exerciseRowId: z.string().min(1),
})

export const versionParamSchema = z.object({
  id: z.string().min(1),
  versionId: z.string().min(1),
})

export type ListProgramsQuery = z.infer<typeof listProgramsQuerySchema>
export type CreateProgramInput = z.infer<typeof createProgramSchema>
export type UpdateProgramInput = z.infer<typeof updateProgramSchema>
export type CreateProgramDayInput = z.infer<typeof createProgramDaySchema>
export type UpdateProgramDayInput = z.infer<typeof updateProgramDaySchema>
export type CreateProgramExerciseInput = z.infer<typeof createProgramExerciseSchema>
export type UpdateProgramExerciseInput = z.infer<typeof updateProgramExerciseSchema>
export type ReorderInput = z.infer<typeof reorderSchema>
export type PublishVersionInput = z.infer<typeof publishVersionSchema>
export type ListAssignmentsQuery = z.infer<typeof listAssignmentsQuerySchema>
export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>
