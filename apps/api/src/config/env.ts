export const env = {
  get port() {
    return Number(process.env.PORT ?? 3000)
  },
  get nodeEnv() {
    return process.env.NODE_ENV ?? 'development'
  },
  get databaseUrl() {
    return process.env.DATABASE_URL ?? ''
  },
  get jwtSecret() {
    return process.env.JWT_SECRET ?? ''
  },
  get jwtExpiresIn() {
    return process.env.JWT_EXPIRES_IN ?? '1d'
  },
  get passwordResetTtlMinutes() {
    return Number(process.env.PASSWORD_RESET_TTL_MINUTES ?? 30)
  },
  get corsOrigin() {
    return process.env.CORS_ORIGIN ?? 'http://localhost:5173'
  },
}

export function assertRequiredEnv() {
  if (!env.databaseUrl) {
    console.warn('[env] DATABASE_URL is not set. Database features will fail until it is configured.')
  }
  if (!env.jwtSecret) {
    throw new Error('[env] JWT_SECRET is required.')
  }
}
