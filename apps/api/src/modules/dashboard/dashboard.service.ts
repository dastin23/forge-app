import {
  AssignmentStatus as PrismaAssignmentStatus,
  MembershipStatus as PrismaMembershipStatus,
  PaymentStatus as PrismaPaymentStatus,
  Prisma,
  WorkoutSessionStatus as PrismaWorkoutSessionStatus,
} from '@prisma/client'
import { Role } from '@forge/shared'
import type {
  AttendanceMethod,
  AuthUser,
  DashboardExpiringMembership,
  DashboardRecentPayment,
  DashboardResult,
  ManagerDashboard,
  MemberDashboard,
  MemberDashboardBodyMetricPoint,
  MemberDashboardMembership,
  MemberDashboardProgram,
  PaymentMethod,
  PaymentStatus,
  TrainerDashboard,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { getGymTimezone } from '../../lib/settings'
import { getProgressionSummary } from '../progression/progression.service'
import {
  addDays,
  buildBuckets,
  buildSeries,
  daysBetween,
  endOfDate,
  resolvePeriod,
  startOfMonth,
  startOfUtcWeek,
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

function paymentMethodLabel(method: string): string {
  return PAYMENT_METHOD_LABELS[method] ?? method
}

function daysLeft(endDate: Date, todayDate: Date): number {
  return Math.max(0, daysBetween(todayDate, endDate))
}

async function getManagerDashboard(period: ResolvedPeriod): Promise<ManagerDashboard> {
  const [
    totalMembers,
    newMemberRows,
    membershipRows,
    pendingAggregate,
    paidPaymentRows,
    attendanceRows,
    todayAttendanceRows,
    recentPaymentRows,
    upcomingExpirationRows,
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
      where: {
        status: {
          in: [PrismaMembershipStatus.ACTIVE, PrismaMembershipStatus.EXPIRED],
        },
      },
      select: {
        memberId: true,
        status: true,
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
      select: { attendanceDate: true, checkOutAt: true },
    }),
    prisma.attendance.findMany({
      where: { attendanceDate: period.todayDate },
      select: { checkOutAt: true },
    }),
    prisma.payment.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: {
        member: { select: { fullName: true, memberCode: true } },
        membership: { select: { plan: { select: { name: true } } } },
      },
    }),
    prisma.membership.findMany({
      where: {
        status: PrismaMembershipStatus.ACTIVE,
        endDate: {
          gte: period.todayDate,
          lte: endOfDate(addDays(period.todayDate, 7)),
        },
      },
      orderBy: { endDate: 'asc' },
      take: 10,
      include: {
        member: { select: { id: true, fullName: true, memberCode: true } },
        plan: { select: { name: true } },
      },
    }),
  ])

  const activeMemberIds = new Set<string>()
  const expiredMemberIds = new Set<string>()
  const membershipDistributionMap = new Map<string, number>()

  for (const membership of membershipRows) {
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

  const expiringSoon = membershipRows.filter(
    (membership) =>
      membership.status === PrismaMembershipStatus.ACTIVE &&
      membership.endDate.getTime() >= period.todayDate.getTime() &&
      membership.endDate.getTime() <= endOfDate(addDays(period.todayDate, 7)).getTime(),
  ).length

  const buckets = buildBuckets(period.fromDate, period.toDate, period.granularity)

  const revenue = paidPaymentRows.reduce(
    (sum, payment) => sum + decimalToNumber(payment.amount),
    0,
  )
  const revenueTrend = buildSeries(
    buckets,
    period.granularity,
    paidPaymentRows
      .map((payment) => payment.paidAt)
      .filter((value): value is Date => value !== null),
    () => 0,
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
  for (const point of revenueTrend) {
    const key =
      period.granularity === 'month' ? point.date.slice(0, 7) : point.date
    point.value = Math.round(revenueValues.get(key) ?? 0)
  }

  const memberGrowth = buildSeries(
    buckets,
    period.granularity,
    newMemberRows.map((member) => member.joinDate),
  )
  const attendanceTrend = buildSeries(
    buckets,
    period.granularity,
    attendanceRows.map((row) => row.attendanceDate),
  )

  const paymentDistributionMap = new Map<string, { count: number; amount: number }>()
  for (const payment of paidPaymentRows) {
    const key = payment.method
    const current = paymentDistributionMap.get(key) ?? { count: 0, amount: 0 }
    current.count += 1
    current.amount += decimalToNumber(payment.amount)
    paymentDistributionMap.set(key, current)
  }

  const recentPayments: DashboardRecentPayment[] = recentPaymentRows.map((payment) => ({
    id: payment.id,
    invoiceNumber: payment.invoiceNumber,
    memberName: payment.member.fullName,
    memberCode: payment.member.memberCode,
    planName: payment.membership.plan.name,
    amount: payment.amount.toString(),
    method: payment.method.toLowerCase() as PaymentMethod,
    status: payment.status.toLowerCase() as PaymentStatus,
    paidAt: payment.paidAt?.toISOString() ?? null,
    createdAt: payment.createdAt.toISOString(),
  }))

  const upcomingExpirations: DashboardExpiringMembership[] = upcomingExpirationRows.map(
    (membership) => ({
      id: membership.id,
      memberId: membership.member.id,
      memberName: membership.member.fullName,
      memberCode: membership.member.memberCode,
      planName: membership.plan.name,
      endDate: membership.endDate.toISOString(),
      daysLeft: daysLeft(membership.endDate, period.todayDate),
    }),
  )

  return {
    role: 'manager',
    period: { preset: period.preset, from: period.from, to: period.to },
    stats: {
      totalMembers,
      activeMembers: activeMemberIds.size,
      expiredMembers: expiredMemberIds.size,
      newMembers: newMemberRows.length,
      expiringSoon,
      pendingPaymentsCount: pendingAggregate._count._all,
      pendingPaymentsAmount: (pendingAggregate._sum.amount ?? new Prisma.Decimal(0)).toString(),
      revenue: revenue.toFixed(2),
      todayAttendance: todayAttendanceRows.length,
      attendanceInGym: todayAttendanceRows.filter((row) => row.checkOutAt === null).length,
    },
    revenueTrend,
    memberGrowth,
    attendanceTrend,
    membershipDistribution: Array.from(membershipDistributionMap.entries())
      .map(([label, count]) => ({
        key: label,
        label,
        count,
      }))
      .sort((a, b) => b.count - a.count),
    paymentDistribution: Array.from(paymentDistributionMap.entries())
      .map(([key, value]) => ({
        key,
        label: paymentMethodLabel(key),
        count: value.count,
        amount: value.amount.toFixed(2),
      }))
      .sort((a, b) => b.count - a.count),
    recentPayments,
    upcomingExpirations,
  }
}

async function getTrainerDashboard(
  actor: AuthUser,
  period: ResolvedPeriod,
): Promise<TrainerDashboard> {
  const now = new Date()
  const weekStart = startOfUtcWeek(now)
  const todayStart = period.todayDate
  const todayEnd = endOfDate(todayStart)

  const [members, sessionsThisWeek, sessionsToday, attendanceToday, recentSessions] =
    await Promise.all([
      prisma.member.findMany({
        where: { assignedTrainerId: actor.id, deletedAt: null },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          memberCode: true,
          status: true,
          workoutSessions: {
            where: { status: PrismaWorkoutSessionStatus.COMPLETED },
            orderBy: { startedAt: 'desc' },
            take: 1,
            select: { startedAt: true },
          },
          assignments: {
            where: { status: PrismaAssignmentStatus.ACTIVE },
            select: { id: true },
          },
        },
      }),
      prisma.workoutSession.count({
        where: {
          member: { assignedTrainerId: actor.id },
          startedAt: { gte: weekStart, lte: now },
        },
      }),
      prisma.workoutSession.count({
        where: {
          member: { assignedTrainerId: actor.id },
          startedAt: { gte: todayStart, lte: todayEnd },
        },
      }),
      prisma.attendance.count({
        where: {
          member: { assignedTrainerId: actor.id },
          attendanceDate: todayStart,
        },
      }),
      prisma.workoutSession.findMany({
        where: { member: { assignedTrainerId: actor.id } },
        orderBy: { startedAt: 'desc' },
        take: 6,
        include: { member: { select: { id: true, fullName: true, memberCode: true } } },
      }),
    ])

  const attentionMembers = members
    .map((member) => {
      const lastSession = member.workoutSessions[0]?.startedAt ?? null
      const daysSinceLastSession = lastSession
        ? Math.max(
            0,
            daysBetween(
              new Date(`${lastSession.toISOString().slice(0, 10)}T00:00:00.000Z`),
              period.todayDate,
            ),
          )
        : null
      return {
        id: member.id,
        fullName: member.fullName,
        memberCode: member.memberCode,
        status: member.status.toLowerCase() as TrainerDashboard['attentionMembers'][number]['status'],
        lastSessionAt: lastSession?.toISOString() ?? null,
        daysSinceLastSession,
        activeAssignments: member.assignments.length,
      }
    })
    .filter(
      (member) =>
        member.activeAssignments > 0 &&
        (member.daysSinceLastSession === null || member.daysSinceLastSession >= 7),
    )
    .sort((a, b) => {
      if (a.lastSessionAt === null && b.lastSessionAt !== null) return -1
      if (b.lastSessionAt === null && a.lastSessionAt !== null) return 1
      return (b.daysSinceLastSession ?? 9999) - (a.daysSinceLastSession ?? 9999)
    })
    .slice(0, 10)

  const activeAssignments = members.reduce(
    (sum, member) => sum + member.assignments.length,
    0,
  )

  return {
    role: 'trainer',
    period: { preset: period.preset, from: period.from, to: period.to },
    stats: {
      assignedMembers: members.length,
      activeAssignments,
      sessionsThisWeek,
      sessionsToday,
      attendanceToday,
      membersNeedingAttention: attentionMembers.length,
    },
    attentionMembers,
    recentSessions: recentSessions.map((session) => ({
      id: session.id,
      memberId: session.member.id,
      memberName: session.member.fullName,
      memberCode: session.member.memberCode,
      dayName: session.dayName,
      startedAt: session.startedAt.toISOString(),
      endedAt: session.endedAt?.toISOString() ?? null,
      status: session.status.toLowerCase() as TrainerDashboard['recentSessions'][number]['status'],
    })),
  }
}

function emptyMemberDashboard(period: ResolvedPeriod): MemberDashboard {
  return {
    role: 'member',
    period: { preset: period.preset, from: period.from, to: period.to },
    member: null,
    stats: {
      sessions: 0,
      attendance: 0,
      volume: '0.00',
      completedSets: 0,
      personalRecords: 0,
    },
    membership: null,
    activeProgram: null,
    recentSessions: [],
    recentAttendance: [],
    bodyMetrics: [],
    personalRecords: [],
  }
}

async function getMemberDashboard(
  actor: AuthUser,
  period: ResolvedPeriod,
): Promise<MemberDashboard> {
  const member = await prisma.member.findFirst({
    where: { userId: actor.id, deletedAt: null },
    select: {
      id: true,
      fullName: true,
      memberCode: true,
      assignedTrainer: { select: { name: true } },
    },
  })
  if (!member) return emptyMemberDashboard(period)

  const now = new Date()
  const monthStart = startOfMonth(period.fromDate)
  const [
    currentMembership,
    latestMembership,
    activeAssignment,
    sessionRows,
    attendanceRows,
    recentSessions,
    recentAttendance,
    bodyMetrics,
  ] = await Promise.all([
    prisma.membership.findFirst({
      where: {
        memberId: member.id,
        status: PrismaMembershipStatus.ACTIVE,
        endDate: { gte: period.todayDate },
      },
      orderBy: { endDate: 'desc' },
      select: {
        id: true,
        startDate: true,
        endDate: true,
        status: true,
        plan: { select: { name: true } },
      },
    }),
    prisma.membership.findFirst({
      where: { memberId: member.id },
      orderBy: { endDate: 'desc' },
      select: {
        id: true,
        startDate: true,
        endDate: true,
        status: true,
        plan: { select: { name: true } },
      },
    }),
    prisma.programAssignment.findFirst({
      where: { memberId: member.id, status: PrismaAssignmentStatus.ACTIVE },
      orderBy: { startDate: 'desc' },
      select: {
        id: true,
        startDate: true,
        endDate: true,
        status: true,
        trainer: { select: { name: true } },
        programVersion: {
          select: {
            snapshot: true,
            program: { select: { name: true } },
          },
        },
      },
    }),
    prisma.workoutSession.findMany({
      where: {
        memberId: member.id,
        status: PrismaWorkoutSessionStatus.COMPLETED,
        startedAt: { gte: period.fromStart, lte: period.toEnd },
      },
      select: {
        startedAt: true,
        exerciseLogs: {
          select: {
            setLogs: {
              select: { weight: true, reps: true, completed: true },
            },
          },
        },
      },
    }),
    prisma.attendance.findMany({
      where: {
        memberId: member.id,
        attendanceDate: { gte: period.fromDate, lte: period.toDate },
      },
      orderBy: { attendanceDate: 'desc' },
      select: {
        id: true,
        attendanceDate: true,
        checkInAt: true,
        checkOutAt: true,
        method: true,
      },
    }),
    prisma.workoutSession.findMany({
      where: { memberId: member.id },
      orderBy: { startedAt: 'desc' },
      take: 5,
      select: {
        id: true,
        dayName: true,
        startedAt: true,
        endedAt: true,
        status: true,
      },
    }),
    prisma.attendance.findMany({
      where: { memberId: member.id },
      orderBy: { attendanceDate: 'desc' },
      take: 5,
      select: {
        id: true,
        attendanceDate: true,
        checkInAt: true,
        checkOutAt: true,
        method: true,
      },
    }),
    prisma.bodyMetric.findMany({
      where: { memberId: member.id },
      orderBy: { measuredAt: 'desc' },
      take: 12,
      select: { measuredAt: true, weightKg: true, bodyFatPercent: true },
    }),
  ])

  let volume = 0
  let completedSets = 0
  for (const session of sessionRows) {
    for (const log of session.exerciseLogs) {
      for (const set of log.setLogs) {
        if (!set.completed || set.reps === null) continue
        completedSets += 1
        volume += decimalToNumber(set.weight) * set.reps
      }
    }
  }

  const membershipRow = currentMembership ?? latestMembership
  let membership: MemberDashboardMembership | null = null
  if (membershipRow) {
    membership = {
      id: membershipRow.id,
      planName: membershipRow.plan.name,
      status: membershipRow.status.toLowerCase() as MemberDashboardMembership['status'],
      startDate: membershipRow.startDate.toISOString(),
      endDate: membershipRow.endDate.toISOString(),
      daysLeft: daysLeft(membershipRow.endDate, period.todayDate),
    }
  }

  let activeProgram: MemberDashboardProgram | null = null
  if (activeAssignment) {
    const snapshot = activeAssignment.programVersion.snapshot as
      | { days?: unknown[] }
      | null
    activeProgram = {
      id: activeAssignment.id,
      programName: activeAssignment.programVersion.program.name,
      trainerName: activeAssignment.trainer?.name ?? null,
      startDate: activeAssignment.startDate.toISOString(),
      endDate: activeAssignment.endDate?.toISOString() ?? null,
      status: activeAssignment.status.toLowerCase() as MemberDashboardProgram['status'],
      dayCount: Array.isArray(snapshot?.days) ? snapshot.days.length : 0,
    }
  }

  const bodyMetricPoints: MemberDashboardBodyMetricPoint[] = [...bodyMetrics]
    .reverse()
    .map((metric) => ({
      measuredAt: metric.measuredAt.toISOString(),
      weightKg: metric.weightKg.toString(),
      bodyFatPercent: metric.bodyFatPercent?.toString() ?? null,
    }))

  // Personal records are derived from persisted workout history, never stored as aggregate flags.
  let personalRecords: MemberDashboard['personalRecords'] = []
  let personalRecordCount = 0
  try {
    const summary = await getProgressionSummary(actor, { weeks: 8 })
    personalRecords = summary.recentPersonalRecords.slice(0, 5)
    personalRecordCount = summary.recentPersonalRecords.length
  } catch {
    personalRecords = []
    personalRecordCount = 0
  }

  return {
    role: 'member',
    period: { preset: period.preset, from: period.from, to: period.to },
    member: {
      id: member.id,
      fullName: member.fullName,
      memberCode: member.memberCode,
      assignedTrainerName: member.assignedTrainer?.name ?? null,
    },
    stats: {
      sessions: sessionRows.length,
      attendance: attendanceRows.length,
      volume: volume.toFixed(2),
      completedSets,
      personalRecords: personalRecordCount,
    },
    membership,
    activeProgram,
    recentSessions: recentSessions.map((session) => ({
      id: session.id,
      dayName: session.dayName,
      startedAt: session.startedAt.toISOString(),
      endedAt: session.endedAt?.toISOString() ?? null,
      status: session.status.toLowerCase() as MemberDashboard['recentSessions'][number]['status'],
    })),
    recentAttendance: recentAttendance.map((row) => ({
      id: row.id,
      attendanceDate: row.attendanceDate.toISOString(),
      checkInAt: row.checkInAt.toISOString(),
      checkOutAt: row.checkOutAt?.toISOString() ?? null,
      method: row.method.toLowerCase() as AttendanceMethod,
    })),
    bodyMetrics: bodyMetricPoints,
    personalRecords,
  }
}

export async function getDashboard(
  actor: AuthUser,
  query: PeriodQuery,
): Promise<DashboardResult> {
  const period = resolvePeriod(query, await getGymTimezone())

  if (actor.role === Role.Trainer) {
    return getTrainerDashboard(actor, period)
  }
  if (actor.role === Role.Member) {
    return getMemberDashboard(actor, period)
  }
  return getManagerDashboard(period)
}
