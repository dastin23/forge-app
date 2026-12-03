import { periodQuerySchema } from '../../lib/period'

export const dashboardQuerySchema = periodQuerySchema

export type DashboardQuery = import('../../lib/period').PeriodQuery
