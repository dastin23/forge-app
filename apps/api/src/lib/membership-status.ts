import { MembershipStatus } from '@prisma/client'
import { prisma } from './prisma'

/**
 * Membership lifecycle status is synchronized from dates rather than only
 * being set manually. Active or pending memberships whose end date has passed
 * become expired. History is preserved (no deletes).
 */
export async function syncExpiredMemberships(): Promise<void> {
  const now = new Date()
  await prisma.membership.updateMany({
    where: {
      status: { in: [MembershipStatus.ACTIVE, MembershipStatus.PENDING] },
      endDate: { lt: now },
    },
    data: { status: MembershipStatus.EXPIRED },
  })
}
