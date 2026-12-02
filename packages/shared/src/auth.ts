import type { Role } from './roles'

export const UserAccountStatus = {
  Active: 'active',
  Inactive: 'inactive',
} as const

export type UserAccountStatus = (typeof UserAccountStatus)[keyof typeof UserAccountStatus]

export interface AuthUser {
  id: string
  email: string
  name: string
  role: Role
}

export interface LoginResult {
  token: string
  user: AuthUser
}

export interface UserSummary extends AuthUser {
  status: UserAccountStatus
  lastLoginAt: string | null
  createdAt: string
}
