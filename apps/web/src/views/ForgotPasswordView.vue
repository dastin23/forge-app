<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowLeft, Dumbbell } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { getApiErrorMessage } from '@/services/errors'

const auth = useAuthStore()

const email = ref('')
const message = ref('')
const devToken = ref('')
const error = ref('')
const submitting = ref(false)

async function submit(): Promise<void> {
  if (submitting.value) return
  error.value = ''
  message.value = ''
  devToken.value = ''
  submitting.value = true
  try {
    const result = await auth.requestPasswordReset(email.value)
    message.value =
      'Jika email terdaftar, permintaan reset password telah dibuat. Periksa inbox email Anda.'
    devToken.value = result.token ?? ''
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengirim permintaan reset password.')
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
        <h1 class="font-heading text-2xl font-bold text-forge-black">Lupa password</h1>
        <p class="mt-1 text-sm text-forge-slate">
          Masukkan email akun Anda. Kami akan membuat permintaan reset password.
        </p>

        <form class="mt-6 space-y-4" @submit.prevent="submit">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="email">
              Email
            </label>
            <input
              id="email"
              v-model="email"
              type="email"
              required
              autocomplete="email"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="nama@email.com"
            />
          </div>

          <p
            v-if="error"
            class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {{ error }}
          </p>

          <p
            v-if="message"
            class="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700"
          >
            {{ message }}
          </p>

          <div
            v-if="devToken"
            class="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800"
          >
            <p class="font-semibold">Mode development</p>
            <p class="mt-1 text-xs">
              Token reset dikembalikan oleh API karena email belum dikonfigurasi.
            </p>
            <RouterLink
              :to="{ name: 'reset-password', query: { token: devToken } }"
              class="mt-2 inline-block text-xs font-semibold text-amber-900 underline"
            >
              Buka halaman reset password →
            </RouterLink>
          </div>

          <button
            type="submit"
            :disabled="submitting"
            class="flex w-full items-center justify-center rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {{ submitting ? 'Memproses...' : 'Kirim permintaan reset' }}
          </button>
        </form>

        <RouterLink
          :to="{ name: 'login' }"
          class="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-forge-slate hover:text-forge-black"
        >
          <ArrowLeft class="h-4 w-4" />
          Kembali ke login
        </RouterLink>
      </div>
    </div>
  </div>
</template>
