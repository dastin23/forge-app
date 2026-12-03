import { z } from 'zod'

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
})

export const notificationIdParamSchema = z.object({
  id: z.string().min(1),
})

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>
