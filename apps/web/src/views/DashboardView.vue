<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowRight, Database, GitBranch, ShieldCheck, Users } from 'lucide-vue-next'
import { Role } from '@forge/shared'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  trainer: 'Trainer',
  member: 'Member',
}

const roleLabel = computed(() =>
  auth.user ? (ROLE_LABELS[auth.user.role] ?? auth.user.role) : '',
)

const canManageUsers = computed(
  () => auth.role === Role.Owner || auth.role === Role.Admin,
)

const foundationItems = [
  {
    title: 'Authentication & RBAC',
    description: 'Login JWT, reset password, dan otorisasi role di backend.',
    icon: ShieldCheck,
    status: 'Aktif',
  },
  {
    title: 'Database & Prisma',
    description: 'Skema inti MVP, migrasi, dan seed data development.',
    icon: Database,
    status: 'Aktif',
  },
  {
    title: 'User Management',
    description: 'Kelola akun, role, dan status aktif/nonaktif pengguna.',
    icon: Users,
    status: 'Aktif',
  },
  {
    title: 'Program Versioning',
    description: 'Snapshot JSON menjaga riwayat assignment program.',
    icon: GitBranch,
    status: 'Siap',
  },
]
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <section
      class="overflow-hidden rounded-2xl bg-forge-steel p-6 text-white sm:p-8"
    >
      <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-teal">
        Dashboard
      </p>
      <h1 class="mt-2 font-heading text-3xl font-bold sm:text-4xl">
        Selamat datang, {{ auth.user?.name ?? 'Pengguna' }}.
      </h1>
      <p class="mt-2 max-w-2xl text-sm text-white/60">
        Fondasi FORGE sudah aktif. Operasional gym, program latihan, dan progres
        performa akan dibangun di atas fondasi ini.
      </p>
      <div class="mt-5 flex flex-wrap items-center gap-2">
        <span
          class="rounded-full bg-forge-teal/15 px-3 py-1 text-xs font-semibold text-forge-teal"
        >
          Role: {{ roleLabel }}
        </span>
        <span
          class="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/70"
        >
          Fase 1 — Foundation
        </span>
      </div>
    </section>

    <section class="grid gap-4 sm:grid-cols-2">
      <article
        v-for="item in foundationItems"
        :key="item.title"
        class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-forge-teal/10 text-forge-teal">
            <component :is="item.icon" class="h-5 w-5" />
          </div>
          <span
            class="rounded-full bg-forge-success/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-forge-success"
          >
            {{ item.status }}
          </span>
        </div>
        <h2 class="mt-4 font-heading text-base font-bold text-forge-black">
          {{ item.title }}
        </h2>
        <p class="mt-1 text-sm leading-relaxed text-forge-slate">
          {{ item.description }}
        </p>
      </article>
    </section>

    <section class="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
      <div class="rounded-2xl border border-black/5 bg-white p-6 shadow-sm">
        <h2 class="font-heading text-lg font-bold text-forge-black">Langkah berikutnya</h2>
        <p class="mt-1 text-sm text-forge-slate">
          Tahap ini menyiapkan autentikasi dan manajemen pengguna. Modul
          operasional akan menyusul.
        </p>
        <ol class="mt-5 space-y-3 text-sm text-forge-slate">
          <li class="flex gap-3">
            <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forge-light text-xs font-bold text-forge-black">2</span>
            Member management, membership, dan payment.
          </li>
          <li class="flex gap-3">
            <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forge-light text-xs font-bold text-forge-black">3</span>
            Exercise library, program builder, dan assignment.
          </li>
          <li class="flex gap-3">
            <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forge-light text-xs font-bold text-forge-black">4</span>
            Workout session, progression, dan analytics.
          </li>
        </ol>
      </div>

      <div class="rounded-2xl border border-black/5 bg-white p-6 shadow-sm">
        <h2 class="font-heading text-lg font-bold text-forge-black">Aksi cepat</h2>
        <p class="mt-1 text-sm text-forge-slate">
          Kelola akses pengguna sesuai role Anda.
        </p>
        <RouterLink
          v-if="canManageUsers"
          :to="{ name: 'users' }"
          class="mt-5 flex items-center justify-between rounded-xl border border-forge-teal/20 bg-forge-teal/5 px-4 py-3 text-sm font-semibold text-forge-teal transition hover:bg-forge-teal/10"
        >
          Kelola pengguna
          <ArrowRight class="h-4 w-4" />
        </RouterLink>
        <p v-else class="mt-5 rounded-xl bg-forge-light px-4 py-3 text-sm text-forge-slate">
          Manajemen pengguna hanya tersedia untuk Owner dan Admin.
        </p>
      </div>
    </section>
  </div>
</template>
