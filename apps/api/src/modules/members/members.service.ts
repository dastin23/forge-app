import {
  MemberStatus as PrismaMemberStatus,
  Prisma,
  Role as PrismaRole,
  UserStatus as PrismaUserStatus,
} from '@prisma/client'
import { Role } from '@forge/shared'
import type {
  AuthUser,
  LinkableMemberUser,
  MemberGender,
  MemberStatus as MemberStatusType,
  MemberSummary,
  MembershipStatus,
  Paginated,
  TrainerOption,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { syncExpiredMemberships } from '../../lib/membership-status'
import { writeAudit } from '../../lib/audit'
import { AppError } from '../../utils/http-error'
import type {
  AssignTrainerInput,
  CreateMemberInput,
  ListMembersQuery,
  UpdateMemberInput,
} from './members.schema'

const memberInclude = {
  assignedTrainer: { select: { id: true, name: true } },
  memberships: {
    where: { status: 'ACTIVE' },
    orderBy: { endDate: 'desc' },
    take: 1,
    include: { plan: { select: { name: true } } },
  },
} satisfies Prisma.MemberInclude

type MemberWithRelations = Prisma.MemberGetPayload<{ include: typeof memberInclude }>

function toPrismaMemberStatus(status: MemberStatusType): PrismaMemberStatus {
  return status.toUpperCase() as PrismaMemberStatus
}

function toMemberSummary(member: MemberWithRelations): MemberSummary {
  const active = member.memberships[0]

  return {
    id: member.id,
    memberCode: member.memberCode,
    userId: member.userId,
    fullName: member.fullName,
    email: member.email,
    phone: member.phone,
    gender: (member.gender as MemberGender | null) ?? null,
    birthDate: member.birthDate?.toISOString() ?? null,
    address: member.address,
    photoUrl: member.photoUrl,
    joinDate: member.joinDate.toISOString(),
    status: member.status.toLowerCase() as MemberStatusType,
    emergencyContact: member.emergencyContact,
    notes: member.notes,
    assignedTrainer: member.assignedTrainer
      ? { id: member.assignedTrainer.id, name: member.assignedTrainer.name }
      : null,
    activeMembership: active
      ? {
          id: active.id,
          planName: active.plan.name,
          status: active.status.toLowerCase() as MembershipStatus,
          startDate: active.startDate.toISOString(),
          endDate: active.endDate.toISOString(),
        }
      : null,
    createdAt: member.createdAt.toISOString(),
    updatedAt: member.updatedAt.toISOString(),
  }
}

function scopeWhere(user: AuthUser): Prisma.MemberWhereInput {
  if (user.role === Role.Trainer) {
    return { assignedTrainerId: user.id }
  }
  if (user.role === Role.Member) {
    return { userId: user.id }
  }
  return {}
}

async function findMemberOrThrow(id: string): Promise<MemberWithRelations> {
  const member = await prisma.member.findFirst({
    where: { id, deletedAt: null },
    include: memberInclude,
  })
  if (!member) {
    throw new AppError(404, 'Member tidak ditemukan.')
  }
  return member
}

async function ensureAssignableTrainer(trainerId: string): Promise<void> {
  const trainer = await prisma.user.findFirst({
    where: {
      id: trainerId,
      role: PrismaRole.TRAINER,
      status: PrismaUserStatus.ACTIVE,
      deletedAt: null,
    },
    select: { id: true },
  })
  if (!trainer) {
    throw new AppError(400, 'Trainer tidak valid atau tidak aktif.')
  }
}

async function ensureLinkableUser(userId: string): Promise<void> {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      role: PrismaRole.MEMBER,
      status: PrismaUserStatus.ACTIVE,
      deletedAt: null,
    },
    select: { id: true },
  })
  if (!user) {
    throw new AppError(400, 'Akun member tidak valid atau tidak aktif.')
  }

  const linked = await prisma.member.findFirst({
    where: { userId, deletedAt: null },
    select: { id: true },
  })
  if (linked) {
    throw new AppError(409, 'Akun tersebut sudah terhubung ke member lain.')
  }
}

async function generateMemberCode(): Promise<string> {
  const count = await prisma.member.count()
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = `MBR-${String(count + 1 + attempt).padStart(5, '0')}`
    const exists = await prisma.member.findUnique({
      where: { memberCode: candidate },
      select: { id: true },
    })
    if (!exists) return candidate
  }
  return `MBR-${Date.now().toString(36).toUpperCase()}`
}

export async function listMembers(
  user: AuthUser,
  query: ListMembersQuery,
): Promise<Paginated<MemberSummary>> {
  await syncExpiredMemberships()

  const where: Prisma.MemberWhereInput = { deletedAt: null, ...scopeWhere(user) }

  if (query.search) {
    where.OR = [
      { fullName: { contains: query.search, mode: 'insensitive' } },
      { memberCode: { contains: query.search, mode: 'insensitive' } },
      { email: { contains: query.search, mode: 'insensitive' } },
      { phone: { contains: query.search, mode: 'insensitive' } },
    ]
  }
  if (query.status) {
    where.status = toPrismaMemberStatus(query.status)
  }
  if (query.trainerId) {
    where.assignedTrainerId = query.trainerId
  }

  const [total, members] = await prisma.$transaction([
    prisma.member.count({ where }),
    prisma.member.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: memberInclude,
    }),
  ])

  return {
    items: members.map(toMemberSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function getMember(user: AuthUser, id: string): Promise<MemberSummary> {
  await syncExpiredMemberships()

  const member = await prisma.member.findFirst({
    where: { id, deletedAt: null, ...scopeWhere(user) },
    include: memberInclude,
  })
  if (!member) {
    throw new AppError(404, 'Member tidak ditemukan.')
  }
  return toMemberSummary(member)
}

export async function createMember(
  actor: AuthUser,
  input: CreateMemberInput,
): Promise<MemberSummary> {
  if (input.assignedTrainerId) {
    await ensureAssignableTrainer(input.assignedTrainerId)
  }
  if (input.userId) {
    await ensureLinkableUser(input.userId)
  }

  const member = await prisma.member.create({
    data: {
      memberCode: await generateMemberCode(),
      fullName: input.fullName,
      email: input.email ?? null,
      phone: input.phone,
      gender: input.gender ?? null,
      birthDate: input.birthDate ?? null,
      address: input.address ?? null,
      photoUrl: input.photoUrl ?? null,
      joinDate: input.joinDate ?? new Date(),
      status: input.status ? toPrismaMemberStatus(input.status) : PrismaMemberStatus.ACTIVE,
      emergencyContact: input.emergencyContact ?? null,
      notes: input.notes ?? null,
      ...(input.assignedTrainerId ? { assignedTrainerId: input.assignedTrainerId } : {}),
      ...(input.userId ? { userId: input.userId } : {}),
    },
    include: memberInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Member',
    entityId: member.id,
    action: 'CREATE',
    after: { fullName: member.fullName, memberCode: member.memberCode },
  })

  return toMemberSummary(member)
}

export async function updateMember(
  actor: AuthUser,
  id: string,
  input: UpdateMemberInput,
): Promise<MemberSummary> {
  const existing = await findMemberOrThrow(id)

  if (input.assignedTrainerId) {
    await ensureAssignableTrainer(input.assignedTrainerId)
  }
  if (input.userId && input.userId !== existing.userId) {
    await ensureLinkableUser(input.userId)
  }

  const data: Prisma.MemberUncheckedUpdateInput = {}
  if (input.fullName !== undefined) data.fullName = input.fullName
  if (input.email !== undefined) data.email = input.email
  if (input.phone !== undefined) data.phone = input.phone
  if (input.gender !== undefined) data.gender = input.gender
  if (input.birthDate !== undefined) data.birthDate = input.birthDate
  if (input.address !== undefined) data.address = input.address
  if (input.photoUrl !== undefined) data.photoUrl = input.photoUrl
  if (input.joinDate !== undefined) data.joinDate = input.joinDate
  if (input.status !== undefined) data.status = toPrismaMemberStatus(input.status)
  if (input.emergencyContact !== undefined) data.emergencyContact = input.emergencyContact
  if (input.notes !== undefined) data.notes = input.notes
  if (input.assignedTrainerId !== undefined) data.assignedTrainerId = input.assignedTrainerId
  if (input.userId !== undefined) data.userId = input.userId

  const updated = await prisma.member.update({
    where: { id: existing.id },
    data,
    include: memberInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Member',
    entityId: updated.id,
    action: 'UPDATE',
    before: { fullName: existing.fullName, status: existing.status },
    after: { fullName: updated.fullName, status: updated.status },
  })

  return toMemberSummary(updated)
}

export async function updateMemberStatus(
  actor: AuthUser,
  id: string,
  status: MemberStatusType,
): Promise<MemberSummary> {
  const existing = await findMemberOrThrow(id)

  const updated = await prisma.member.update({
    where: { id: existing.id },
    data: { status: toPrismaMemberStatus(status) },
    include: memberInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Member',
    entityId: updated.id,
    action: 'STATUS_CHANGE',
    before: { status: existing.status },
    after: { status: updated.status },
  })

  return toMemberSummary(updated)
}

export async function assignTrainer(
  actor: AuthUser,
  id: string,
  input: AssignTrainerInput,
): Promise<MemberSummary> {
  const existing = await findMemberOrThrow(id)

  if (input.trainerId) {
    await ensureAssignableTrainer(input.trainerId)
  }

  const updated = await prisma.member.update({
    where: { id: existing.id },
    data: { assignedTrainerId: input.trainerId },
    include: memberInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Member',
    entityId: updated.id,
    action: 'ASSIGN_TRAINER',
    before: { assignedTrainerId: existing.assignedTrainerId },
    after: { assignedTrainerId: updated.assignedTrainerId },
  })

  return toMemberSummary(updated)
}

export async function listTrainerOptions(): Promise<TrainerOption[]> {
  const trainers = await prisma.user.findMany({
    where: {
      role: PrismaRole.TRAINER,
      status: PrismaUserStatus.ACTIVE,
      deletedAt: null,
    },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, email: true },
  })
  return trainers
}

export async function listLinkableUsers(): Promise<LinkableMemberUser[]> {
  const users = await prisma.user.findMany({
    where: {
      role: PrismaRole.MEMBER,
      status: PrismaUserStatus.ACTIVE,
      deletedAt: null,
      memberProfile: null,
    },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, email: true },
  })
  return users
}

export async function exportMembersCsv(user: AuthUser): Promise<string> {
  await syncExpiredMemberships()

  const members = await prisma.member.findMany({
    where: { deletedAt: null, ...scopeWhere(user) },
    orderBy: { memberCode: 'asc' },
    include: memberInclude,
  })

  const rows = members.map(toMemberSummary)
  const header = [
    'Member Code',
    'Full Name',
    'Email',
    'Phone',
    'Gender',
    'Join Date',
    'Status',
    'Trainer',
  ]

  const escape = (value: string): string => `"${value.replace(/"/g, '""')}"`
  const lines = rows.map((row) =>
    [
      row.memberCode,
      row.fullName,
      row.email ?? '',
      row.phone,
      row.gender ?? '',
      row.joinDate.slice(0, 10),
      row.status,
      row.assignedTrainer?.name ?? '',
    ]
      .map(escape)
      .join(','),
  )

  return [header.map(escape).join(','), ...lines].join('\n')
}

export { toPrismaMemberStatus }
