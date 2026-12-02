<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Dumbbell, ShieldCheck } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { getApiErrorMessage } from '@/services/errors'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const email = ref('')
const password = ref('')
const error = ref('')
const submitting = ref(false)

function redirectTarget(): string {
  const value = route.query.redirect
  if (typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')) {
    return value
  }
  return '/'
}

async function submit(): Promise<void> {
  if (submitting.value) return
  error.value = ''
  submitting.value = true
  try {
    await auth.login(email.value, password.value)
    await router.replace(redirectTarget())
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Login gagal. Periksa email dan password.')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="grid min-h-screen bg-forge-light lg:grid-cols-2">
    <section class="hidden flex-col justify-between bg-forge-steel p-10 text-white lg:flex">
      <div class="flex items-center gap-3">
        <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-forge-teal">
          <Dumbbell class="h-5 w-5" />
        </div>
        <div>
          <p class="font-heading text-xl font-bold">FORGE</p>
          <p class="text-[11px] uppercase tracking-[0.25em] text-white/50">
            Built Through Progress
          </p>
        </div>
      </div>

      <div class="max-w-md space-y-5">
        <p class="text-sm font-semibold uppercase tracking-[0.3em] text-forge-teal">
          Gym Management
        </p>
        <h1 class="font-heading text-4xl font-bold leading-tight">
          Kelola operasional gym dan progres latihan dalam satu tempat.
        </h1>
        <p class="text-sm leading-relaxed text-white/60">
          Membership, pembayaran, program latihan, sesi workout, dan progressive
          overload — terhubung dan terukur.
        </p>
      </div>

      <p class="flex items-center gap-2 text-xs text-white/40">
        <ShieldCheck class="h-4 w-4" />
        Akses berbasis role dengan otorisasi di backend.
      </p>
    </section>

    <section class="flex items-center justify-center px-5 py-10 sm:px-8">
      <div class="w-full max-w-md">
        <div class="mb-8 flex items-center gap-3 lg:hidden">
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
          <h2 class="font-heading text-2xl font-bold text-forge-black">Masuk ke FORGE</h2>
          <p class="mt-1 text-sm text-forge-slate">
            Gunakan akun yang diberikan oleh owner atau admin gym.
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

            <div>
              <div class="mb-1.5 flex items-center justify-between">
                <label class="block text-sm font-medium text-forge-black" for="password">
                  Password
                </label>
                <RouterLink
                  :to="{ name: 'forgot-password' }"
                  class="text-xs font-semibold text-forge-teal hover:underline"
                >
                  Lupa password?
                </RouterLink>
              </div>
              <input
                id="password"
                v-model="password"
                type="password"
                required
                autocomplete="current-password"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
                placeholder="••••••••"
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
              {{ submitting ? 'Memproses...' : 'Masuk' }}
            </button>
          </form>
        </div>

        <p class="mt-6 text-center text-xs text-forge-slate">
          FORGE — Built Through Progress.
        </p>
      </div>
    </section>
  </div>
</template>
