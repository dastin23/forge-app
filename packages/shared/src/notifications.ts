import type { Paginated } from './api'

export const NotificationType = {
  MembershipExpiring: 'membership_expiring',
  MembershipExpired: 'membership_expired',
  PaymentPending: 'payment_pending',
  PaymentConfirmed: 'payment_confirmed',
  AssignmentNew: 'assignment_new',
  System: 'system',
} as const

export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType]

export interface NotificationSummary {
  id: string
  type: NotificationType
  title: string
  message: string
  link: string | null
  readAt: string | null
  createdAt: string
}

export interface NotificationListResult extends Paginated<NotificationSummary> {
  unreadCount: number
}

export interface NotificationUnreadCount {
  unreadCount: number
}
