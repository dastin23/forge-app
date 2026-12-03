export interface BodyMetricMember {
  id: string
  fullName: string
  memberCode: string
}

export interface BodyMetricSummary {
  id: string
  memberId: string
  memberName: string
  memberCode: string
  measuredAt: string
  weightKg: string
  heightCm: string
  waistCm: string | null
  chestCm: string | null
  armsCm: string | null
  thighCm: string | null
  bodyFatPercent: string | null
  recordedBy: { id: string; name: string } | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface BodyMetricListResult {
  member: BodyMetricMember
  items: BodyMetricSummary[]
  total: number
  page: number
  pageSize: number
}

export interface BodyMetricTrendPoint {
  measuredAt: string
  weightKg: string
  heightCm: string
  bodyFatPercent: string | null
}

export interface BodyMetricTrendResult {
  points: BodyMetricTrendPoint[]
  latest: BodyMetricSummary | null
  previous: BodyMetricSummary | null
}

export interface CreateBodyMetricInput {
  memberId: string
  measuredAt: string
  weightKg: number
  heightCm: number
  waistCm?: number
  chestCm?: number
  armsCm?: number
  thighCm?: number
  bodyFatPercent?: number
  notes?: string
}

export interface UpdateBodyMetricInput {
  measuredAt?: string
  weightKg?: number
  heightCm?: number
  waistCm?: number | null
  chestCm?: number | null
  armsCm?: number | null
  thighCm?: number | null
  bodyFatPercent?: number | null
  notes?: string
}
