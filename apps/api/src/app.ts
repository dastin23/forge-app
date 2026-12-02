import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import type { ApiResponse } from '@forge/shared'
import apiRouter from './routes/api'
import { env } from './config/env'
import { errorHandler } from './middleware/error-handler'

export function createApp() {
  const app = express()

  app.use(helmet())
  app.use(cors({ origin: env.corsOrigin }))
  app.use(express.json({ limit: '1mb' }))

  app.use('/api', apiRouter)

  app.use((_req, res) => {
    const body: ApiResponse = { success: false, error: 'Not found.' }
    res.status(404).json(body)
  })

  app.use(errorHandler)

  return app
}
