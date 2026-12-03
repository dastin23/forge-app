import type { AttendanceMethod } from './enums'

export const AttendanceStatus = {
  CheckedIn: 'checked_in',
  CheckedOut: 'checked_out',
} as const

export type AttendanceStatus = (typeof AttendanceStatus)[keyof typeof AttendanceStatus]

export interface AttendanceSummary {
  id: string
  memberId: string
  memberName: string
  memberCode: string
  attendanceDate: string
  checkInAt: string
  checkOutAt: string | null
  method: AttendanceMethod
  status: AttendanceStatus
  durationMinutes: number | null
  recordedBy: { id: string; name: string } | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface AttendancePeriodSummary {
  total: number
  currentlyIn: number
  checkedOut: number
  uniqueMembers: number
  averageDurationMinutes: number | null
}

export interface AttendanceListResult {
  items: AttendanceSummary[]
  total: number
  page: number
  pageSize: number
  summary: AttendancePeriodSummary
}

export interface CreateAttendanceInput {
  memberId: string
  checkInAt?: string
  checkOutAt?: string
  notes?: string
}

export interface UpdateAttendanceInput {
  checkOutAt?: string | null
  notes?: string
}

export interface AttendanceQrToken {
  token: string
  expiresAt: string
  checkInUrl: string
  qrDataUrl: string
}

export interface SelfCheckInInput {
  token?: string
  notes?: string
}
