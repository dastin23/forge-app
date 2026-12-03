export const MemberStatus = {
  Active: 'active',
  Inactive: 'inactive',
  Suspended: 'suspended',
  Archived: 'archived',
} as const

export type MemberStatus = (typeof MemberStatus)[keyof typeof MemberStatus]

export const MemberGender = {
  Male: 'male',
  Female: 'female',
  Other: 'other',
} as const

export type MemberGender = (typeof MemberGender)[keyof typeof MemberGender]

export const MembershipStatus = {
  Pending: 'pending',
  Active: 'active',
  Expired: 'expired',
  Cancelled: 'cancelled',
  Frozen: 'frozen',
} as const

export type MembershipStatus = (typeof MembershipStatus)[keyof typeof MembershipStatus]

export const DurationUnit = {
  Days: 'days',
  Weeks: 'weeks',
  Months: 'months',
} as const

export type DurationUnit = (typeof DurationUnit)[keyof typeof DurationUnit]

export const PlanStatus = {
  Active: 'active',
  Inactive: 'inactive',
} as const

export type PlanStatus = (typeof PlanStatus)[keyof typeof PlanStatus]

export const PaymentStatus = {
  Paid: 'paid',
  Pending: 'pending',
  Failed: 'failed',
  Refunded: 'refunded',
} as const

export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus]

export const PaymentMethod = {
  Cash: 'cash',
  Transfer: 'transfer',
  Gateway: 'gateway',
  Other: 'other',
} as const

export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod]

export const ExerciseType = {
  Compound: 'compound',
  Isolation: 'isolation',
} as const

export type ExerciseType = (typeof ExerciseType)[keyof typeof ExerciseType]

export const ExerciseDifficulty = {
  Beginner: 'beginner',
  Intermediate: 'intermediate',
  Advanced: 'advanced',
} as const

export type ExerciseDifficulty = (typeof ExerciseDifficulty)[keyof typeof ExerciseDifficulty]

export const ExerciseStatus = {
  Active: 'active',
  Inactive: 'inactive',
} as const

export type ExerciseStatus = (typeof ExerciseStatus)[keyof typeof ExerciseStatus]

export const ProgramGoal = {
  Strength: 'strength',
  Hypertrophy: 'hypertrophy',
  Endurance: 'endurance',
  GeneralFitness: 'general_fitness',
} as const

export type ProgramGoal = (typeof ProgramGoal)[keyof typeof ProgramGoal]

export const ProgramDifficulty = {
  Beginner: 'beginner',
  Intermediate: 'intermediate',
  Advanced: 'advanced',
} as const

export type ProgramDifficulty = (typeof ProgramDifficulty)[keyof typeof ProgramDifficulty]

export const ProgramStatus = {
  Draft: 'draft',
  Active: 'active',
  Archived: 'archived',
} as const

export type ProgramStatus = (typeof ProgramStatus)[keyof typeof ProgramStatus]

export const AssignmentStatus = {
  Active: 'active',
  Completed: 'completed',
  Cancelled: 'cancelled',
} as const

export type AssignmentStatus = (typeof AssignmentStatus)[keyof typeof AssignmentStatus]

export const AttendanceMethod = {
  Manual: 'manual',
  Qr: 'qr',
  Self: 'self',
} as const

export type AttendanceMethod = (typeof AttendanceMethod)[keyof typeof AttendanceMethod]

export const WorkoutSessionStatus = {
  InProgress: 'in_progress',
  Completed: 'completed',
  Abandoned: 'abandoned',
} as const

export type WorkoutSessionStatus =
  (typeof WorkoutSessionStatus)[keyof typeof WorkoutSessionStatus]
