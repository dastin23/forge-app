import { z } from 'zod'

const dateOnly = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD.')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }, 'Tanggal tidak valid.')

const circumference = z.coerce.number().min(1).max(300)
const optionalCircumference = circumference.optional()

export const listBodyMetricsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    memberId: z.string().min(1).optional(),
    from: dateOnly.optional(),
    to: dateOnly.optional(),
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: 'Tanggal awal harus sebelum tanggal akhir.',
    path: ['from'],
  })

export const bodyMetricTrendQuerySchema = z.object({
  memberId: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(3).max(52).default(12),
})

export const createBodyMetricSchema = z.object({
  memberId: z.string().min(1),
  measuredAt: dateOnly,
  weightKg: z.coerce.number().min(1, 'Berat badan minimal 1 kg.').max(500),
  heightCm: z.coerce.number().min(30, 'Tinggi badan minimal 30 cm.').max(300),
  waistCm: optionalCircumference,
  chestCm: optionalCircumference,
  armsCm: optionalCircumference,
  thighCm: optionalCircumference,
  bodyFatPercent: z.coerce.number().min(1).max(75).optional(),
  notes: z.string().trim().max(500).optional(),
})

const updateCircumference = z.union([circumference, z.null()]).optional()
const updateBodyFat = z.union([z.coerce.number().min(1).max(75), z.null()]).optional()

export const updateBodyMetricSchema = z
  .object({
    measuredAt: dateOnly.optional(),
    weightKg: z.coerce.number().min(1, 'Berat badan minimal 1 kg.').max(500).optional(),
    heightCm: z.coerce.number().min(30, 'Tinggi badan minimal 30 cm.').max(300).optional(),
    waistCm: updateCircumference,
    chestCm: updateCircumference,
    armsCm: updateCircumference,
    thighCm: updateCircumference,
    bodyFatPercent: updateBodyFat,
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Minimal satu field harus diisi.',
  })

export const idParamSchema = z.object({
  id: z.string().min(1),
})

export type ListBodyMetricsQuery = z.infer<typeof listBodyMetricsQuerySchema>
export type BodyMetricTrendQuery = z.infer<typeof bodyMetricTrendQuerySchema>
export type CreateBodyMetricInput = z.infer<typeof createBodyMetricSchema>
export type UpdateBodyMetricInput = z.infer<typeof updateBodyMetricSchema>
