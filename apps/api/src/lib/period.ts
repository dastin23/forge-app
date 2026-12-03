import { z } from 'zod'
import type {
  DashboardPeriodPreset,
  DashboardSeriesPoint,
} from '@forge/shared'

const GYM_TIMEZONE = process.env.GYM_TIMEZONE ?? 'Asia/Jakarta'
const DAY_MS = 24 * 60 * 60 * 1000

const dayLabelFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

const monthLabelFormatter = new Intl.DateTimeFormat('id-ID', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
})

export function gymDateKey(value: Date, timeZone: string = GYM_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value)
  const year = parts.find((part) => part.type === 'year')?.value ?? ''
  const month = parts.find((part) => part.type === 'month')?.value ?? ''
  const day = parts.find((part) => part.type === 'day')?.value ?? ''
  return `${year}-${month}-${day}`
}

export function dateOnlyToDb(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`)
}

export function dateOnlyToApi(value: Date): string {
  return value.toISOString().slice(0, 10)
}

export function addDays(value: Date, days: number): Date {
  const date = new Date(value)
  date.setUTCDate(date.getUTCDate() + days)
  return date
}

export function endOfDate(value: Date): Date {
  const date = new Date(value)
  date.setUTCHours(23, 59, 59, 999)
  return date
}

export function startOfMonth(value: Date): Date {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), 1))
}

export function startOfUtcWeek(value: Date): Date {
  const start = new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
  )
  const day = start.getUTCDay()
  start.setUTCDate(start.getUTCDate() - ((day + 6) % 7))
  return start
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS)
}

export const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD.')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }, 'Tanggal tidak valid.')

const presetValues = ['7d', '30d', '90d', '12m'] as const

export const periodQuerySchema = z
  .object({
    preset: z.enum(presetValues).default('30d'),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
  })
  .refine((data) => (!data.from && !data.to) || (Boolean(data.from) && Boolean(data.to)), {
    message: 'Parameter from dan to harus diisi bersamaan.',
    path: ['from'],
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: 'Tanggal awal harus sebelum tanggal akhir.',
    path: ['from'],
  })

export type PeriodQuery = z.infer<typeof periodQuerySchema>

export type SeriesGranularity = 'day' | 'month'

export interface ResolvedPeriod {
  preset: DashboardPeriodPreset
  from: string
  to: string
  fromDate: Date
  toDate: Date
  fromStart: Date
  toEnd: Date
  granularity: SeriesGranularity
  todayKey: string
  todayDate: Date
}

export function resolvePeriod(
  query: PeriodQuery,
  timeZone: string = GYM_TIMEZONE,
): ResolvedPeriod {
  const todayKey = gymDateKey(new Date(), timeZone)
  const todayDate = dateOnlyToDb(todayKey)

  let preset: DashboardPeriodPreset = query.preset
  let fromDate: Date
  let toDate: Date

  if (query.from && query.to) {
    preset = 'custom'
    fromDate = dateOnlyToDb(query.from)
    toDate = dateOnlyToDb(query.to)
  } else if (query.preset === '7d') {
    fromDate = addDays(todayDate, -6)
    toDate = todayDate
  } else if (query.preset === '90d') {
    fromDate = addDays(todayDate, -89)
    toDate = todayDate
  } else if (query.preset === '12m') {
    fromDate = new Date(
      Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() - 11, 1),
    )
    toDate = todayDate
  } else {
    fromDate = addDays(todayDate, -29)
    toDate = todayDate
  }

  const spanDays = Math.round((toDate.getTime() - fromDate.getTime()) / DAY_MS) + 1
  const granularity: SeriesGranularity =
    preset === '12m' || spanDays > 62 ? 'month' : 'day'

  return {
    preset,
    from: dateOnlyToApi(fromDate),
    to: dateOnlyToApi(toDate),
    fromDate,
    toDate,
    fromStart: dateOnlyToDb(dateOnlyToApi(fromDate)),
    toEnd: endOfDate(toDate),
    granularity,
    todayKey,
    todayDate,
  }
}

export interface SeriesBucket {
  key: string
  date: string
  label: string
}

export function buildBuckets(
  fromDate: Date,
  toDate: Date,
  granularity: SeriesGranularity,
): SeriesBucket[] {
  const buckets: SeriesBucket[] = []

  if (granularity === 'month') {
    const cursor = new Date(
      Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), 1),
    )
    const end = new Date(Date.UTC(toDate.getUTCFullYear(), toDate.getUTCMonth(), 1))
    while (cursor.getTime() <= end.getTime()) {
      const key = cursor.toISOString().slice(0, 7)
      buckets.push({
        key,
        date: `${key}-01`,
        label: monthLabelFormatter.format(cursor),
      })
      cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    }
    return buckets
  }

  const cursor = new Date(fromDate)
  while (cursor.getTime() <= toDate.getTime()) {
    const key = cursor.toISOString().slice(0, 10)
    buckets.push({ key, date: key, label: dayLabelFormatter.format(cursor) })
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return buckets
}

export function bucketKeyFor(
  value: Date,
  granularity: SeriesGranularity,
): string {
  return granularity === 'month'
    ? value.toISOString().slice(0, 7)
    : value.toISOString().slice(0, 10)
}

export function buildSeries(
  buckets: SeriesBucket[],
  granularity: SeriesGranularity,
  rows: Array<Date>,
  valueFor: (date: Date) => number = () => 1,
): DashboardSeriesPoint[] {
  const counts = new Map<string, number>()
  for (const bucket of buckets) counts.set(bucket.key, 0)

  for (const date of rows) {
    const key = bucketKeyFor(date, granularity)
    if (counts.has(key)) {
      counts.set(key, (counts.get(key) ?? 0) + valueFor(date))
    }
  }

  return buckets.map((bucket) => ({
    date: bucket.date,
    label: bucket.label,
    value: counts.get(bucket.key) ?? 0,
  }))
}
