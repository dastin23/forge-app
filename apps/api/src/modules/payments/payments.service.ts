import {
  PaymentMethod as PrismaPaymentMethod,
  PaymentStatus as PrismaPaymentStatus,
  Prisma,
} from '@prisma/client'
import { Role } from '@forge/shared'
import type {
  AuthUser,
  Paginated,
  PaymentMethod,
  PaymentStatus,
  PaymentSummary,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { writeAudit } from '../../lib/audit'
import { notifyPaymentConfirmed, notifyPaymentPending } from '../../lib/notifications'
import { activateMembershipIfPending } from '../membership/membership.service'
import { AppError } from '../../utils/http-error'
import type {
  CreatePaymentInput,
  ListPaymentsQuery,
  UpdatePaymentStatusInput,
} from './payments.schema'

const paymentInclude = {
  member: { select: { fullName: true, memberCode: true, userId: true } },
  membership: { select: { plan: { select: { name: true } } } },
  recordedBy: { select: { id: true, name: true } },
} satisfies Prisma.PaymentInclude

type PaymentWithRelations = Prisma.PaymentGetPayload<{ include: typeof paymentInclude }>

function toPrismaPaymentStatus(status: PaymentStatus): PrismaPaymentStatus {
  return status.toUpperCase() as PrismaPaymentStatus
}

function toPrismaPaymentMethod(method: PaymentMethod): PrismaPaymentMethod {
  return method.toUpperCase() as PrismaPaymentMethod
}

function toPaymentSummary(payment: PaymentWithRelations): PaymentSummary {
  return {
    id: payment.id,
    invoiceNumber: payment.invoiceNumber,
    membershipId: payment.membershipId,
    memberId: payment.memberId,
    memberName: payment.member.fullName,
    memberCode: payment.member.memberCode,
    planName: payment.membership.plan.name,
    amount: payment.amount.toString(),
    method: payment.method.toLowerCase() as PaymentMethod,
    status: payment.status.toLowerCase() as PaymentStatus,
    paidAt: payment.paidAt?.toISOString() ?? null,
    referenceNumber: payment.referenceNumber,
    notes: payment.notes,
    recordedBy: payment.recordedBy
      ? { id: payment.recordedBy.id, name: payment.recordedBy.name }
      : null,
    createdAt: payment.createdAt.toISOString(),
  }
}

function endOfDay(value: Date): Date {
  const date = new Date(value)
  date.setHours(23, 59, 59, 999)
  return date
}

function scopeWhere(user: AuthUser): Prisma.PaymentWhereInput {
  if (user.role === Role.Member) {
    return { member: { userId: user.id } }
  }
  return {}
}

async function generateInvoiceNumber(): Promise<string> {
  const now = new Date()
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('')

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = `INV-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`
    const exists = await prisma.payment.findUnique({
      where: { invoiceNumber: candidate },
      select: { id: true },
    })
    if (!exists) return candidate
  }

  throw new AppError(500, 'Gagal membuat nomor invoice.')
}

export async function listPayments(
  user: AuthUser,
  query: ListPaymentsQuery,
): Promise<Paginated<PaymentSummary>> {
  const where: Prisma.PaymentWhereInput = { ...scopeWhere(user) }

  if (query.status) where.status = toPrismaPaymentStatus(query.status)
  if (query.method) where.method = toPrismaPaymentMethod(query.method)
  if (query.memberId) where.memberId = query.memberId
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: query.from } : {}),
      ...(query.to ? { lte: endOfDay(query.to) } : {}),
    }
  }
  if (query.search) {
    where.OR = [
      { invoiceNumber: { contains: query.search, mode: 'insensitive' } },
      { referenceNumber: { contains: query.search, mode: 'insensitive' } },
      { member: { fullName: { contains: query.search, mode: 'insensitive' } } },
      { member: { memberCode: { contains: query.search, mode: 'insensitive' } } },
    ]
  }

  const [total, payments] = await prisma.$transaction([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: paymentInclude,
    }),
  ])

  return {
    items: payments.map(toPaymentSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function getPayment(user: AuthUser, id: string): Promise<PaymentSummary> {
  const payment = await prisma.payment.findFirst({
    where: { id, ...scopeWhere(user) },
    include: paymentInclude,
  })
  if (!payment) {
    throw new AppError(404, 'Pembayaran tidak ditemukan.')
  }
  return toPaymentSummary(payment)
}

export async function createPayment(
  actor: AuthUser,
  input: CreatePaymentInput,
): Promise<PaymentSummary> {
  const membership = await prisma.membership.findUnique({
    where: { id: input.membershipId },
    include: {
      member: { select: { id: true, fullName: true, status: true, userId: true } },
      plan: { select: { name: true } },
    },
  })
  if (!membership) {
    throw new AppError(404, 'Membership tidak ditemukan.')
  }
  if (membership.member.status === 'ARCHIVED') {
    throw new AppError(400, 'Pembayaran tidak dapat dicatat untuk member yang diarsipkan.')
  }

  const status = input.status
    ? toPrismaPaymentStatus(input.status)
    : PrismaPaymentStatus.PENDING
  const paidAt = status === PrismaPaymentStatus.PAID ? (input.paidAt ?? new Date()) : null

  const payment = await prisma.payment.create({
    data: {
      invoiceNumber: await generateInvoiceNumber(),
      membershipId: membership.id,
      memberId: membership.memberId,
      amount: input.amount,
      method: toPrismaPaymentMethod(input.method),
      status,
      paidAt,
      referenceNumber: input.referenceNumber ?? null,
      notes: input.notes ?? null,
      recordedByUserId: actor.id,
    },
    include: paymentInclude,
  })

  if (status === PrismaPaymentStatus.PAID) {
    await activateMembershipIfPending(membership.id, paidAt ?? new Date())
    await notifyPaymentConfirmed({
      userId: membership.member.userId,
      paymentId: payment.id,
      invoiceNumber: payment.invoiceNumber,
      amount: payment.amount,
    })
  } else if (status === PrismaPaymentStatus.PENDING) {
    await notifyPaymentPending({
      paymentId: payment.id,
      invoiceNumber: payment.invoiceNumber,
      amount: payment.amount,
      memberName: payment.member.fullName,
      memberCode: payment.member.memberCode,
    })
  }

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Payment',
    entityId: payment.id,
    action: 'CREATE',
    after: {
      invoiceNumber: payment.invoiceNumber,
      amount: payment.amount.toString(),
      status: payment.status,
      membershipId: payment.membershipId,
    },
  })

  return toPaymentSummary(payment)
}

export async function updatePaymentStatus(
  actor: AuthUser,
  id: string,
  input: UpdatePaymentStatusInput,
): Promise<PaymentSummary> {
  const existing = await prisma.payment.findUnique({
    where: { id },
    include: paymentInclude,
  })
  if (!existing) {
    throw new AppError(404, 'Pembayaran tidak ditemukan.')
  }

  const status = toPrismaPaymentStatus(input.status)
  const data: Prisma.PaymentUpdateInput = { status }
  if (input.referenceNumber !== undefined) data.referenceNumber = input.referenceNumber
  if (input.notes !== undefined) data.notes = input.notes
  if (status === PrismaPaymentStatus.PAID) {
    data.paidAt = existing.paidAt ?? new Date()
  }

  const updated = await prisma.payment.update({
    where: { id: existing.id },
    data,
    include: paymentInclude,
  })

  if (status === PrismaPaymentStatus.PAID) {
    await activateMembershipIfPending(existing.membershipId, updated.paidAt ?? new Date())
    if (existing.status !== PrismaPaymentStatus.PAID) {
      await notifyPaymentConfirmed({
        userId: updated.member.userId,
        paymentId: updated.id,
        invoiceNumber: updated.invoiceNumber,
        amount: updated.amount,
      })
    }
  } else if (status === PrismaPaymentStatus.PENDING && existing.status !== PrismaPaymentStatus.PENDING) {
    await notifyPaymentPending({
      paymentId: updated.id,
      invoiceNumber: updated.invoiceNumber,
      amount: updated.amount,
      memberName: updated.member.fullName,
      memberCode: updated.member.memberCode,
    })
  }

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Payment',
    entityId: updated.id,
    action: status === PrismaPaymentStatus.REFUNDED ? 'REFUND' : 'STATUS_CHANGE',
    before: { status: existing.status },
    after: { status: updated.status, referenceNumber: updated.referenceNumber },
  })

  return toPaymentSummary(updated)
}
