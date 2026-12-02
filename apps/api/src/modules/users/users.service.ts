import bcrypt from 'bcryptjs'
import { Prisma, Role as PrismaRole, UserStatus as PrismaUserStatus, type User } from '@prisma/client'
import { Role } from '@forge/shared'
import type { AuthUser, Paginated, UserAccountStatus, UserSummary } from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { AppError } from '../../utils/http-error'
import { toUserSummary } from '../auth/auth.service'
import type { CreateUserInput, ListUsersQuery, UpdateUserInput } from './users.schema'

function toPrismaRole(role: Role): PrismaRole {
  return role.toUpperCase() as PrismaRole
}

function toPrismaStatus(status: UserAccountStatus): PrismaUserStatus {
  return status.toUpperCase() as PrismaUserStatus
}

function ensureAssignableRole(actor: AuthUser, role: Role): void {
  if (actor.role === Role.Admin && (role === Role.Owner || role === Role.Admin)) {
    throw new AppError(403, 'Admins can only assign trainer and member roles.')
  }
}

function assertCanManage(actor: AuthUser, target: User): void {
  if (target.role === PrismaRole.OWNER && actor.role !== Role.Owner) {
    throw new AppError(403, 'Only an owner can manage the owner account.')
  }
  if (
    actor.role === Role.Admin &&
    target.role !== PrismaRole.TRAINER &&
    target.role !== PrismaRole.MEMBER
  ) {
    throw new AppError(403, 'Admins can only manage trainer and member accounts.')
  }
}

async function findUserOrThrow(id: string): Promise<User> {
  const user = await prisma.user.findFirst({ where: { id, deletedAt: null } })
  if (!user) {
    throw new AppError(404, 'User not found.')
  }
  return user
}

export async function listUsers(query: ListUsersQuery): Promise<Paginated<UserSummary>> {
  const where: Prisma.UserWhereInput = { deletedAt: null }

  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { email: { contains: query.search, mode: 'insensitive' } },
    ]
  }
  if (query.role) {
    where.role = toPrismaRole(query.role)
  }
  if (query.status) {
    where.status = toPrismaStatus(query.status)
  }

  const [total, users] = await prisma.$transaction([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ])

  return {
    items: users.map(toUserSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function createUser(actor: AuthUser, input: CreateUserInput): Promise<UserSummary> {
  ensureAssignableRole(actor, input.role)

  const existing = await prisma.user.findUnique({ where: { email: input.email } })
  if (existing) {
    throw new AppError(409, 'Email is already registered.')
  }

  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: await bcrypt.hash(input.password, 10),
      role: toPrismaRole(input.role),
    },
  })

  return toUserSummary(user)
}

export async function updateUser(
  actor: AuthUser,
  id: string,
  input: UpdateUserInput,
): Promise<UserSummary> {
  const target = await findUserOrThrow(id)
  assertCanManage(actor, target)

  if (input.role) {
    if (target.id === actor.id && input.role !== actor.role) {
      throw new AppError(400, 'You cannot change your own role.')
    }
    ensureAssignableRole(actor, input.role)
  }

  if (input.email && input.email !== target.email) {
    const existing = await prisma.user.findUnique({ where: { email: input.email } })
    if (existing) {
      throw new AppError(409, 'Email is already registered.')
    }
  }

  const data: Prisma.UserUpdateInput = {}
  if (input.name !== undefined) data.name = input.name
  if (input.email !== undefined) data.email = input.email
  if (input.role !== undefined) data.role = toPrismaRole(input.role)
  if (input.password !== undefined) data.passwordHash = await bcrypt.hash(input.password, 10)

  const updated = await prisma.user.update({ where: { id: target.id }, data })
  return toUserSummary(updated)
}

export async function updateUserStatus(
  actor: AuthUser,
  id: string,
  status: UserAccountStatus,
): Promise<UserSummary> {
  const target = await findUserOrThrow(id)
  assertCanManage(actor, target)

  if (target.id === actor.id && status === 'inactive') {
    throw new AppError(400, 'You cannot deactivate your own account.')
  }

  if (status === 'inactive' && target.role === PrismaRole.OWNER) {
    const otherActiveOwners = await prisma.user.count({
      where: {
        role: PrismaRole.OWNER,
        status: PrismaUserStatus.ACTIVE,
        deletedAt: null,
        id: { not: target.id },
      },
    })
    if (otherActiveOwners === 0) {
      throw new AppError(400, 'At least one active owner is required.')
    }
  }

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: { status: toPrismaStatus(status) },
  })
  return toUserSummary(updated)
}
