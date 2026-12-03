export const ProgressionState = {
  Maintain: 'maintain',
  IncreaseSuggested: 'increase_suggested',
  RepsProgression: 'reps_progression',
  PerformanceDeclined: 'performance_declined',
  ReviewRequired: 'review_required',
  PrAchieved: 'pr_achieved',
} as const

export type ProgressionState = (typeof ProgressionState)[keyof typeof ProgressionState]

export const PerformanceTrend = {
  Improving: 'improving',
  Maintaining: 'maintaining',
  Declining: 'declining',
  InsufficientData: 'insufficient_data',
} as const

export type PerformanceTrend = (typeof PerformanceTrend)[keyof typeof PerformanceTrend]

export const PersonalRecordType = {
  MaxWeight: 'max_weight',
  BestEstimatedOneRm: 'best_estimated_one_rm',
  BestVolume: 'best_volume',
  BestRepsAtWeight: 'best_reps_at_weight',
} as const

export type PersonalRecordType = (typeof PersonalRecordType)[keyof typeof PersonalRecordType]

export interface PersonalRecordEntry {
  exerciseId: string
  exerciseName: string
  type: PersonalRecordType
  value: string
  weight: string | null
  reps: number | null
  achievedAt: string
  sessionId: string
}

export interface ProgressionTotals {
  sessionsStarted: number
  sessionsCompleted: number
  sessionsAbandoned: number
  completionRate: number
  activeWeeks: number
  averageSessionsPerWeek: number
  totalVolume: string
  averageSessionVolume: string
  totalCompletedSets: number
  totalReps: number
}

export interface VolumeTrendPoint {
  weekStart: string
  label: string
  sessionsCompleted: number
  completedSetCount: number
  volume: string
}

export interface MuscleGroupVolume {
  muscleGroup: string
  completedSetCount: number
  volume: string
  share: number
}

export interface ExerciseProgressSummary {
  exerciseId: string
  exerciseName: string
  muscleGroup: string
  equipment: string
  sessionCount: number
  lastPerformedAt: string
  latestTopWeight: string | null
  latestTopReps: number | null
  latestVolume: string
  estimatedOneRm: string | null
  bestEstimatedOneRm: string | null
  personalRecordCount: number
  state: ProgressionState
  trend: PerformanceTrend
  suggestedWeight: string | null
  targetSets: number | null
  targetRepsMin: number | null
  targetRepsMax: number | null
  weightIncrement: string
}

export interface ProgressionSummary {
  member: {
    id: string
    fullName: string
    memberCode: string
    assignedTrainerName: string | null
  }
  period: {
    weeks: number
    from: string
    to: string
  }
  totals: ProgressionTotals
  volumeTrend: VolumeTrendPoint[]
  muscleGroups: MuscleGroupVolume[]
  exercises: ExerciseProgressSummary[]
  recentPersonalRecords: PersonalRecordEntry[]
}

export interface ExerciseProgressionHistoryPoint {
  sessionId: string
  performedAt: string
  topWeight: string | null
  topReps: number | null
  volume: string
  totalReps: number
  completedSetCount: number
  targetSets: number | null
  targetRepsMin: number | null
  targetRepsMax: number | null
  estimatedOneRm: string | null
}

export interface ProgressionSuggestion {
  state: ProgressionState
  currentWeight: string | null
  previousWeight: string | null
  currentReps: number | null
  previousReps: number | null
  suggestedWeight: string | null
  weightIncrement: string
  targetSets: number | null
  targetRepsMin: number | null
  targetRepsMax: number | null
  targetRpe: string | null
  restSeconds: number | null
  rationale: string
  prAchieved: boolean
  trend: PerformanceTrend
}

export interface ExerciseProgressionConfig {
  method: 'double_progression'
  weightIncrement: string
  progressionMinSessions: number
  targetSets: number | null
  targetRepsMin: number | null
  targetRepsMax: number | null
  targetWeight: string | null
  targetRpe: string | null
  restSeconds: number | null
}

export interface ExerciseProgressionDetail {
  member: {
    id: string
    fullName: string
    memberCode: string
  }
  exercise: {
    id: string
    name: string
    muscleGroup: string
    secondaryMuscleGroup: string | null
    equipment: string
  }
  config: ExerciseProgressionConfig
  suggestion: ProgressionSuggestion
  history: ExerciseProgressionHistoryPoint[]
  personalRecords: PersonalRecordEntry[]
  totalVolume: string
  sessionCount: number
  historyLimit: number
}
