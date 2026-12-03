import type { GymSetting } from '@prisma/client'
import type { GymSettings } from '@forge/shared'
import { prisma } from './prisma'

/**
 * General settings are stored as a single row. Env vars are used only to seed
 * the row the first time it is created, then the database is the source of truth.
 */
export const SETTINGS_ID = 'singleton'
export const DEFAULT_REMINDER_DAYS = [7, 3, 1, 0] as const

function envNumber(name: string, fallback: number): number {
  const value = Number(process.env[name])
  return Number.isFinite(value) ? value : fallback
}

function clampQrTtl(value: number): number {
  return Math.min(Math.max(Math.round(value), 60), 3600)
}

export function parseReminderDays(raw: string): number[] {
  const parsed = raw
    .split(',')
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value >= 0 && value <= 90)

  const unique = Array.from(new Set(parsed))
  return unique.length > 0 ? unique.sort((a, b) => b - a) : [...DEFAULT_REMINDER_DAYS]
}

function seedValues() {
  return {
    id: SETTINGS_ID,
    gymName: process.env.GYM_NAME ?? 'FORGE',
    timezone: process.env.GYM_TIMEZONE ?? 'Asia/Jakarta',
    membershipReminderDays: process.env.MEMBERSHIP_REMINDER_DAYS ?? '7,3,1,0',
    attendanceQrTtlSeconds: clampQrTtl(envNumber('ATTENDANCE_QR_TTL_SECONDS', 300)),
  }
}

export async function getGymSettingsRow(): Promise<GymSetting> {
  const existing = await prisma.gymSetting.findUnique({ where: { id: SETTINGS_ID } })
  if (existing) return existing

  return prisma.gymSetting.upsert({
    where: { id: SETTINGS_ID },
    update: {},
    create: seedValues(),
  })
}

export function toGymSettings(row: GymSetting): GymSettings {
  return {
    id: row.id,
    gymName: row.gymName,
    gymTagline: row.gymTagline,
    gymAddress: row.gymAddress,
    gymPhone: row.gymPhone,
    gymEmail: row.gymEmail,
    timezone: row.timezone,
    membershipReminderDays: parseReminderDays(row.membershipReminderDays),
    attendanceQrTtlSeconds: row.attendanceQrTtlSeconds,
    updatedAt: row.updatedAt.toISOString(),
  }
}

export async function getGymSettings(): Promise<GymSettings> {
  return toGymSettings(await getGymSettingsRow())
}

export async function getGymTimezone(): Promise<string> {
  const row = await getGymSettingsRow()
  return row.timezone || process.env.GYM_TIMEZONE || 'Asia/Jakarta'
}

export async function getAttendanceQrTtlSeconds(): Promise<number> {
  const row = await getGymSettingsRow()
  return clampQrTtl(row.attendanceQrTtlSeconds)
}

export async function getMembershipReminderDays(): Promise<number[]> {
  const row = await getGymSettingsRow()
  return parseReminderDays(row.membershipReminderDays)
}
