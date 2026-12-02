import type { NextFunction, Request, Response } from 'express'
import { Prisma } from '@prisma/client'
import { ZodError } from 'zod'
import type { ApiResponse } from '@forge/shared'
import { AppError } from '../utils/http-error'

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (error instanceof ZodError) {
    const message = error.issues
      .map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`)
      .join('; ')
    const body: ApiResponse = { success: false, error: message }
    return res.status(400).json(body)
  }

  if (error instanceof AppError) {
    const body: ApiResponse = { success: false, error: error.message }
    return res.status(error.statusCode).json(body)
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      const body: ApiResponse = { success: false, error: 'A record with this value already exists.' }
      return res.status(409).json(body)
    }
    if (error.code === 'P2025') {
      const body: ApiResponse = { success: false, error: 'Record not found.' }
      return res.status(404).json(body)
    }
  }

  console.error('[api] Unhandled error', error)
  const body: ApiResponse = { success: false, error: 'Internal server error.' }
  return res.status(500).json(body)
}
