import { Prisma } from '@prisma/client'
import { Role } from '@forge/shared'
import type {
  AuthUser,
  BodyMetricListResult,
  BodyMetricMember,
  BodyMetricSummary,
  BodyMetricTrendResult,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { writeAudit } from '../../lib/audit'
import { AppError } from '../../utils/http-error'
import type {
  BodyMetricTrendQuery,
  CreateBodyMetricInput,
  ListBodyMetricsQuery,
  UpdateBodyMetricInput,
} from './body-metrics.schema'

const bodyMetricInclude = {
  member: { select: { id: true, fullName: true, memberCode: true } },
  recordedBy: { select: { id: true, name: true } },
} satisfies Prisma.BodyMetricInclude

type BodyMetricWithRelations = Prisma.BodyMetricGetPayload<{
  include: typeof bodyMetricInclude
}>

function dateOnlyToDb(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`)
}

function dateOnlyToApi(value: Date): string {
  return value.toISOString().slice(0, 10)
}

function decimal(value: Prisma.Decimal | null): string | null {
  return value === null ? null : value.toString()
}

function toBodyMetricSummary(metric: BodyMetricWithRelations): BodyMetricSummary {
  return {
    id: metric.id,
    memberId: metric.memberId,
    memberName: metric.member.fullName,
    memberCode: metric.member.memberCode,
    measuredAt: dateOnlyToApi(metric.measuredAt),
    weightKg: metric.weightKg.toString(),
    heightCm: metric.heightCm.toString(),
    waistCm: decimal(metric.waistCm),
    chestCm: decimal(metric.chestCm),
    armsCm: decimal(metric.armsCm),
    thighCm: decimal(metric.thighCm),
    bodyFatPercent: decimal(metric.bodyFatPercent),
    recordedBy: metric.recordedBy
      ? { id: metric.recordedBy.id, name: metric.recordedBy.name }
      : null,
    notes: metric.notes,
    createdAt: metric.createdAt.toISOString(),
    updatedAt: metric.updatedAt.toISOString(),
  }
}

function metricScopeWhere(actor: AuthUser): Prisma.BodyMetricWhereInput {
  if (actor.role === Role.Trainer) {
    return { member: { assignedTrainerId: actor.id, deletedAt: null } }
  }
  if (actor.role === Role.Member) {
    return { member: { userId: actor.id, deletedAt: null } }
  }
  return { member: { deletedAt: null } }
}

async function resolveMember(
  actor: AuthUser,
  memberIdParam: string | undefined,
): Promise<BodyMetricMember> {
  if (actor.role === Role.Member) {
    const member = await prisma.member.findFirst({
      where: { userId: actor.id, deletedAt: null },
      select: { id: true, fullName: true, memberCode: true },
    })
    if (!member) {
      throw new AppError(403, 'Profil member untuk akun ini tidak ditemukan.')
    }
    return member
  }

  if (!memberIdParam) {
    throw new AppError(400, 'Member wajib dipilih.')
  }

  const member = await prisma.member.findFirst({
    where: {
      id: memberIdParam,
      deletedAt: null,
      ...(actor.role === Role.Trainer ? { assignedTrainerId: actor.id } : {}),
    },
    select: { id: true, fullName: true, memberCode: true },
  })
  if (!member) {
    throw new AppError(404, 'Member tidak ditemukan.')
  }
  return member
}

export async function listBodyMetrics(
  actor: AuthUser,
  query: ListBodyMetricsQuery,
): Promise<BodyMetricListResult> {
  const member = await resolveMember(actor, query.memberId)

  const where: Prisma.BodyMetricWhereInput = { memberId: member.id }
  if (query.from || query.to) {
    where.measuredAt = {
      ...(query.from ? { gte: dateOnlyToDb(query.from) } : {}),
      ...(query.to ? { lte: dateOnlyToDb(query.to) } : {}),
    }
  }

  const [total, items] = await prisma.$transaction([
    prisma.bodyMetric.count({ where }),
    prisma.bodyMetric.findMany({
      where,
      orderBy: [{ measuredAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: bodyMetricInclude,
    }),
  ])

  return {
    member,
    items: items.map(toBodyMetricSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function getBodyMetric(
  actor: AuthUser,
  id: string,
): Promise<BodyMetricSummary> {
  const metric = await prisma.bodyMetric.findFirst({
    where: { id, ...metricScopeWhere(actor) },
    include: bodyMetricInclude,
  })
  if (!metric) {
    throw new AppError(404, 'Body metric tidak ditemukan.')
  }
  return toBodyMetricSummary(metric)
}

export async function getBodyMetricTrend(
  actor: AuthUser,
  query: BodyMetricTrendQuery,
): Promise<BodyMetricTrendResult> {
  const member = await resolveMember(actor, query.memberId)
  const rows = await prisma.bodyMetric.findMany({
    where: { memberId: member.id },
    orderBy: [{ measuredAt: 'desc' }, { id: 'desc' }],
    take: query.limit,
    include: bodyMetricInclude,
  })

  const latest = rows[0] ?? null
  const previous = rows[1] ?? null

  return {
    points: [...rows].reverse().map((row) => ({
      measuredAt: dateOnlyToApi(row.measuredAt),
      weightKg: row.weightKg.toString(),
      heightCm: row.heightCm.toString(),
      bodyFatPercent: decimal(row.bodyFatPercent),
    })),
    latest: latest ? toBodyMetricSummary(latest) : null,
    previous: previous ? toBodyMetricSummary(previous) : null,
  }
}

export async function createBodyMetric(
  actor: AuthUser,
  input: CreateBodyMetricInput,
): Promise<BodyMetricSummary> {
  const member = await resolveMember(actor, input.memberId)
  const measuredAt = dateOnlyToDb(input.measuredAt)

  const existing = await prisma.bodyMetric.findUnique({
    where: { memberId_measuredAt: { memberId: member.id, measuredAt } },
    select: { id: true },
  })
  if (existing) {
    throw new AppError(409, 'Body metric untuk tanggal tersebut sudah ada.')
  }

  try {
    const metric = await prisma.bodyMetric.create({
      data: {
        memberId: member.id,
        measuredAt,
        weightKg: input.weightKg,
        heightCm: input.heightCm,
        waistCm: input.waistCm ?? null,
        chestCm: input.chestCm ?? null,
        armsCm: input.armsCm ?? null,
        thighCm: input.thighCm ?? null,
        bodyFatPercent: input.bodyFatPercent ?? null,
        notes: input.notes ?? null,
        recordedByUserId: actor.id,
      },
      include: bodyMetricInclude,
    })

    await writeAudit({
      actorUserId: actor.id,
      entity: 'BodyMetric',
      entityId: metric.id,
      action: 'CREATE',
      after: {
        memberId: metric.memberId,
        measuredAt: dateOnlyToApi(metric.measuredAt),
        weightKg: metric.weightKg.toString(),
        heightCm: metric.heightCm.toString(),
        bodyFatPercent: decimal(metric.bodyFatPercent),
      },
    })

    return toBodyMetricSummary(metric)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(409, 'Body metric untuk tanggal tersebut sudah ada.')
    }
    throw error
  }
}

export async function updateBodyMetric(
  actor: AuthUser,
  id: string,
  input: UpdateBodyMetricInput,
): Promise<BodyMetricSummary> {
  const existing = await prisma.bodyMetric.findFirst({
    where: { id, ...metricScopeWhere(actor) },
    include: bodyMetricInclude,
  })
  if (!existing) {
    throw new AppError(404, 'Body metric tidak ditemukan.')
  }

  const data: Prisma.BodyMetricUpdateInput = {}
  if (input.measuredAt !== undefined) data.measuredAt = dateOnlyToDb(input.measuredAt)
  if (input.weightKg !== undefined) data.weightKg = input.weightKg
  if (input.heightCm !== undefined) data.heightCm = input.heightCm
  if (input.waistCm !== undefined) data.waistCm = input.waistCm
  if (input.chestCm !== undefined) data.chestCm = input.chestCm
  if (input.armsCm !== undefined) data.armsCm = input.armsCm
  if (input.thighCm !== undefined) data.thighCm = input.thighCm
  if (input.bodyFatPercent !== undefined) data.bodyFatPercent = input.bodyFatPercent
  if (input.notes !== undefined) data.notes = input.notes

  try {
    const metric = await prisma.bodyMetric.update({
      where: { id: existing.id },
      data,
      include: bodyMetricInclude,
    })

    await writeAudit({
      actorUserId: actor.id,
      entity: 'BodyMetric',
      entityId: metric.id,
      action: 'UPDATE',
      before: {
        measuredAt: dateOnlyToApi(existing.measuredAt),
        weightKg: existing.weightKg.toString(),
        heightCm: existing.heightCm.toString(),
        bodyFatPercent: decimal(existing.bodyFatPercent),
      },
      after: {
        measuredAt: dateOnlyToApi(metric.measuredAt),
        weightKg: metric.weightKg.toString(),
        heightCm: metric.heightCm.toString(),
        bodyFatPercent: decimal(metric.bodyFatPercent),
      },
    })

    return toBodyMetricSummary(metric)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(409, 'Body metric untuk tanggal tersebut sudah ada.')
    }
    throw error
  }
}
