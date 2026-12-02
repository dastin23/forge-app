import {
  DurationUnit as PrismaDurationUnit,
  MembershipStatus as PrismaMembershipStatus,
  PlanStatus as PrismaPlanStatus,
  Prisma,
} from '@prisma/client'
import { Role } from '@forge/shared'
import type {
  AuthUser,
  DurationUnit,
  MembershipPlanSummary,
  MembershipStatus,
  MembershipSummary,
  Paginated,
  PlanStatus,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { syncExpiredMemberships } from '../../lib/membership-status'
import { writeAudit } from '../../lib/audit'
import { AppError } from '../../utils/http-error'
import type {
  CancelMembershipInput,
  CreateMembershipInput,
  CreatePlanInput,
  ListMembershipsQuery,
  ListPlansQuery,
  RenewMembershipInput,
  UpdatePlanInput,
} from './membership.schema'

const membershipInclude = {
  member: { select: { fullName: true, memberCode: true } },
  plan: { select: { name: true, price: true } },
} satisfies Prisma.MembershipInclude

type MembershipWithRelations = Prisma.MembershipGetPayload<{ include: typeof membershipInclude }>

function toPrismaDurationUnit(unit: DurationUnit): PrismaDurationUnit {
  return unit.toUpperCase() as PrismaDurationUnit
}

function toPrismaPlanStatus(status: PlanStatus): PrismaPlanStatus {
  return status.toUpperCase() as PrismaPlanStatus
}

function toPlanSummary(plan: {
  id: string
  name: string
  duration: number
  durationUnit: PrismaDurationUnit
  price: Prisma.Decimal
  description: string | null
  status: PrismaPlanStatus
  benefits: string | null
  sessionsLimit: number | null
  freezeEligible: boolean
  createdAt: Date
  updatedAt: Date
}): MembershipPlanSummary {
  return {
    id: plan.id,
    name: plan.name,
    duration: plan.duration,
    durationUnit: plan.durationUnit.toLowerCase() as DurationUnit,
    price: plan.price.toString(),
    description: plan.description,
    status: plan.status.toLowerCase() as PlanStatus,
    benefits: plan.benefits,
    sessionsLimit: plan.sessionsLimit,
    freezeEligible: plan.freezeEligible,
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
  }
}

function toMembershipSummary(membership: MembershipWithRelations): MembershipSummary {
  return {
    id: membership.id,
    memberId: membership.memberId,
    memberName: membership.member.fullName,
    memberCode: membership.member.memberCode,
    planId: membership.planId,
    planName: membership.plan.name,
    planPrice: membership.plan.price.toString(),
    startDate: membership.startDate.toISOString(),
    endDate: membership.endDate.toISOString(),
    status: membership.status.toLowerCase() as MembershipStatus,
    activatedAt: membership.activatedAt?.toISOString() ?? null,
    cancelledAt: membership.cancelledAt?.toISOString() ?? null,
    cancelReason: membership.cancelReason,
    frozenAt: membership.frozenAt?.toISOString() ?? null,
    notes: membership.notes,
    createdAt: membership.createdAt.toISOString(),
  }
}

function startOfDay(value: Date): Date {
  const date = new Date(value)
  date.setHours(0, 0, 0, 0)
  return date
}

function endOfDay(value: Date): Date {
  const date = new Date(value)
  date.setHours(23, 59, 59, 999)
  return date
}

function addDays(value: Date, days: number): Date {
  const date = new Date(value)
  date.setDate(date.getDate() + days)
  return date
}

function computeEndDate(
  start: Date,
  duration: number,
  unit: PrismaDurationUnit,
): Date {
  const end = new Date(start)
  if (unit === PrismaDurationUnit.DAYS) {
    end.setDate(end.getDate() + duration - 1)
  } else if (unit === PrismaDurationUnit.WEEKS) {
    end.setDate(end.getDate() + duration * 7 - 1)
  } else {
    end.setMonth(end.getMonth() + duration)
    end.setDate(end.getDate() - 1)
  }
  return endOfDay(end)
}

function membershipScope(user: AuthUser): Prisma.MembershipWhereInput {
  if (user.role === Role.Trainer) {
    return { member: { assignedTrainerId: user.id } }
  }
  if (user.role === Role.Member) {
    return { member: { userId: user.id } }
  }
  return {}
}

async function findMembershipOrThrow(id: string): Promise<MembershipWithRelations> {
  const membership = await prisma.membership.findUnique({
    where: { id },
    include: membershipInclude,
  })
  if (!membership) {
    throw new AppError(404, 'Membership tidak ditemukan.')
  }
  return membership
}

async function findPlanOrThrow(planId: string) {
  const plan = await prisma.membershipPlan.findFirst({
    where: { id: planId, deletedAt: null },
  })
  if (!plan) {
    throw new AppError(404, 'Paket membership tidak ditemukan.')
  }
  return plan
}

export async function listPlans(
  query: ListPlansQuery,
): Promise<Paginated<MembershipPlanSummary>> {
  const where: Prisma.MembershipPlanWhereInput = { deletedAt: null }
  if (query.search) {
    where.name = { contains: query.search, mode: 'insensitive' }
  }
  if (query.status) {
    where.status = toPrismaPlanStatus(query.status)
  }

  const [total, plans] = await prisma.$transaction([
    prisma.membershipPlan.count({ where }),
    prisma.membershipPlan.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ])

  return {
    items: plans.map(toPlanSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function createPlan(
  actor: AuthUser,
  input: CreatePlanInput,
): Promise<MembershipPlanSummary> {
  const duplicate = await prisma.membershipPlan.findFirst({
    where: { name: { equals: input.name, mode: 'insensitive' }, deletedAt: null },
    select: { id: true },
  })
  if (duplicate) {
    throw new AppError(409, 'Nama paket sudah digunakan.')
  }

  const plan = await prisma.membershipPlan.create({
    data: {
      name: input.name,
      duration: input.duration,
      durationUnit: toPrismaDurationUnit(input.durationUnit),
      price: input.price,
      description: input.description ?? null,
      status: input.status ? toPrismaPlanStatus(input.status) : PrismaPlanStatus.ACTIVE,
      benefits: input.benefits ?? null,
      sessionsLimit: input.sessionsLimit ?? null,
      freezeEligible: input.freezeEligible ?? false,
    },
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'MembershipPlan',
    entityId: plan.id,
    action: 'CREATE',
    after: { name: plan.name, price: plan.price.toString() },
  })

  return toPlanSummary(plan)
}

export async function updatePlan(
  actor: AuthUser,
  id: string,
  input: UpdatePlanInput,
): Promise<MembershipPlanSummary> {
  const existing = await findPlanOrThrow(id)

  if (input.name && input.name.toLowerCase() !== existing.name.toLowerCase()) {
    const duplicate = await prisma.membershipPlan.findFirst({
      where: {
        name: { equals: input.name, mode: 'insensitive' },
        deletedAt: null,
        id: { not: existing.id },
      },
      select: { id: true },
    })
    if (duplicate) {
      throw new AppError(409, 'Nama paket sudah digunakan.')
    }
  }

  const data: Prisma.MembershipPlanUpdateInput = {}
  if (input.name !== undefined) data.name = input.name
  if (input.duration !== undefined) data.duration = input.duration
  if (input.durationUnit !== undefined) {
    data.durationUnit = toPrismaDurationUnit(input.durationUnit)
  }
  if (input.price !== undefined) data.price = input.price
  if (input.description !== undefined) data.description = input.description
  if (input.status !== undefined) data.status = toPrismaPlanStatus(input.status)
  if (input.benefits !== undefined) data.benefits = input.benefits
  if (input.sessionsLimit !== undefined) data.sessionsLimit = input.sessionsLimit
  if (input.freezeEligible !== undefined) data.freezeEligible = input.freezeEligible

  const updated = await prisma.membershipPlan.update({
    where: { id: existing.id },
    data,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'MembershipPlan',
    entityId: updated.id,
    action: 'UPDATE',
    before: { name: existing.name, price: existing.price.toString() },
    after: { name: updated.name, price: updated.price.toString() },
  })

  return toPlanSummary(updated)
}

export async function listMemberships(
  user: AuthUser,
  query: ListMembershipsQuery,
): Promise<Paginated<MembershipSummary>> {
  await syncExpiredMemberships()

  const where: Prisma.MembershipWhereInput = { ...membershipScope(user) }

  if (query.memberId) where.memberId = query.memberId
  if (query.planId) where.planId = query.planId
  if (query.status) where.status = query.status.toUpperCase() as PrismaMembershipStatus

  const memberFilter: Prisma.MemberWhereInput = {}
  if (user.role === Role.Trainer) memberFilter.assignedTrainerId = user.id
  if (user.role === Role.Member) memberFilter.userId = user.id
  if (query.search) {
    memberFilter.OR = [
      { fullName: { contains: query.search, mode: 'insensitive' } },
      { memberCode: { contains: query.search, mode: 'insensitive' } },
    ]
  }
  if (Object.keys(memberFilter).length > 0) {
    where.member = memberFilter
  }

  const [total, memberships] = await prisma.$transaction([
    prisma.membership.count({ where }),
    prisma.membership.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: membershipInclude,
    }),
  ])

  return {
    items: memberships.map(toMembershipSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function getMembership(
  user: AuthUser,
  id: string,
): Promise<MembershipSummary> {
  await syncExpiredMemberships()

  const membership = await prisma.membership.findFirst({
    where: { id, ...membershipScope(user) },
    include: membershipInclude,
  })
  if (!membership) {
    throw new AppError(404, 'Membership tidak ditemukan.')
  }
  return toMembershipSummary(membership)
}

export async function createMembership(
  actor: AuthUser,
  input: CreateMembershipInput,
): Promise<MembershipSummary> {
  const member = await prisma.member.findFirst({
    where: { id: input.memberId, deletedAt: null },
    select: { id: true, status: true, fullName: true },
  })
  if (!member) {
    throw new AppError(404, 'Member tidak ditemukan.')
  }
  if (member.status === 'ARCHIVED') {
    throw new AppError(400, 'Member yang diarsipkan tidak dapat diberi membership.')
  }

  const plan = await findPlanOrThrow(input.planId)
  if (plan.status !== PrismaPlanStatus.ACTIVE) {
    throw new AppError(400, 'Paket membership tidak aktif.')
  }

  const start = startOfDay(input.startDate ?? new Date())
  const end = computeEndDate(start, plan.duration, plan.durationUnit)

  const membership = await prisma.membership.create({
    data: {
      memberId: member.id,
      planId: plan.id,
      startDate: start,
      endDate: end,
      status: PrismaMembershipStatus.PENDING,
      notes: input.notes ?? null,
    },
    include: membershipInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Membership',
    entityId: membership.id,
    action: 'CREATE',
    after: {
      memberId: membership.memberId,
      planId: membership.planId,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    },
  })

  return toMembershipSummary(membership)
}

export async function renewMembership(
  actor: AuthUser,
  id: string,
  input: RenewMembershipInput,
): Promise<MembershipSummary> {
  const current = await findMembershipOrThrow(id)

  if (current.status === PrismaMembershipStatus.CANCELLED) {
    throw new AppError(400, 'Membership yang dibatalkan tidak dapat diperpanjang.')
  }

  const plan = input.planId ? await findPlanOrThrow(input.planId) : await findPlanOrThrow(current.planId)
  if (plan.status !== PrismaPlanStatus.ACTIVE) {
    throw new AppError(400, 'Paket membership tidak aktif.')
  }

  const today = startOfDay(new Date())
  const currentEnd = startOfDay(current.endDate)
  const start = input.startDate
    ? startOfDay(input.startDate)
    : currentEnd >= today
      ? addDays(currentEnd, 1)
      : today
  const end = computeEndDate(start, plan.duration, plan.durationUnit)

  const renewed = await prisma.membership.create({
    data: {
      memberId: current.memberId,
      planId: plan.id,
      startDate: start,
      endDate: end,
      status: PrismaMembershipStatus.PENDING,
      notes: `Perpanjangan dari membership ${current.id}`,
    },
    include: membershipInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Membership',
    entityId: renewed.id,
    action: 'RENEW',
    after: {
      previousMembershipId: current.id,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    },
  })

  return toMembershipSummary(renewed)
}

export async function cancelMembership(
  actor: AuthUser,
  id: string,
  input: CancelMembershipInput,
): Promise<MembershipSummary> {
  const existing = await findMembershipOrThrow(id)
  if (existing.status === PrismaMembershipStatus.CANCELLED) {
    throw new AppError(400, 'Membership sudah dibatalkan.')
  }

  const updated = await prisma.membership.update({
    where: { id: existing.id },
    data: {
      status: PrismaMembershipStatus.CANCELLED,
      cancelledAt: new Date(),
      cancelReason: input.reason,
    },
    include: membershipInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Membership',
    entityId: updated.id,
    action: 'CANCEL',
    before: { status: existing.status },
    after: { status: updated.status, reason: input.reason },
  })

  return toMembershipSummary(updated)
}

/**
 * Called when a payment is confirmed. Activation follows the payment policy:
 * a pending membership becomes active once a payment is marked as paid.
 */
export async function activateMembershipIfPending(
  membershipId: string,
  activatedAt: Date,
): Promise<void> {
  await prisma.membership.updateMany({
    where: { id: membershipId, status: PrismaMembershipStatus.PENDING },
    data: { status: PrismaMembershipStatus.ACTIVE, activatedAt },
  })
}
