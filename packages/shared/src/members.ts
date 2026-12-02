import type { MemberGender, MemberStatus, MembershipStatus } from './enums'

export interface ActiveMembershipSummary {
  id: string
  planName: string
  status: MembershipStatus
  startDate: string
  endDate: string
}

export interface MemberSummary {
  id: string
  memberCode: string
  userId: string | null
  fullName: string
  email: string | null
  phone: string
  gender: MemberGender | null
  birthDate: string | null
  address: string | null
  photoUrl: string | null
  joinDate: string
  status: MemberStatus
  emergencyContact: string | null
  notes: string | null
  assignedTrainer: { id: string; name: string } | null
  activeMembership: ActiveMembershipSummary | null
  createdAt: string
  updatedAt: string
}

export interface CreateMemberInput {
  fullName: string
  email?: string
  phone: string
  gender?: MemberGender
  birthDate?: string
  address?: string
  photoUrl?: string
  joinDate?: string
  status?: MemberStatus
  emergencyContact?: string
  notes?: string
  assignedTrainerId?: string
  userId?: string
}

export type UpdateMemberInput = Partial<CreateMemberInput>

export interface TrainerOption {
  id: string
  name: string
  email: string
}

export interface LinkableMemberUser {
  id: string
  name: string
  email: string
}
