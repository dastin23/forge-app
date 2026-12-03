import type {
  DashboardDistributionSlice,
  DashboardPeriod,
  DashboardSeriesPoint,
} from './dashboard'

export interface AnalyticsStats {
  totalMembers: number
  activeMembers: number
  expiredMembers: number
  newMembers: number
  renewalRate: number
  revenue: string
  pendingPaymentsCount: number
  pendingPaymentsAmount: string
  attendanceRate: number
  retentionRate: number
}

export interface AnalyticsOverview {
  period: DashboardPeriod
  stats: AnalyticsStats
  memberGrowth: DashboardSeriesPoint[]
  revenueTrend: DashboardSeriesPoint[]
  attendanceTrend: DashboardSeriesPoint[]
  membershipRenewal: DashboardSeriesPoint[]
  membershipDistribution: DashboardDistributionSlice[]
  paymentDistribution: DashboardDistributionSlice[]
}
