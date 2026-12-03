import {
  MembershipStatus as PrismaMembershipStatus,
  NotificationType as PrismaNotificationType,
  PaymentStatus as PrismaPaymentStatus,
  Prisma,
  Role as PrismaRole,
  UserStatus as PrismaUserStatus,
} from '@prisma/client'
import { Role } from '@forge/shared'
import type { AuthUser } from '@forge/shared'
import { prisma } from './prisma'
import { syncExpiredMemberships } from './membership-status'

const DAY_MS = 24 * 60 * 60 * 1000
const REMINDER_LOOKBACK_DAYS = 7

export interface NotificationInput {
  userId: string
  type: PrismaNotificationType
  title: string
  message: string
  link?: string | null
  dedupeKey: string
}

export async function createNotifications(entries: NotificationInput[]): Promise<void> {
  if (entries.length === 0) return

  await prisma.notification.createMany({
    data: entries.map((entry) => ({
      userId: entry.userId,
      type: entry.type,
      title: entry.title,
      message: entry.message,
      link: entry.link ?? null,
      dedupeKey: entry.dedupeKey,
    })),
    skipDuplicates: true,
  })
}

export async function listAdminUserIds(): Promise<string[]> {
  const admins = await prisma.user.findMany({
    where: {
      role: { in: [PrismaRole.OWNER, PrismaRole.ADMIN] },
      status: PrismaUserStatus.ACTIVE,
      deletedAt: null,
    },
    select: { id: true },
  })
  return admins.map((admin) => admin.id)
}

function startOfDay(value: Date): Date {
  const date = new Date(value)
  date.setHours(0, 0, 0, 0)
  return date
}

function addDays(value: Date, days: number): Date {
  const date = new Date(value)
  date.setDate(date.getDate() + days)
  return date
}

function endOfDay(value: Date): Date {
  const date = new Date(value)
  date.setHours(23, 59, 59, 999)
  return date
}

function differenceInDays(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS)
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(value)
}

function formatCurrency(value: Prisma.Decimal | string | number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value))
}

/**
 * Reminder schedule is configurable via MEMBERSHIP_REMINDER_DAYS.
 * Default follows the PRD: 7, 3, 1, and 0 days before expiration.
 */
export function membershipReminderDays(): number[] {
  const raw = process.env.MEMBERSHIP_REMINDER_DAYS ?? '7,3,1,0'
  const parsed = raw
    .split(',')
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value >= 0 && value <= 90)

  const unique = Array.from(new Set(parsed))
  return unique.length > 0 ? unique.sort((a, b) => b - a) : [7, 3, 1, 0]
}

interface MembershipReminderRow {
  id: string
  endDate: Date
  status: PrismaMembershipStatus
  plan: { name: string }
  member: { fullName: string; memberCode: string }
}

function buildExpiringNotification(
  userId: string,
  row: MembershipReminderRow,
  daysLeft: number,
): NotificationInput {
  const when =
    daysLeft === 0 ? 'hari ini' : daysLeft === 1 ? 'besok' : `dalam ${daysLeft} hari`
  return {
    userId,
    type: PrismaNotificationType.MEMBERSHIP_EXPIRING,
    title: 'Membership akan berakhir',
    message: `Membership ${row.plan.name} berakhir ${when} (${formatDate(row.endDate)}).`,
    link: '/membership',
    dedupeKey: `membership:${row.id}:expiring:${daysLeft}`,
  }
}

/**
 * Generates in-app notifications on demand for the current user and only
 * creates each reminder once thanks to the (userId, dedupeKey) unique index.
 */
export async function generateNotificationsForUser(user: AuthUser): Promise<void> {
  await syncExpiredMemberships()

  if (user.role === Role.Trainer) return

  const today = startOfDay(new Date())
  const entries: NotificationInput[] = []

  if (user.role === Role.Member) {
    const memberships = await prisma.membership.findMany({
      where: {
        member: { userId: user.id, deletedAt: null },
        status: { in: [PrismaMembershipStatus.ACTIVE, PrismaMembershipStatus.EXPIRED] },
        endDate: { gte: addDays(today, -REMINDER_LOOKBACK_DAYS) },
      },
      select: {
        id: true,
        endDate: true,
        status: true,
        plan: { select: { name: true } },
        member: { select: { fullName: true, memberCode: true } },
      },
    })

    const reminderDays = membershipReminderDays()
    for (const membership of memberships) {
      if (membership.status === PrismaMembershipStatus.EXPIRED) {
        entries.push({
          userId: user.id,
          type: PrismaNotificationType.MEMBERSHIP_EXPIRED,
          title: 'Membership telah berakhir',
          message: `Membership ${membership.plan.name} telah berakhir pada ${formatDate(membership.endDate)}. Perpanjang untuk melanjutkan akses.`,
          link: '/membership',
          dedupeKey: `membership:${membership.id}:expired`,
        })
        continue
      }

      const daysLeft = differenceInDays(today, membership.endDate)
      if (reminderDays.includes(daysLeft)) {
        entries.push(buildExpiringNotification(user.id, membership, daysLeft))
      }
    }

    await createNotifications(entries)
    return
  }

  if (user.role === Role.Owner || user.role === Role.Admin) {
    const reminderDays = membershipReminderDays()
    const maxDays = Math.max(...reminderDays)

    const expiring = await prisma.membership.findMany({
      where: {
        status: PrismaMembershipStatus.ACTIVE,
        member: { deletedAt: null },
        endDate: { gte: today, lte: endOfDay(addDays(today, maxDays)) },
      },
      select: {
        id: true,
        endDate: true,
        status: true,
        plan: { select: { name: true } },
        member: { select: { fullName: true, memberCode: true } },
      },
    })

    for (const membership of expiring) {
      const daysLeft = differenceInDays(today, membership.endDate)
      if (!reminderDays.includes(daysLeft)) continue
      entries.push({
        userId: user.id,
        type: PrismaNotificationType.MEMBERSHIP_EXPIRING,
        title: 'Membership member akan berakhir',
        message: `${membership.member.fullName} (${membership.member.memberCode}) — ${membership.plan.name} berakhir ${daysLeft === 0 ? 'hari ini' : `dalam ${daysLeft} hari`} (${formatDate(membership.endDate)}).`,
        link: '/membership',
        dedupeKey: `membership:${membership.id}:expiring:${daysLeft}`,
      })
    }

    const expired = await prisma.membership.findMany({
      where: {
        status: PrismaMembershipStatus.EXPIRED,
        member: { deletedAt: null },
        endDate: { gte: addDays(today, -REMINDER_LOOKBACK_DAYS), lt: today },
      },
      select: {
        id: true,
        endDate: true,
        status: true,
        plan: { select: { name: true } },
        member: { select: { fullName: true, memberCode: true } },
      },
    })

    for (const membership of expired) {
      entries.push({
        userId: user.id,
        type: PrismaNotificationType.MEMBERSHIP_EXPIRED,
        title: 'Membership member telah berakhir',
        message: `${membership.member.fullName} (${membership.member.memberCode}) — ${membership.plan.name} berakhir pada ${formatDate(membership.endDate)}.`,
        link: '/membership',
        dedupeKey: `membership:${membership.id}:expired`,
      })
    }

    const pendingPayments = await prisma.payment.findMany({
      where: {
        status: PrismaPaymentStatus.PENDING,
        createdAt: { gte: addDays(today, -REMINDER_LOOKBACK_DAYS) },
      },
      select: {
        id: true,
        invoiceNumber: true,
        amount: true,
        member: { select: { fullName: true, memberCode: true } },
      },
    })

    for (const payment of pendingPayments) {
      entries.push({
        userId: user.id,
        type: PrismaNotificationType.PAYMENT_PENDING,
        title: 'Pembayaran menunggu konfirmasi',
        message: `${payment.member.fullName} (${payment.member.memberCode}) — ${payment.invoiceNumber} sebesar ${formatCurrency(payment.amount)} belum dikonfirmasi.`,
        link: '/payments',
        dedupeKey: `payment:${payment.id}:pending`,
      })
    }

    await createNotifications(entries)
  }
}

export async function notifyPaymentConfirmed(params: {
  userId: string | null | undefined
  paymentId: string
  invoiceNumber: string
  amount: Prisma.Decimal | string | number
}): Promise<void> {
  if (!params.userId) return
  await createNotifications([
    {
      userId: params.userId,
      type: PrismaNotificationType.PAYMENT_CONFIRMED,
      title: 'Pembayaran dikonfirmasi',
      message: `Pembayaran ${params.invoiceNumber} sebesar ${formatCurrency(params.amount)} telah dikonfirmasi.`,
      link: '/payments',
      dedupeKey: `payment:${params.paymentId}:confirmed`,
    },
  ])
}

export async function notifyPaymentPending(params: {
  paymentId: string
  invoiceNumber: string
  amount: Prisma.Decimal | string | number
  memberName: string
  memberCode: string
}): Promise<void> {
  const admins = await listAdminUserIds()
  await createNotifications(
    admins.map((userId) => ({
      userId,
      type: PrismaNotificationType.PAYMENT_PENDING,
      title: 'Pembayaran menunggu konfirmasi',
      message: `${params.memberName} (${params.memberCode}) — ${params.invoiceNumber} sebesar ${formatCurrency(params.amount)} belum dikonfirmasi.`,
      link: '/payments',
      dedupeKey: `payment:${params.paymentId}:pending`,
    })),
  )
}

export async function notifyAssignmentCreated(params: {
  userId: string | null | undefined
  assignmentId: string
  programName: string
}): Promise<void> {
  if (!params.userId) return
  await createNotifications([
    {
      userId: params.userId,
      type: PrismaNotificationType.ASSIGNMENT_NEW,
      title: 'Program latihan baru',
      message: `Program "${params.programName}" telah ditugaskan kepada Anda.`,
      link: '/assignments',
      dedupeKey: `assignment:${params.assignmentId}:new`,
    },
  ])
}
