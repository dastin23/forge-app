import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp } from './app'
import { assertRequiredEnv, env } from './config/env'
import { prisma } from './lib/prisma'

const envPath = resolve(process.cwd(), '.env')
if (existsSync(envPath)) {
  process.loadEnvFile(envPath)
}

assertRequiredEnv()

const app = createApp()
const server = app.listen(env.port, () => {
  console.log(`FORGE API listening on http://localhost:${env.port}`)
})

async function shutdown(signal: string) {
  console.log(`[server] ${signal} received, shutting down...`)
  server.close(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

