<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ArrowLeft, CheckCircle2, Dumbbell } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { getApiErrorMessage } from '@/services/errors'

const auth = useAuthStore()
const route = useRoute()

const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const password = ref('')
const confirmPassword = ref('')
const error = ref('')
const success = ref(false)
const submitting = ref(false)

async function submit(): Promise<void> {
  if (submitting.value) return
  error.value = ''

  if (!token.value) {
    error.value = 'Token reset password tidak ditemukan pada tautan.'
    return
  }
  if (password.value.length < 8) {
    error.value = 'Password minimal 8 karakter.'
    return
  }
  if (password.value !== confirmPassword.value) {
    error.value = 'Konfirmasi password tidak cocok.'
    return
  }

  submitting.value = true
  try {
    await auth.resetPassword(token.value, password.value)
    success.value = true
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mereset password.')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-forge-light px-5 py-10">
    <div class="w-full max-w-md">
      <div class="mb-8 flex items-center justify-center gap-3">
        <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-forge-teal text-white">
          <Dumbbell class="h-5 w-5" />
        </div>
        <div>
          <p class="font-heading text-lg font-bold text-forge-black">FORGE</p>
          <p class="text-[11px] uppercase tracking-[0.2em] text-forge-slate">
            Built Through Progress
          </p>
        </div>
      </div>

      <div class="rounded-2xl border border-black/5 bg-white p-6 shadow-sm sm:p-8">
        <template v-if="success">
          <div class="flex flex-col items-center text-center">
            <CheckCircle2 class="h-12 w-12 text-forge-success" />
            <h1 class="mt-4 font-heading text-2xl font-bold text-forge-black">
              Password berhasil direset
            </h1>
            <p class="mt-2 text-sm text-forge-slate">
              Silakan masuk kembali menggunakan password baru Anda.
            </p>
            <RouterLink
              :to="{ name: 'login' }"
              class="mt-6 inline-flex items-center justify-center rounded-xl bg-forge-teal px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
            >
              Masuk ke FORGE
            </RouterLink>
          </div>
        </template>

        <template v-else>
          <h1 class="font-heading text-2xl font-bold text-forge-black">Reset password</h1>
          <p class="mt-1 text-sm text-forge-slate">
            Buat password baru untuk akun Anda.
          </p>

          <form class="mt-6 space-y-4" @submit.prevent="submit">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="password">
                Password baru
              </label>
              <input
                id="password"
                v-model="password"
                type="password"
                required
                minlength="8"
                autocomplete="new-password"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
                placeholder="Minimal 8 karakter"
              />
            </div>

            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="confirm">
                Konfirmasi password
              </label>
              <input
                id="confirm"
                v-model="confirmPassword"
                type="password"
                required
                autocomplete="new-password"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
                placeholder="Ulangi password baru"
              />
            </div>

            <p
              v-if="error"
              class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {{ error }}
            </p>

            <button
              type="submit"
              :disabled="submitting"
              class="flex w-full items-center justify-center rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ submitting ? 'Memproses...' : 'Simpan password baru' }}
            </button>
          </form>

          <RouterLink
            :to="{ name: 'login' }"
            class="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-forge-slate hover:text-forge-black"
          >
            <ArrowLeft class="h-4 w-4" />
            Kembali ke login
          </RouterLink>
        </template>
      </div>
    </div>
  </div>
</template>
