import type {
  AssignmentStatus,
  ProgramDifficulty,
  ProgramGoal,
  ProgramStatus,
} from './enums'

export interface ProgramExerciseDetail {
  id: string
  exerciseId: string
  exerciseName: string
  muscleGroup: string
  equipment: string
  order: number
  targetSets: number
  targetRepsMin: number | null
  targetRepsMax: number | null
  targetWeight: string | null
  targetRpe: string | null
  restSeconds: number | null
  tempo: string | null
  notes: string | null
}

export interface ProgramDayDetail {
  id: string
  order: number
  name: string
  isRestDay: boolean
  exercises: ProgramExerciseDetail[]
}

export interface ProgramVersionSummary {
  id: string
  versionNumber: number
  notes: string | null
  createdBy: { id: string; name: string } | null
  dayCount: number
  exerciseCount: number
  createdAt: string
}

export interface WorkoutProgramSummary {
  id: string
  name: string
  description: string | null
  goal: ProgramGoal | null
  difficulty: ProgramDifficulty | null
  durationWeeks: number | null
  status: ProgramStatus
  creator: { id: string; name: string } | null
  dayCount: number
  exerciseCount: number
  versionCount: number
  latestVersionNumber: number | null
  createdAt: string
  updatedAt: string
}

export interface WorkoutProgramDetail extends WorkoutProgramSummary {
  days: ProgramDayDetail[]
  versions: ProgramVersionSummary[]
}

export interface CreateProgramInput {
  name: string
  description?: string
  goal?: ProgramGoal
  difficulty?: ProgramDifficulty
  durationWeeks?: number
}

export interface UpdateProgramInput extends Partial<CreateProgramInput> {
  status?: ProgramStatus
}

export interface CreateProgramDayInput {
  name: string
  isRestDay?: boolean
}

export interface UpdateProgramDayInput {
  name?: string
  isRestDay?: boolean
}

export interface CreateProgramExerciseInput {
  exerciseId: string
  targetSets: number
  targetRepsMin?: number
  targetRepsMax?: number
  targetWeight?: number
  targetRpe?: number
  restSeconds?: number
  tempo?: string
  notes?: string
}

export type UpdateProgramExerciseInput = Partial<CreateProgramExerciseInput>

export interface ReorderInput {
  ids: string[]
}

export interface PublishProgramVersionInput {
  notes?: string
}

export interface ProgramSnapshotExercise {
  order: number
  exerciseId: string
  exerciseName: string
  muscleGroup: string
  equipment: string
  targetSets: number
  targetRepsMin: number | null
  targetRepsMax: number | null
  targetWeight: string | null
  targetRpe: string | null
  restSeconds: number | null
  tempo: string | null
  notes: string | null
}

export interface ProgramSnapshotDay {
  order: number
  name: string
  isRestDay: boolean
  exercises: ProgramSnapshotExercise[]
}

export interface ProgramSnapshot {
  program: {
    id: string
    name: string
    description: string | null
    goal: ProgramGoal | null
    difficulty: ProgramDifficulty | null
    durationWeeks: number | null
  }
  snapshottedAt: string
  days: ProgramSnapshotDay[]
}

export interface ProgramVersionDetail {
  id: string
  programId: string
  versionNumber: number
  notes: string | null
  createdBy: { id: string; name: string } | null
  createdAt: string
  snapshot: ProgramSnapshot
}

export interface ProgramAssignmentSummary {
  id: string
  memberId: string
  memberName: string
  memberCode: string
  programId: string
  programName: string
  programVersionId: string
  versionNumber: number
  trainer: { id: string; name: string } | null
  startDate: string
  endDate: string | null
  status: AssignmentStatus
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface ProgramAssignmentDetail extends ProgramAssignmentSummary {
  snapshot: ProgramSnapshot
}

export interface CreateProgramAssignmentInput {
  memberId: string
  programId?: string
  programVersionId?: string
  trainerId?: string
  startDate?: string
  endDate?: string
  notes?: string
}

export interface UpdateAssignmentStatusInput {
  status: AssignmentStatus
  endDate?: string
  notes?: string
}
