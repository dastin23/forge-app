import type { GymSetting, Prisma } from '@prisma/client'
import type { AuthUser, GymSettings } from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { writeAudit } from '../../lib/audit'
import {
  getGymSettings,
  getGymSettingsRow,
  SETTINGS_ID,
  toGymSettings,
} from '../../lib/settings'
import type { UpdateGymSettingsSchemaInput } from './settings.schema'

function normalizeOptional(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function snapshot(row: GymSetting): Prisma.InputJsonObject {
  return {
    gymName: row.gymName,
    gymTagline: row.gymTagline,
    gymAddress: row.gymAddress,
    gymPhone: row.gymPhone,
    gymEmail: row.gymEmail,
    timezone: row.timezone,
    membershipReminderDays: row.membershipReminderDays,
    attendanceQrTtlSeconds: row.attendanceQrTtlSeconds,
  }
}

export async function readGymSettings(): Promise<GymSettings> {
  return getGymSettings()
}

export async function updateGymSettings(
  actor: AuthUser,
  input: UpdateGymSettingsSchemaInput,
): Promise<GymSettings> {
  const before = await getGymSettingsRow()
  const data: Prisma.GymSettingUpdateInput = {}

  if (input.gymName !== undefined) data.gymName = input.gymName
  if (input.gymTagline !== undefined) data.gymTagline = normalizeOptional(input.gymTagline)
  if (input.gymAddress !== undefined) data.gymAddress = normalizeOptional(input.gymAddress)
  if (input.gymPhone !== undefined) data.gymPhone = normalizeOptional(input.gymPhone)
  if (input.gymEmail !== undefined) data.gymEmail = normalizeOptional(input.gymEmail)
  if (input.timezone !== undefined) data.timezone = input.timezone
  if (input.membershipReminderDays !== undefined) {
    const days = Array.from(new Set(input.membershipReminderDays)).sort((a, b) => b - a)
    data.membershipReminderDays = days.join(',')
  }
  if (input.attendanceQrTtlSeconds !== undefined) {
    data.attendanceQrTtlSeconds = input.attendanceQrTtlSeconds
  }

  const updated = await prisma.gymSetting.update({
    where: { id: SETTINGS_ID },
    data,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'GymSetting',
    entityId: updated.id,
    action: 'UPDATE',
    before: snapshot(before),
    after: snapshot(updated),
  })

  return toGymSettings(updated)
}
