import type {
  AttendanceMethod,
  AssignmentStatus,
  MemberStatus,
  MembershipStatus,
  PaymentMethod,
  PaymentStatus,
  WorkoutSessionStatus,
} from './enums'
import type { PersonalRecordEntry } from './progression'

export const DashboardPeriodPreset = {
  Last7Days: '7d',
  Last30Days: '30d',
  Last90Days: '90d',
  Last12Months: '12m',
  Custom: 'custom',
} as const

export type DashboardPeriodPreset =
  (typeof DashboardPeriodPreset)[keyof typeof DashboardPeriodPreset]

export interface DashboardPeriod {
  preset: DashboardPeriodPreset
  from: string
  to: string
}

export interface DashboardSeriesPoint {
  date: string
  label: string
  value: number
}

export interface DashboardDistributionSlice {
  key: string
  label: string
  count: number
  amount?: string
}

export interface ManagerDashboardStats {
  totalMembers: number
  activeMembers: number
  expiredMembers: number
  newMembers: number
  expiringSoon: number
  pendingPaymentsCount: number
  pendingPaymentsAmount: string
  revenue: string
  todayAttendance: number
  attendanceInGym: number
}

export interface DashboardRecentPayment {
  id: string
  invoiceNumber: string
  memberName: string
  memberCode: string
  planName: string
  amount: string
  method: PaymentMethod
  status: PaymentStatus
  paidAt: string | null
  createdAt: string
}

export interface DashboardExpiringMembership {
  id: string
  memberId: string
  memberName: string
  memberCode: string
  planName: string
  endDate: string
  daysLeft: number
}

export interface ManagerDashboard {
  role: 'manager'
  period: DashboardPeriod
  stats: ManagerDashboardStats
  revenueTrend: DashboardSeriesPoint[]
  memberGrowth: DashboardSeriesPoint[]
  attendanceTrend: DashboardSeriesPoint[]
  membershipDistribution: DashboardDistributionSlice[]
  paymentDistribution: DashboardDistributionSlice[]
  recentPayments: DashboardRecentPayment[]
  upcomingExpirations: DashboardExpiringMembership[]
}

export interface TrainerDashboardStats {
  assignedMembers: number
  activeAssignments: number
  sessionsThisWeek: number
  sessionsToday: number
  attendanceToday: number
  membersNeedingAttention: number
}

export interface TrainerDashboardMember {
  id: string
  fullName: string
  memberCode: string
  status: MemberStatus
  lastSessionAt: string | null
  daysSinceLastSession: number | null
  activeAssignments: number
}

export interface TrainerDashboardSession {
  id: string
  memberId: string
  memberName: string
  memberCode: string
  dayName: string | null
  startedAt: string
  endedAt: string | null
  status: WorkoutSessionStatus
}

export interface TrainerDashboard {
  role: 'trainer'
  period: DashboardPeriod
  stats: TrainerDashboardStats
  attentionMembers: TrainerDashboardMember[]
  recentSessions: TrainerDashboardSession[]
}

export interface MemberDashboardMembership {
  id: string
  planName: string
  status: MembershipStatus
  startDate: string
  endDate: string
  daysLeft: number | null
}

export interface MemberDashboardProgram {
  id: string
  programName: string
  trainerName: string | null
  startDate: string
  endDate: string | null
  status: AssignmentStatus
  dayCount: number
}

export interface MemberDashboardStats {
  sessions: number
  attendance: number
  volume: string
  completedSets: number
  personalRecords: number
}

export interface MemberDashboardSession {
  id: string
  dayName: string | null
  startedAt: string
  endedAt: string | null
  status: WorkoutSessionStatus
}

export interface MemberDashboardAttendance {
  id: string
  attendanceDate: string
  checkInAt: string
  checkOutAt: string | null
  method: AttendanceMethod
}

export interface MemberDashboardBodyMetricPoint {
  measuredAt: string
  weightKg: string
  bodyFatPercent: string | null
}

export interface MemberDashboard {
  role: 'member'
  period: DashboardPeriod
  member: {
    id: string
    fullName: string
    memberCode: string
    assignedTrainerName: string | null
  } | null
  stats: MemberDashboardStats
  membership: MemberDashboardMembership | null
  activeProgram: MemberDashboardProgram | null
  recentSessions: MemberDashboardSession[]
  recentAttendance: MemberDashboardAttendance[]
  bodyMetrics: MemberDashboardBodyMetricPoint[]
  personalRecords: PersonalRecordEntry[]
}

export type DashboardResult = ManagerDashboard | TrainerDashboard | MemberDashboard
