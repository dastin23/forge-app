import type { Prisma } from '@prisma/client'
import { prisma } from './prisma'

interface AuditEntry {
  actorUserId: string | null
  entity: string
  entityId: string
  action: string
  before?: Prisma.InputJsonValue
  after?: Prisma.InputJsonValue
}

/**
 * Append-only audit trail. Used for status changes, cancellations, renewals,
 * and payment adjustments so history is never destructively overwritten.
 */
export async function writeAudit(entry: AuditEntry): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorUserId: entry.actorUserId,
      entity: entry.entity,
      entityId: entry.entityId,
      action: entry.action,
      ...(entry.before !== undefined ? { before: entry.before } : {}),
      ...(entry.after !== undefined ? { after: entry.after } : {}),
    },
  })
}
