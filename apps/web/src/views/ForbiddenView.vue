<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { ShieldAlert } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
</script>

<template>
  <div class="flex min-h-screen flex-col items-center justify-center gap-4 bg-forge-light px-6 text-center">
    <div class="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
      <ShieldAlert class="h-7 w-7" />
    </div>
    <p class="font-heading text-5xl font-bold text-forge-black">403</p>
    <p class="max-w-md text-sm text-forge-slate">
      Anda tidak memiliki izin untuk mengakses halaman ini. Hubungi Owner atau Admin
      jika Anda merasa ini sebuah kesalahan.
    </p>
    <RouterLink
      :to="auth.isAuthenticated ? { name: 'dashboard' } : { name: 'login' }"
      class="mt-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
    >
      {{ auth.isAuthenticated ? 'Kembali ke dashboard' : 'Masuk ke FORGE' }}
    </RouterLink>
  </div>
</template>
