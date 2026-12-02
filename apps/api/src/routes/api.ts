import { Router } from 'express'
import type { ApiResponse } from '@forge/shared'
import { prisma } from '../lib/prisma'

const router = Router()

router.get('/health', (_req, res) => {
  const body: ApiResponse<{ status: string }> = {
    success: true,
    data: { status: 'ok' },
  }

  res.json(body)
})

router.get('/health/db', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    const body: ApiResponse<{ status: string; database: string }> = {
      success: true,
      data: { status: 'ok', database: 'connected' },
    }
    res.json(body)
  } catch (error) {
    const body: ApiResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Database connection failed',
    }
    res.status(503).json(body)
  }
})

export default router

