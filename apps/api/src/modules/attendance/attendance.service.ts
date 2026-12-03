import jwt from 'jsonwebtoken'
import { createHmac } from 'node:crypto'
import QRCode from 'qrcode'
import {
  AttendanceMethod as PrismaAttendanceMethod,
  MembershipStatus as PrismaMembershipStatus,
  Prisma,
} from '@prisma/client'
import { Role } from '@forge/shared'
import type {
  AttendanceListResult,
  AttendanceMethod,
  AttendancePeriodSummary,
  AttendanceQrToken,
  AttendanceStatus,
  AttendanceSummary,
  AuthUser,
  SelfCheckInInput,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { env } from '../../config/env'
import { writeAudit } from '../../lib/audit'
import { AppError } from '../../utils/http-error'
import type {
  CreateAttendanceInput,
  ListAttendanceQuery,
  UpdateAttendanceInput,
} from './attendance.schema'

const GYM_TIMEZONE = process.env.GYM_TIMEZONE ?? 'Asia/Jakarta'
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000
const QR_TOKEN_TYPE = 'attendance-qr'
// QR tokens use a derived secret so they can never be replayed as auth bearer tokens.
const QR_SECRET = createHmac('sha256', env.jwtSecret)
  .update('forge-attendance-qr-v1')
  .digest('hex')
const QR_TTL_SECONDS = Math.max(
  60,
  Number(process.env.ATTENDANCE_QR_TTL_SECONDS ?? 300),
)
const PUBLIC_APP_URL = (
  process.env.PUBLIC_APP_URL ??
  process.env.CORS_ORIGIN ??
  'http://localhost:5173'
).replace(/\/+$/, '')

const attendanceInclude = {
  member: { select: { id: true, fullName: true, memberCode: true } },
  recordedBy: { select: { id: true, name: true } },
} satisfies Prisma.AttendanceInclude

type AttendanceWithRelations = Prisma.AttendanceGetPayload<{
  include: typeof attendanceInclude
}>

const dateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: GYM_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function gymDateKey(value: Date): string {
  const parts = dateKeyFormatter.formatToParts(value)
  const year = parts.find((part) => part.type === 'year')?.value ?? ''
  const month = parts.find((part) => part.type === 'month')?.value ?? ''
  const day = parts.find((part) => part.type === 'day')?.value ?? ''
  return `${year}-${month}-${day}`
}

function dateOnlyToDb(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`)
}

function dateOnlyToApi(value: Date): string {
  return value.toISOString().slice(0, 10)
}

function toPrismaMethod(method: AttendanceMethod): PrismaAttendanceMethod {
  return method.toUpperCase() as PrismaAttendanceMethod
}

function durationMinutes(checkInAt: Date, checkOutAt: Date | null): number | null {
  if (!checkOutAt) return null
  return Math.max(0, Math.round((checkOutAt.getTime() - checkInAt.getTime()) / 60000))
}

function toAttendanceSummary(attendance: AttendanceWithRelations): AttendanceSummary {
  return {
    id: attendance.id,
    memberId: attendance.memberId,
    memberName: attendance.member.fullName,
    memberCode: attendance.member.memberCode,
    attendanceDate: dateOnlyToApi(attendance.attendanceDate),
    checkInAt: attendance.checkInAt.toISOString(),
    checkOutAt: attendance.checkOutAt?.toISOString() ?? null,
    method: attendance.method.toLowerCase() as AttendanceMethod,
    status: (attendance.checkOutAt ? 'checked_out' : 'checked_in') as AttendanceStatus,
    durationMinutes: durationMinutes(attendance.checkInAt, attendance.checkOutAt),
    recordedBy: attendance.recordedBy
      ? { id: attendance.recordedBy.id, name: attendance.recordedBy.name }
      : null,
    notes: attendance.notes,
    createdAt: attendance.createdAt.toISOString(),
    updatedAt: attendance.updatedAt.toISOString(),
  }
}

function scopeWhere(user: AuthUser): Prisma.AttendanceWhereInput {
  if (user.role === Role.Trainer) {
    return { member: { assignedTrainerId: user.id } }
  }
  if (user.role === Role.Member) {
    return { member: { userId: user.id } }
  }
  return {}
}

function buildWhere(user: AuthUser, query: ListAttendanceQuery): Prisma.AttendanceWhereInput {
  const where: Prisma.AttendanceWhereInput = { ...scopeWhere(user) }

  if (query.memberId) where.memberId = query.memberId
  if (query.method) where.method = toPrismaMethod(query.method)
  if (query.status === 'checked_in') where.checkOutAt = null
  if (query.status === 'checked_out') where.checkOutAt = { not: null }
  if (query.date) where.attendanceDate = dateOnlyToDb(query.date)
  if (query.from || query.to) {
    where.attendanceDate = {
      ...(query.from ? { gte: dateOnlyToDb(query.from) } : {}),
      ...(query.to ? { lte: dateOnlyToDb(query.to) } : {}),
    }
  }
  if (query.search) {
    where.OR = [
      { member: { fullName: { contains: query.search, mode: 'insensitive' } } },
      { member: { memberCode: { contains: query.search, mode: 'insensitive' } } },
      { member: { phone: { contains: query.search, mode: 'insensitive' } } },
    ]
  }

  return where
}

function summarize(
  rows: Array<{ memberId: string; checkInAt: Date; checkOutAt: Date | null }>,
): AttendancePeriodSummary {
  const uniqueMembers = new Set<string>()
  let currentlyIn = 0
  let checkedOut = 0
  let durationTotal = 0

  for (const row of rows) {
    uniqueMembers.add(row.memberId)
    if (row.checkOutAt) {
      checkedOut += 1
      durationTotal += durationMinutes(row.checkInAt, row.checkOutAt) ?? 0
    } else {
      currentlyIn += 1
    }
  }

  return {
    total: rows.length,
    currentlyIn,
    checkedOut,
    uniqueMembers: uniqueMembers.size,
    averageDurationMinutes:
      checkedOut > 0 ? Math.round((durationTotal / checkedOut) * 10) / 10 : null,
  }
}

export async function listAttendance(
  user: AuthUser,
  query: ListAttendanceQuery,
): Promise<AttendanceListResult> {
  const where = buildWhere(user, query)
  const summarySelect = {
    memberId: true,
    checkInAt: true,
    checkOutAt: true,
  } satisfies Prisma.AttendanceSelect

  const [total, attendance, summaryRows] = await prisma.$transaction([
    prisma.attendance.count({ where }),
    prisma.attendance.findMany({
      where,
      orderBy: [{ checkInAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: attendanceInclude,
    }),
    prisma.attendance.findMany({ where, select: summarySelect }),
  ])

  return {
    items: attendance.map(toAttendanceSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
    summary: summarize(summaryRows),
  }
}

export async function getAttendance(user: AuthUser, id: string): Promise<AttendanceSummary> {
  const attendance = await prisma.attendance.findFirst({
    where: { id, ...scopeWhere(user) },
    include: attendanceInclude,
  })
  if (!attendance) {
    throw new AppError(404, 'Attendance tidak ditemukan.')
  }
  return toAttendanceSummary(attendance)
}

async function findCheckInMember(memberId: string): Promise<{
  id: string
  fullName: string
  memberCode: string
}> {
  const member = await prisma.member.findFirst({
    where: { id: memberId, deletedAt: null },
    select: { id: true, fullName: true, memberCode: true, status: true },
  })
  if (!member) {
    throw new AppError(404, 'Member tidak ditemukan.')
  }
  if (member.status === 'ARCHIVED') {
    throw new AppError(400, 'Member yang diarsipkan tidak dapat melakukan check-in.')
  }
  return { id: member.id, fullName: member.fullName, memberCode: member.memberCode }
}

async function assertActiveMembership(memberId: string, now: Date): Promise<void> {
  const activeMembership = await prisma.membership.findFirst({
    where: {
      memberId,
      status: PrismaMembershipStatus.ACTIVE,
      endDate: { gte: now },
    },
    select: { id: true },
  })
  if (!activeMembership) {
    throw new AppError(
      400,
      'Member belum memiliki membership aktif. Aktifkan membership terlebih dahulu.',
    )
  }
}

async function recordCheckIn(
  actor: AuthUser,
  member: { id: string; fullName: string; memberCode: string },
  method: PrismaAttendanceMethod,
  checkInAt: Date,
  checkOutAt: Date | null,
  notes: string | null,
): Promise<AttendanceSummary> {
  const now = new Date()

  if (checkInAt.getTime() > now.getTime() + FUTURE_TOLERANCE_MS) {
    throw new AppError(400, 'Waktu check-in tidak boleh di masa depan.')
  }

  if (checkOutAt) {
    if (checkOutAt.getTime() < checkInAt.getTime()) {
      throw new AppError(400, 'Waktu check-out harus setelah check-in.')
    }
    if (checkOutAt.getTime() > now.getTime() + FUTURE_TOLERANCE_MS) {
      throw new AppError(400, 'Waktu check-out tidak boleh di masa depan.')
    }
  }

  const attendanceDate = dateOnlyToDb(gymDateKey(checkInAt))
  const existing = await prisma.attendance.findUnique({
    where: { memberId_attendanceDate: { memberId: member.id, attendanceDate } },
    select: { id: true },
  })
  if (existing) {
    throw new AppError(409, 'Member sudah memiliki attendance pada tanggal tersebut.')
  }

  try {
    const attendance = await prisma.attendance.create({
      data: {
        memberId: member.id,
        attendanceDate,
        checkInAt,
        checkOutAt,
        method,
        recordedByUserId: actor.id,
        notes,
      },
      include: attendanceInclude,
    })

    await writeAudit({
      actorUserId: actor.id,
      entity: 'Attendance',
      entityId: attendance.id,
      action: 'CREATE',
      after: {
        memberId: member.id,
        attendanceDate: dateOnlyToApi(attendanceDate),
        checkInAt: attendance.checkInAt.toISOString(),
        checkOutAt: attendance.checkOutAt?.toISOString() ?? null,
        method: attendance.method,
      },
    })

    return toAttendanceSummary(attendance)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(409, 'Member sudah memiliki attendance pada tanggal tersebut.')
    }
    throw error
  }
}

export async function createAttendance(
  actor: AuthUser,
  input: CreateAttendanceInput,
): Promise<AttendanceSummary> {
  const now = new Date()
  const member = await findCheckInMember(input.memberId)
  await assertActiveMembership(member.id, now)

  return recordCheckIn(
    actor,
    member,
    PrismaAttendanceMethod.MANUAL,
    input.checkInAt ?? now,
    input.checkOutAt ?? null,
    input.notes ?? null,
  )
}

function verifyQrToken(token: string): void {
  try {
    const payload = jwt.verify(token, QR_SECRET) as jwt.JwtPayload
    if (payload.type !== QR_TOKEN_TYPE) {
      throw new Error('Unexpected token type')
    }
  } catch {
    throw new AppError(400, 'QR check-in tidak valid atau sudah kedaluwarsa.')
  }
}

export async function selfCheckIn(
  actor: AuthUser,
  input: SelfCheckInInput,
): Promise<AttendanceSummary> {
  const member = await prisma.member.findFirst({
    where: { userId: actor.id, deletedAt: null },
    select: { id: true, fullName: true, memberCode: true, status: true },
  })
  if (!member) {
    throw new AppError(403, 'Profil member untuk akun ini tidak ditemukan.')
  }
  if (member.status === 'ARCHIVED') {
    throw new AppError(400, 'Member yang diarsipkan tidak dapat melakukan check-in.')
  }

  const now = new Date()
  let method: PrismaAttendanceMethod = PrismaAttendanceMethod.SELF
  if (input.token) {
    verifyQrToken(input.token)
    method = PrismaAttendanceMethod.QR
  }

  await assertActiveMembership(member.id, now)

  return recordCheckIn(
    actor,
    { id: member.id, fullName: member.fullName, memberCode: member.memberCode },
    method,
    now,
    null,
    input.notes ?? null,
  )
}

export async function generateAttendanceQrToken(): Promise<AttendanceQrToken> {
  const issuedAt = new Date()
  const expiresAt = new Date(issuedAt.getTime() + QR_TTL_SECONDS * 1000)
  const token = jwt.sign(
    { type: QR_TOKEN_TYPE, gym: 'forge' },
    QR_SECRET,
    { expiresIn: QR_TTL_SECONDS },
  )
  const checkInUrl = `${PUBLIC_APP_URL}/attendance?checkin=${encodeURIComponent(token)}`
  const qrDataUrl = await QRCode.toDataURL(checkInUrl, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 320,
  })

  return {
    token,
    expiresAt: expiresAt.toISOString(),
    checkInUrl,
    qrDataUrl,
  }
}

export async function updateAttendance(
  actor: AuthUser,
  id: string,
  input: UpdateAttendanceInput,
): Promise<AttendanceSummary> {
  const existing = await prisma.attendance.findUnique({
    where: { id },
    include: attendanceInclude,
  })
  if (!existing) {
    throw new AppError(404, 'Attendance tidak ditemukan.')
  }

  const now = new Date()
  const data: Prisma.AttendanceUpdateInput = {}
  let nextCheckOutAt = existing.checkOutAt

  if (input.checkOutAt !== undefined) {
    nextCheckOutAt = input.checkOutAt
    if (nextCheckOutAt && nextCheckOutAt.getTime() < existing.checkInAt.getTime()) {
      throw new AppError(400, 'Waktu check-out harus setelah check-in.')
    }
    if (nextCheckOutAt && nextCheckOutAt.getTime() > now.getTime() + FUTURE_TOLERANCE_MS) {
      throw new AppError(400, 'Waktu check-out tidak boleh di masa depan.')
    }
    data.checkOutAt = nextCheckOutAt
  }
  if (input.notes !== undefined) data.notes = input.notes

  const attendance = await prisma.attendance.update({
    where: { id: existing.id },
    data,
    include: attendanceInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Attendance',
    entityId: attendance.id,
    action: 'UPDATE',
    before: {
      checkOutAt: existing.checkOutAt?.toISOString() ?? null,
      notes: existing.notes,
    },
    after: {
      checkOutAt: attendance.checkOutAt?.toISOString() ?? null,
      notes: attendance.notes,
    },
  })

  return toAttendanceSummary(attendance)
}
