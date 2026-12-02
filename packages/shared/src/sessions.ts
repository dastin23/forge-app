import type { WorkoutSessionStatus } from './enums'

export interface SetLogDetail {
  id: string
  setNumber: number
  weight: string | null
  reps: number | null
  rpe: string | null
  completed: boolean
  notes: string | null
  updatedAt: string
}

export interface PreviousSetDetail {
  setNumber: number
  weight: string | null
  reps: number | null
  rpe: string | null
}

export interface PreviousPerformance {
  sessionId: string
  performedAt: string
  sets: PreviousSetDetail[]
}

export interface WorkoutExerciseLogDetail {
  id: string
  exerciseId: string
  exerciseName: string
  muscleGroup: string | null
  equipment: string | null
  order: number
  notes: string | null
  targetSets: number | null
  targetRepsMin: number | null
  targetRepsMax: number | null
  targetWeight: string | null
  targetRpe: string | null
  restSeconds: number | null
  substitutedFromExerciseId: string | null
  substitutedFromName: string | null
  sets: SetLogDetail[]
  previous: PreviousPerformance | null
}

export interface MuscleGroupSummary {
  muscleGroup: string
  completedSetCount: number
  volume: string
}

export interface WorkoutSessionSummaryStats {
  durationSeconds: number
  exerciseCount: number
  setCount: number
  completedSetCount: number
  totalReps: number
  totalVolume: string
  muscleGroups: MuscleGroupSummary[]
}

export interface WorkoutSessionSummary {
  id: string
  memberId: string
  memberName: string
  memberCode: string
  assignmentId: string | null
  programId: string | null
  programName: string | null
  versionNumber: number | null
  dayOrder: number | null
  dayName: string | null
  status: WorkoutSessionStatus
  startedAt: string
  endedAt: string | null
  durationSeconds: number
  notes: string | null
  exerciseCount: number
  setCount: number
  completedSetCount: number
  totalVolume: string
  createdAt: string
  updatedAt: string
}

export interface WorkoutSessionDetail extends WorkoutSessionSummary {
  exercises: WorkoutExerciseLogDetail[]
  stats: WorkoutSessionSummaryStats
}

export interface StartWorkoutSessionInput {
  memberId?: string
  assignmentId?: string
  dayOrder: number
  notes?: string
}

export interface UpdateWorkoutSessionInput {
  status?: WorkoutSessionStatus
  notes?: string
}

export interface UpsertSetLogInput {
  weight?: number
  reps?: number
  rpe?: number
  completed?: boolean
  notes?: string
}

export interface UpdateExerciseLogInput {
  exerciseId?: string
  notes?: string
}
