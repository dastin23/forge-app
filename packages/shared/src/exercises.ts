import type { ExerciseDifficulty, ExerciseStatus, ExerciseType } from './enums'

export const MUSCLE_GROUPS = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Quadriceps',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Core',
] as const

export const EQUIPMENT_OPTIONS = [
  'Barbell',
  'Dumbbell',
  'Machine',
  'Cable',
  'Bodyweight',
  'Resistance band',
  'Smith machine',
  'Other',
] as const

export interface ExerciseSummary {
  id: string
  name: string
  muscleGroup: string
  secondaryMuscleGroup: string | null
  equipment: string
  exerciseType: ExerciseType | null
  difficulty: ExerciseDifficulty | null
  instructions: string | null
  imageUrl: string | null
  videoUrl: string | null
  status: ExerciseStatus
  weightIncrement: string
  progressionMinSessions: number
  createdBy: { id: string; name: string } | null
  createdAt: string
  updatedAt: string
}

export interface CreateExerciseInput {
  name: string
  muscleGroup: string
  secondaryMuscleGroup?: string
  equipment: string
  exerciseType?: ExerciseType
  difficulty?: ExerciseDifficulty
  instructions?: string
  imageUrl?: string
  videoUrl?: string
  status?: ExerciseStatus
  weightIncrement?: number
  progressionMinSessions?: number
}

export type UpdateExerciseInput = Partial<CreateExerciseInput>
