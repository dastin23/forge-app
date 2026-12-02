import { z } from 'zod'
import { PaymentMethod, PaymentStatus } from '@forge/shared'

const methodValues = [
  PaymentMethod.Cash,
  PaymentMethod.Transfer,
  PaymentMethod.Gateway,
  PaymentMethod.Other,
] as const

const statusValues = [
  PaymentStatus.Paid,
  PaymentStatus.Pending,
  PaymentStatus.Failed,
  PaymentStatus.Refunded,
] as const

export const listPaymentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  status: z.enum(statusValues).optional(),
  method: z.enum(methodValues).optional(),
  memberId: z.string().min(1).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
})

export const createPaymentSchema = z.object({
  membershipId: z.string().min(1),
  amount: z.coerce.number().positive('Nominal pembayaran harus lebih dari 0.'),
  method: z.enum(methodValues),
  status: z.enum(statusValues).optional(),
  paidAt: z.coerce.date().optional(),
  referenceNumber: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
})

export const updatePaymentStatusSchema = z.object({
  status: z.enum(statusValues),
  referenceNumber: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
})

export const idParamSchema = z.object({
  id: z.string().min(1),
})

export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>
export type UpdatePaymentStatusInput = z.infer<typeof updatePaymentStatusSchema>
