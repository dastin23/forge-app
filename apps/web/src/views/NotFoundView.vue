<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <main class="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
    <p class="font-heading text-6xl font-bold text-forge-teal">404</p>
    <p class="text-forge-slate">Halaman tidak ditemukan.</p>
    <RouterLink to="/" class="text-sm font-semibold text-forge-teal hover:underline">
      Kembali ke Home
    </RouterLink>
  </main>
</template>
