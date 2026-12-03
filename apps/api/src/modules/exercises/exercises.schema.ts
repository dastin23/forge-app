import { z } from 'zod'
import { ExerciseDifficulty, ExerciseStatus, ExerciseType } from '@forge/shared'

const typeValues = [ExerciseType.Compound, ExerciseType.Isolation] as const
const difficultyValues = [
  ExerciseDifficulty.Beginner,
  ExerciseDifficulty.Intermediate,
  ExerciseDifficulty.Advanced,
] as const
const statusValues = [ExerciseStatus.Active, ExerciseStatus.Inactive] as const

const optionalUrl = z
  .string()
  .trim()
  .url()
  .optional()
  .or(z.literal('').transform(() => undefined))

export const listExercisesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  muscleGroup: z.string().trim().optional(),
  equipment: z.string().trim().optional(),
  status: z.enum(statusValues).optional(),
})

export const createExerciseSchema = z.object({
  name: z.string().trim().min(2, 'Nama exercise minimal 2 karakter.').max(120),
  muscleGroup: z.string().trim().min(2, 'Muscle group wajib diisi.').max(60),
  secondaryMuscleGroup: z.string().trim().max(60).optional(),
  equipment: z.string().trim().min(2, 'Equipment wajib diisi.').max(60),
  exerciseType: z.enum(typeValues).optional(),
  difficulty: z.enum(difficultyValues).optional(),
  instructions: z.string().trim().max(2000).optional(),
  imageUrl: optionalUrl,
  videoUrl: optionalUrl,
  status: z.enum(statusValues).optional(),
  weightIncrement: z.coerce.number().min(0.25).max(100).optional(),
  progressionMinSessions: z.coerce.number().int().min(1).max(10).optional(),
})

export const updateExerciseSchema = createExerciseSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field harus diisi.',
  })

export const updateExerciseStatusSchema = z.object({
  status: z.enum(statusValues),
})

export const duplicateExerciseSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
})

export const idParamSchema = z.object({
  id: z.string().min(1),
})

export type ListExercisesQuery = z.infer<typeof listExercisesQuerySchema>
export type CreateExerciseInput = z.infer<typeof createExerciseSchema>
export type UpdateExerciseInput = z.infer<typeof updateExerciseSchema>
export type DuplicateExerciseInput = z.infer<typeof duplicateExerciseSchema>
