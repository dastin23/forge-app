import { Prisma } from '@prisma/client'
import type { NotificationType as PrismaNotificationType } from '@prisma/client'
import type {
  AuthUser,
  NotificationListResult,
  NotificationSummary,
  NotificationType,
  NotificationUnreadCount,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { generateNotificationsForUser } from '../../lib/notifications'
import { AppError } from '../../utils/http-error'
import type { ListNotificationsQuery } from './notifications.schema'

function toNotificationSummary(row: {
  id: string
  type: PrismaNotificationType
  title: string
  message: string
  link: string | null
  readAt: Date | null
  createdAt: Date
}): NotificationSummary {
  return {
    id: row.id,
    type: row.type.toLowerCase() as NotificationType,
    title: row.title,
    message: row.message,
    link: row.link,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }
}

export async function listNotifications(
  user: AuthUser,
  query: ListNotificationsQuery,
): Promise<NotificationListResult> {
  await generateNotificationsForUser(user)

  const where: Prisma.NotificationWhereInput = {
    userId: user.id,
    ...(query.unreadOnly ? { readAt: null } : {}),
  }

  const [total, unreadCount, items] = await prisma.$transaction([
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ])

  return {
    items: items.map(toNotificationSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
    unreadCount,
  }
}

export async function getUnreadCount(user: AuthUser): Promise<NotificationUnreadCount> {
  await generateNotificationsForUser(user)
  const unreadCount = await prisma.notification.count({
    where: { userId: user.id, readAt: null },
  })
  return { unreadCount }
}

export async function markNotificationRead(
  user: AuthUser,
  id: string,
): Promise<NotificationSummary> {
  const existing = await prisma.notification.findFirst({
    where: { id, userId: user.id },
  })
  if (!existing) {
    throw new AppError(404, 'Notifikasi tidak ditemukan.')
  }

  const updated = existing.readAt
    ? existing
    : await prisma.notification.update({
        where: { id: existing.id },
        data: { readAt: new Date() },
      })

  return toNotificationSummary(updated)
}

export async function markAllNotificationsRead(
  user: AuthUser,
): Promise<{ updated: number; unreadCount: number }> {
  const result = await prisma.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  })
  return { updated: result.count, unreadCount: 0 }
}
