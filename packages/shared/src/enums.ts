export const MemberStatus = {
  Active: 'active',
  Inactive: 'inactive',
  Suspended: 'suspended',
  Archived: 'archived',
} as const

export type MemberStatus = (typeof MemberStatus)[keyof typeof MemberStatus]

export const MemberGender = {
  Male: 'male',
  Female: 'female',
  Other: 'other',
} as const

export type MemberGender = (typeof MemberGender)[keyof typeof MemberGender]

export const MembershipStatus = {
  Pending: 'pending',
  Active: 'active',
  Expired: 'expired',
  Cancelled: 'cancelled',
  Frozen: 'frozen',
} as const

export type MembershipStatus = (typeof MembershipStatus)[keyof typeof MembershipStatus]

export const DurationUnit = {
  Days: 'days',
  Weeks: 'weeks',
  Months: 'months',
} as const

export type DurationUnit = (typeof DurationUnit)[keyof typeof DurationUnit]

export const PlanStatus = {
  Active: 'active',
  Inactive: 'inactive',
} as const

export type PlanStatus = (typeof PlanStatus)[keyof typeof PlanStatus]

export const PaymentStatus = {
  Paid: 'paid',
  Pending: 'pending',
  Failed: 'failed',
  Refunded: 'refunded',
} as const

export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus]

export const PaymentMethod = {
  Cash: 'cash',
  Transfer: 'transfer',
  Gateway: 'gateway',
  Other: 'other',
} as const

export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod]
