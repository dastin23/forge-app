import type { PaymentMethod, PaymentStatus } from './enums'

export interface PaymentSummary {
  id: string
  invoiceNumber: string
  membershipId: string
  memberId: string
  memberName: string
  memberCode: string
  planName: string
  amount: string
  method: PaymentMethod
  status: PaymentStatus
  paidAt: string | null
  referenceNumber: string | null
  notes: string | null
  recordedBy: { id: string; name: string } | null
  createdAt: string
}

export interface CreatePaymentInput {
  membershipId: string
  amount: number
  method: PaymentMethod
  status?: PaymentStatus
  paidAt?: string
  referenceNumber?: string
  notes?: string
}

export interface UpdatePaymentStatusInput {
  status: PaymentStatus
  referenceNumber?: string
  notes?: string
}
