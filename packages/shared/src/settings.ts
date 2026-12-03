export interface GymSettings {
  id: string
  gymName: string
  gymTagline: string | null
  gymAddress: string | null
  gymPhone: string | null
  gymEmail: string | null
  timezone: string
  membershipReminderDays: number[]
  attendanceQrTtlSeconds: number
  updatedAt: string
}

export interface UpdateGymSettingsInput {
  gymName?: string
  gymTagline?: string | null
  gymAddress?: string | null
  gymPhone?: string | null
  gymEmail?: string | null
  timezone?: string
  membershipReminderDays?: number[]
  attendanceQrTtlSeconds?: number
}
