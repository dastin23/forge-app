import { z } from 'zod'

export const progressionSummaryQuerySchema = z.object({
  memberId: z.string().min(1).optional(),
  weeks: z.coerce.number().int().min(1).max(52).default(8),
})

export const exerciseProgressionQuerySchema = z.object({
  memberId: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(3).max(52).default(12),
})

export const progressionExerciseParamSchema = z.object({
  exerciseId: z.string().min(1),
})

export type ProgressionSummaryQuery = z.infer<typeof progressionSummaryQuerySchema>
export type ExerciseProgressionQuery = z.infer<typeof exerciseProgressionQuerySchema>
