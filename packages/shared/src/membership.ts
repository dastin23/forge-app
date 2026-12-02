import type { DurationUnit, MembershipStatus, PlanStatus } from './enums'

export interface MembershipPlanSummary {
  id: string
  name: string
  duration: number
  durationUnit: DurationUnit
  price: string
  description: string | null
  status: PlanStatus
  benefits: string | null
  sessionsLimit: number | null
  freezeEligible: boolean
  createdAt: string
  updatedAt: string
}

export interface CreatePlanInput {
  name: string
  duration: number
  durationUnit: DurationUnit
  price: number
  description?: string
  status?: PlanStatus
  benefits?: string
  sessionsLimit?: number
  freezeEligible?: boolean
}

export type UpdatePlanInput = Partial<CreatePlanInput>

export interface MembershipSummary {
  id: string
  memberId: string
  memberName: string
  memberCode: string
  planId: string
  planName: string
  planPrice: string
  startDate: string
  endDate: string
  status: MembershipStatus
  activatedAt: string | null
  cancelledAt: string | null
  cancelReason: string | null
  frozenAt: string | null
  notes: string | null
  createdAt: string
}

export interface CreateMembershipInput {
  memberId: string
  planId: string
  startDate?: string
  notes?: string
}

export interface RenewMembershipInput {
  planId?: string
  startDate?: string
}

export interface CancelMembershipInput {
  reason: string
}
