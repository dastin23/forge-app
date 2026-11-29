import { Router } from 'express'
import type { ApiResponse } from '@forge/shared'

const router = Router()

router.get('/health', (_req, res) => {
  const body: ApiResponse<{ status: string }> = {
    success: true,
    data: { status: 'ok' },
  }

  res.json(body)
})

export default router
