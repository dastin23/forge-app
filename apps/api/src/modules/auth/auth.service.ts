import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import jwt, { type SignOptions } from 'jsonwebtoken'
import { Role } from '@forge/shared'
import type { AuthUser, LoginResult, UserAccountStatus, UserSummary } from '@forge/shared'
import type { User } from '@prisma/client'
import { env } from '../../config/env'
import { prisma } from '../../lib/prisma'
import { AppError } from '../../utils/http-error'

const INVALID_CREDENTIALS = 'Invalid email or password.'

export function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role.toLowerCase() as Role,
  }
}

export function toUserSummary(user: User): UserSummary {
  return {
    ...toAuthUser(user),
    status: user.status.toLowerCase() as UserAccountStatus,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  }
}

function isUsableAccount(user: User | null): user is User {
  return Boolean(user && !user.deletedAt && user.status === 'ACTIVE')
}

export async function login(email: string, password: string): Promise<LoginResult> {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } })

  if (!isUsableAccount(user) || user.passwordHash.startsWith('PENDING')) {
    throw new AppError(401, INVALID_CREDENTIALS)
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash)
  if (!passwordMatches) {
    throw new AppError(401, INVALID_CREDENTIALS)
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  })

  const token = jwt.sign(
    {
      sub: updated.id,
      email: updated.email,
      role: toAuthUser(updated).role,
      ver: updated.tokenVersion,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'] },
  )

  return { token, user: toAuthUser(updated) }
}

export async function logout(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { tokenVersion: { increment: 1 } },
  })
}

export async function getCurrentUser(userId: string): Promise<AuthUser> {
  const user = await prisma.user.findFirst({ where: { id: userId, deletedAt: null } })
  if (!isUsableAccount(user)) {
    throw new AppError(401, 'Account is inactive.')
  }
  return toAuthUser(user)
}

export async function requestPasswordReset(email: string): Promise<{ token?: string }> {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } })

  // Always behave the same for unknown/inactive accounts to avoid account enumeration.
  if (!isUsableAccount(user)) {
    return {}
  }

  const token = crypto.randomBytes(32).toString('hex')
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  const expiresAt = new Date(Date.now() + env.passwordResetTtlMinutes * 60_000)

  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt },
    }),
  ])

  // In production the token must be delivered by email. For local development it is returned.
  return env.nodeEnv === 'production' ? {} : { token }
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } })

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError(400, 'Invalid or expired password reset token.')
  }

  const passwordHash = await bcrypt.hash(password, 10)

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ])
}
