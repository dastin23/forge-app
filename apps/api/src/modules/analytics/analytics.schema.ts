import { periodQuerySchema } from '../../lib/period'

export const analyticsQuerySchema = periodQuerySchema

export type AnalyticsQuery = import('../../lib/period').PeriodQuery
