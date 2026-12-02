import type { NextFunction, Request, RequestHandler, Response } from 'express'
import jwt from 'jsonwebtoken'
import type { Role } from '@forge/shared'
import { env } from '../config/env'
import { prisma } from '../lib/prisma'
import { toAuthUser } from '../modules/auth/auth.service'
import { AppError } from '../utils/http-error'

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer ')) {
      throw new AppError(401, 'Authentication required.')
    }

    const token = header.slice('Bearer '.length)
    const payload = jwt.verify(token, env.jwtSecret) as jwt.JwtPayload

    if (!payload.sub) {
      throw new AppError(401, 'Invalid authentication token.')
    }

    const user = await prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
    })

    if (!user || user.status !== 'ACTIVE') {
      throw new AppError(401, 'Account is inactive.')
    }

    const tokenVersion = typeof payload.ver === 'number' ? payload.ver : -1
    if (tokenVersion !== user.tokenVersion) {
      throw new AppError(401, 'Session has been revoked. Please sign in again.')
    }

    req.user = toAuthUser(user)
    next()
  } catch (error) {
    if (error instanceof AppError) {
      next(error)
      return
    }
    if (error instanceof jwt.TokenExpiredError) {
      next(new AppError(401, 'Session expired. Please sign in again.'))
      return
    }
    if (error instanceof jwt.JsonWebTokenError) {
      next(new AppError(401, 'Invalid authentication token.'))
      return
    }
    next(error)
  }
}

export function authorize(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required.'))
      return
    }
    if (roles.length > 0 && !roles.includes(req.user.role)) {
      next(new AppError(403, 'You do not have permission to perform this action.'))
      return
    }
    next()
  }
}
