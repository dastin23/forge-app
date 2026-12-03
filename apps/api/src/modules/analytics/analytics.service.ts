import {
  MembershipStatus as PrismaMembershipStatus,
  PaymentStatus as PrismaPaymentStatus,
  Prisma,
  WorkoutSessionStatus as PrismaWorkoutSessionStatus,
} from '@prisma/client'
import type {
  AnalyticsOverview,
  AuthUser,
  DashboardDistributionSlice,
  DashboardSeriesPoint,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { getGymTimezone } from '../../lib/settings'
import {
  buildBuckets,
  buildSeries,
  resolvePeriod,
  type PeriodQuery,
  type ResolvedPeriod,
} from '../../lib/period'

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Tunai',
  TRANSFER: 'Transfer',
  GATEWAY: 'Gateway',
  OTHER: 'Lainnya',
}

function decimalToNumber(value: Prisma.Decimal | null | undefined): number {
  if (value === null || value === undefined) return 0
  return Number(value.toString())
}

function roundRate(value: number): number {
  return Math.round(value * 1000) / 1000
}

async function buildOverview(period: ResolvedPeriod): Promise<AnalyticsOverview> {
  const [
    totalMembers,
    newMemberRows,
    membershipRows,
    pendingAggregate,
    paidPaymentRows,
    attendanceRows,
    completedSessionRows,
    priorMemberRows,
  ] = await Promise.all([
    prisma.member.count({ where: { deletedAt: null } }),
    prisma.member.findMany({
      where: {
        deletedAt: null,
        joinDate: { gte: period.fromStart, lte: period.toEnd },
      },
      select: { joinDate: true },
    }),
    prisma.membership.findMany({
      select: {
        id: true,
        memberId: true,
        status: true,
        startDate: true,
        endDate: true,
        plan: { select: { name: true } },
      },
    }),
    prisma.payment.aggregate({
      where: { status: PrismaPaymentStatus.PENDING },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.payment.findMany({
      where: {
        status: PrismaPaymentStatus.PAID,
        paidAt: { gte: period.fromStart, lte: period.toEnd },
      },
      select: { paidAt: true, amount: true, method: true },
    }),
    prisma.attendance.findMany({
      where: {
        attendanceDate: { gte: period.fromDate, lte: period.toDate },
      },
      select: { attendanceDate: true, memberId: true },
    }),
    prisma.workoutSession.findMany({
      where: {
        status: PrismaWorkoutSessionStatus.COMPLETED,
        startedAt: { gte: period.fromStart, lte: period.toEnd },
      },
      select: { memberId: true },
    }),
    prisma.member.findMany({
      where: { deletedAt: null, joinDate: { lt: period.fromStart } },
      select: { id: true },
    }),
  ])

  const activeMemberIds = new Set<string>()
  const expiredMemberIds = new Set<string>()
  const membershipDistributionMap = new Map<string, number>()
  const membershipsByMember = new Map<
    string,
    Array<{ id: string; startDate: Date; endDate: Date }>
  >()

  for (const membership of membershipRows) {
    const list = membershipsByMember.get(membership.memberId) ?? []
    list.push({
      id: membership.id,
      startDate: membership.startDate,
      endDate: membership.endDate,
    })
    membershipsByMember.set(membership.memberId, list)

    const active =
      membership.status === PrismaMembershipStatus.ACTIVE &&
      membership.endDate.getTime() >= period.todayDate.getTime()
    if (active) {
      activeMemberIds.add(membership.memberId)
      const label = membership.plan.name
      membershipDistributionMap.set(label, (membershipDistributionMap.get(label) ?? 0) + 1)
    } else if (membership.status === PrismaMembershipStatus.EXPIRED) {
      expiredMemberIds.add(membership.memberId)
    }
  }

  for (const memberId of activeMemberIds) expiredMemberIds.delete(memberId)

  const buckets = buildBuckets(period.fromDate, period.toDate, period.granularity)

  const memberGrowth: DashboardSeriesPoint[] = buildSeries(
    buckets,
    period.granularity,
    newMemberRows.map((member) => member.joinDate),
  )
  const attendanceTrend: DashboardSeriesPoint[] = buildSeries(
    buckets,
    period.granularity,
    attendanceRows.map((row) => row.attendanceDate),
  )

  const revenueValues = new Map<string, number>()
  for (const payment of paidPaymentRows) {
    if (!payment.paidAt) continue
    const key =
      period.granularity === 'month'
        ? payment.paidAt.toISOString().slice(0, 7)
        : payment.paidAt.toISOString().slice(0, 10)
    revenueValues.set(key, (revenueValues.get(key) ?? 0) + decimalToNumber(payment.amount))
  }
  const revenueTrend: DashboardSeriesPoint[] = buildSeries(
    buckets,
    period.granularity,
    paidPaymentRows
      .map((payment) => payment.paidAt)
      .filter((value): value is Date => value !== null),
  ).map((point) => {
    const key = period.granularity === 'month' ? point.date.slice(0, 7) : point.date
    return { ...point, value: Math.round(revenueValues.get(key) ?? 0) }
  })

  // Renewal: a membership that ended in the period counts as renewed when the
  // same member has another membership starting on or after its end date.
  const eligibleMemberships = membershipRows.filter(
    (membership) =>
      membership.endDate.getTime() >= period.fromStart.getTime() &&
      membership.endDate.getTime() <= period.toEnd.getTime(),
  )
  const renewedEndDates: Date[] = []
  for (const membership of eligibleMemberships) {
    const memberMemberships = membershipsByMember.get(membership.memberId) ?? []
    const renewed = memberMemberships.some(
      (candidate) =>
        candidate.id !== membership.id &&
        candidate.startDate.getTime() >= membership.endDate.getTime(),
    )
    if (renewed) renewedEndDates.push(membership.endDate)
  }
  const renewalRate =
    eligibleMemberships.length > 0
      ? roundRate(renewedEndDates.length / eligibleMemberships.length)
      : 0
  const membershipRenewal: DashboardSeriesPoint[] = buildSeries(
    buckets,
    period.granularity,
    renewedEndDates,
  )

  const attendanceMemberIds = new Set(attendanceRows.map((row) => row.memberId))
  const activityMemberIds = new Set<string>([
    ...attendanceMemberIds,
    ...completedSessionRows.map((session) => session.memberId),
  ])

  const attendanceRate =
    activeMemberIds.size > 0
      ? roundRate(Math.min(1, attendanceMemberIds.size / activeMemberIds.size))
      : 0

  const priorMemberIds = new Set(priorMemberRows.map((member) => member.id))
  let retained = 0
  for (const memberId of priorMemberIds) {
    if (activityMemberIds.has(memberId)) retained += 1
  }
  const retentionRate =
    priorMemberIds.size > 0 ? roundRate(retained / priorMemberIds.size) : 0

  const paymentDistributionMap = new Map<string, { count: number; amount: number }>()
  for (const payment of paidPaymentRows) {
    const key = payment.method
    const current = paymentDistributionMap.get(key) ?? { count: 0, amount: 0 }
    current.count += 1
    current.amount += decimalToNumber(payment.amount)
    paymentDistributionMap.set(key, current)
  }

  const paymentDistribution: DashboardDistributionSlice[] = Array.from(
    paymentDistributionMap.entries(),
  )
    .map(([key, value]) => ({
      key,
      label: PAYMENT_METHOD_LABELS[key] ?? key,
      count: value.count,
      amount: value.amount.toFixed(2),
    }))
    .sort((a, b) => b.count - a.count)

  const revenue = paidPaymentRows.reduce(
    (sum, payment) => sum + decimalToNumber(payment.amount),
    0,
  )

  return {
    period: { preset: period.preset, from: period.from, to: period.to },
    stats: {
      totalMembers,
      activeMembers: activeMemberIds.size,
      expiredMembers: expiredMemberIds.size,
      newMembers: newMemberRows.length,
      renewalRate,
      revenue: revenue.toFixed(2),
      pendingPaymentsCount: pendingAggregate._count._all,
      pendingPaymentsAmount: (pendingAggregate._sum.amount ?? new Prisma.Decimal(0)).toString(),
      attendanceRate,
      retentionRate,
    },
    memberGrowth,
    revenueTrend,
    attendanceTrend,
    membershipRenewal,
    membershipDistribution: Array.from(membershipDistributionMap.entries())
      .map(([label, count]) => ({ key: label, label, count }))
      .sort((a, b) => b.count - a.count),
    paymentDistribution,
  }
}

export async function getAnalyticsOverview(
  _actor: AuthUser,
  query: PeriodQuery,
): Promise<AnalyticsOverview> {
  const period = resolvePeriod(query, await getGymTimezone())
  return buildOverview(period)
}
