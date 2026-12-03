import { z } from 'zod'

const timezoneSchema = z
  .string()
  .trim()
  .min(1, 'Zona waktu wajib diisi.')
  .max(60)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: value })
      return true
    } catch {
      return false
    }
  }, 'Zona waktu tidak valid.')

export const updateGymSettingsSchema = z
  .object({
    gymName: z.string().trim().min(1, 'Nama gym wajib diisi.').max(120).optional(),
    gymTagline: z.string().trim().max(160).nullable().optional(),
    gymAddress: z.string().trim().max(500).nullable().optional(),
    gymPhone: z.string().trim().max(40).nullable().optional(),
    gymEmail: z
      .union([z.string().trim().email('Email tidak valid.'), z.literal(''), z.null()])
      .optional(),
    timezone: timezoneSchema.optional(),
    membershipReminderDays: z
      .array(z.number().int().min(0).max(90))
      .min(1, 'Minimal satu jadwal pengingat.')
      .max(15)
      .optional(),
    attendanceQrTtlSeconds: z.number().int().min(60).max(3600).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu pengaturan harus diubah.',
  })

export type UpdateGymSettingsSchemaInput = z.infer<typeof updateGymSettingsSchema>
