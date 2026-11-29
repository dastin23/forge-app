export const Role = {
  Owner: 'owner',
  Admin: 'admin',
  Trainer: 'trainer',
  Member: 'member',
} as const

export type Role = (typeof Role)[keyof typeof Role]
