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
}

export function assertRequiredEnv() {
  if (!env.databaseUrl) {
    console.warn('[env] DATABASE_URL is not set. Database features will fail until it is configured.')
  }
}

