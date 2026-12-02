import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { ApiResponse, AuthUser, LoginResult } from '@forge/shared'
import { api } from '@/services/api'
import { tokenStorage } from '@/services/token'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(tokenStorage.get())
  const user = ref<AuthUser | null>(null)
  const loading = ref(false)

  const isAuthenticated = computed(() => Boolean(token.value && user.value))
  const role = computed(() => user.value?.role ?? null)

  function setSession(nextToken: string, nextUser: AuthUser): void {
    token.value = nextToken
    user.value = nextUser
    tokenStorage.set(nextToken)
  }

  function clearSession(): void {
    token.value = null
    user.value = null
    tokenStorage.clear()
  }

  async function login(email: string, password: string): Promise<void> {
    loading.value = true
    try {
      const { data } = await api.post<ApiResponse<LoginResult>>('/auth/login', {
        email,
        password,
      })
      if (!data.success || !data.data) {
        throw new Error(data.error ?? 'Login gagal.')
      }
      setSession(data.data.token, data.data.user)
    } finally {
      loading.value = false
    }
  }

  async function fetchMe(): Promise<AuthUser | null> {
    if (!token.value) return null
    try {
      const { data } = await api.get<ApiResponse<AuthUser>>('/auth/me')
      if (data.success && data.data) {
        user.value = data.data
        return data.data
      }
      clearSession()
      return null
    } catch {
      clearSession()
      return null
    }
  }

  async function logout(): Promise<void> {
    try {
      await api.post('/auth/logout')
    } catch {
      // The API is stateless; clearing the local session is always safe.
    } finally {
      clearSession()
    }
  }

  async function requestPasswordReset(email: string): Promise<{ token?: string }> {
    const { data } = await api.post<ApiResponse<{ token?: string }>>(
      '/auth/password-reset/request',
      { email },
    )
    if (!data.success) {
      throw new Error(data.error ?? 'Gagal mengirim permintaan reset.')
    }
    return data.data ?? {}
  }

  async function resetPassword(resetToken: string, password: string): Promise<void> {
    const { data } = await api.post<ApiResponse>('/auth/password-reset/confirm', {
      token: resetToken,
      password,
    })
    if (!data.success) {
      throw new Error(data.error ?? 'Gagal mereset password.')
    }
  }

  return {
    token,
    user,
    loading,
    isAuthenticated,
    role,
    login,
    logout,
    fetchMe,
    requestPasswordReset,
    resetPassword,
    clearSession,
  }
})
