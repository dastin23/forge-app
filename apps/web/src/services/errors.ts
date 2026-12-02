import axios from 'axios'
import type { ApiResponse } from '@forge/shared'

export function getApiErrorMessage(error: unknown, fallback = 'Terjadi kesalahan.'): string {
  if (axios.isAxiosError<ApiResponse>(error)) {
    return error.response?.data?.error ?? error.message ?? fallback
  }
  if (error instanceof Error) {
    return error.message
  }
  return fallback
}
