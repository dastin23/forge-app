import type { NextFunction, Request, Response } from 'express'
import type { ZodTypeAny } from 'zod'

interface ValidationSchemas {
  body?: ZodTypeAny
  params?: ZodTypeAny
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (schemas.body) req.body = schemas.body.parse(req.body)
      if (schemas.params) req.params = schemas.params.parse(req.params) as typeof req.params
      next()
    } catch (error) {
      next(error)
    }
  }
}
