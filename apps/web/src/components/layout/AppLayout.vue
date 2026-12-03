<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import {
  Activity,
  BarChart3,
  Bell,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  Dumbbell,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Ruler,
  Settings,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-vue-next'
import { Role } from '@forge/shared'
import type { ApiResponse, NotificationUnreadCount } from '@forge/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'

interface NavItem {
  label: string
  to: { name: string }
  icon: Component
}

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const mobileOpen = ref(false)
const unreadCount = ref(0)
const isOnline = ref(typeof navigator === 'undefined' ? true : navigator.onLine)

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  trainer: 'Trainer',
  member: 'Member',
}

const navItems = computed<NavItem[]>(() => {
  const items: NavItem[] = [{ label: 'Dashboard', to: { name: 'dashboard' }, icon: LayoutDashboard }]
  items.push({ label: 'Members', to: { name: 'members' }, icon: Users })
  items.push({ label: 'Membership', to: { name: 'membership' }, icon: CreditCard })
  if (auth.role === Role.Owner || auth.role === Role.Admin || auth.role === Role.Member) {
    items.push({ label: 'Payments', to: { name: 'payments' }, icon: Wallet })
  }
  items.push({ label: 'Exercises', to: { name: 'exercises' }, icon: Dumbbell })
  if (auth.role === Role.Owner || auth.role === Role.Admin || auth.role === Role.Trainer) {
    items.push({ label: 'Programs', to: { name: 'programs' }, icon: ClipboardList })
  }
  items.push({
    label: auth.role === Role.Member ? 'Program Saya' : 'Assignments',
    to: { name: 'assignments' },
    icon: ListChecks,
  })
  items.push({
    label: auth.role === Role.Member ? 'Latihan' : 'Workout Log',
    to: { name: 'workout' },
    icon: Activity,
  })
  items.push({
    label: auth.role === Role.Member ? 'Progress Saya' : 'Progress',
    to: { name: 'progress' },
    icon: TrendingUp,
  })
  items.push({
    label: auth.role === Role.Member ? 'Kehadiran Saya' : 'Attendance',
    to: { name: 'attendance' },
    icon: CalendarCheck,
  })
  items.push({
    label: auth.role === Role.Member ? 'Metrik Tubuh Saya' : 'Body Metrics',
    to: { name: 'body-metrics' },
    icon: Ruler,
  })
  items.push({
    label: auth.role === Role.Member ? 'Notifikasi Saya' : 'Notifications',
    to: { name: 'notifications' },
    icon: Bell,
  })
  if (auth.role === Role.Owner || auth.role === Role.Admin) {
    items.push({ label: 'Analytics', to: { name: 'analytics' }, icon: BarChart3 })
  }
  if (auth.role === Role.Owner || auth.role === Role.Admin) {
    items.push({ label: 'Users', to: { name: 'users' }, icon: Users })
  }
  return items
})

const upcomingItems: Array<{ label: string; icon: Component }> = [
  { label: 'Settings', icon: Settings },
]

const roleLabel = computed(() =>
  auth.user ? (ROLE_LABELS[auth.user.role] ?? auth.user.role) : '',
)

const initials = computed(() => {
  const parts = auth.user?.name.trim().split(/\s+/) ?? []
  return (
    parts
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'F'
  )
})

watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false
    void fetchUnreadCount()
  },
)

async function fetchUnreadCount(): Promise<void> {
  try {
    const { data } = await api.get<ApiResponse<NotificationUnreadCount>>(
      '/notifications/unread-count',
    )
    if (data.success) {
      unreadCount.value = data.data?.unreadCount ?? 0
    }
  } catch {
    // The badge is non-critical; keep the last known count on failure.
  }
}

onMounted(() => {
  void fetchUnreadCount()
  window.addEventListener('online', updateOnlineStatus)
  window.addEventListener('offline', updateOnlineStatus)
})

onBeforeUnmount(() => {
  window.removeEventListener('online', updateOnlineStatus)
  window.removeEventListener('offline', updateOnlineStatus)
})

function updateOnlineStatus(): void {
  isOnline.value = navigator.onLine
}

async function handleLogout(): Promise<void> {
  await auth.logout()
  await router.push({ name: 'login' })
}
</script>

<template>
  <div class="min-h-screen bg-forge-light md:flex">
    <div
      v-if="mobileOpen"
      class="fixed inset-0 z-40 bg-black/50 md:hidden"
      @click="mobileOpen = false"
    />

    <aside
      class="fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-forge-steel text-white transition-transform duration-200 md:static md:z-auto md:w-64 md:translate-x-0"
      :class="mobileOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <div class="flex items-center justify-between px-5 py-5">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-forge-teal">
            <Dumbbell class="h-5 w-5" />
          </div>
          <div>
            <p class="font-heading text-lg font-bold tracking-tight">FORGE</p>
            <p class="text-[11px] uppercase tracking-[0.2em] text-white/50">
              Built Through Progress
            </p>
          </div>
        </div>
        <button
          type="button"
          class="rounded-lg p-2 text-white/70 hover:bg-white/10 md:hidden"
          aria-label="Tutup menu"
          @click="mobileOpen = false"
        >
          <X class="h-5 w-5" />
        </button>
      </div>

      <nav class="mt-2 flex-1 space-y-1 px-3">
        <p class="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40">
          Workspace
        </p>
        <RouterLink
          v-for="item in navItems"
          :key="item.label"
          :to="item.to"
          class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/70 transition hover:bg-white/10 hover:text-white"
          active-class="bg-white/10 text-white"
        >
          <component :is="item.icon" class="h-4 w-4" />
          {{ item.label }}
        </RouterLink>

        <p class="px-3 pt-5 pb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40">
          Segera hadir
        </p>
        <span
          v-for="item in upcomingItems"
          :key="item.label"
          class="flex items-center justify-between rounded-xl px-3 py-2 text-sm text-white/35"
        >
          <span class="flex items-center gap-3">
            <component :is="item.icon" class="h-4 w-4" />
            {{ item.label }}
          </span>
          <span class="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase">
            Soon
          </span>
        </span>
      </nav>

      <div class="border-t border-white/10 p-3">
        <div class="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5">
          <div
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forge-teal text-sm font-bold"
          >
            {{ initials }}
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-semibold">{{ auth.user?.name ?? 'Pengguna' }}</p>
            <p class="truncate text-xs text-white/50">{{ roleLabel }}</p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white"
            aria-label="Keluar"
            @click="handleLogout"
          >
            <LogOut class="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col">
      <header
        class="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-black/5 bg-forge-light/90 px-4 py-3 backdrop-blur md:px-8"
      >
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5 md:hidden"
            aria-label="Buka menu"
            @click="mobileOpen = true"
          >
            <Menu class="h-5 w-5" />
          </button>
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-forge-slate">
              FORGE Admin
            </p>
            <p class="font-heading text-base font-bold text-forge-black">
              {{ auth.user?.name ?? 'Workspace' }}
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <RouterLink
            :to="{ name: 'notifications' }"
            class="relative rounded-lg p-2 text-forge-slate transition hover:bg-black/5"
            aria-label="Notifikasi"
          >
            <Bell class="h-5 w-5" />
            <span
              v-if="unreadCount > 0"
              class="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-forge-teal px-1 text-[10px] font-bold text-white"
            >
              {{ unreadCount > 99 ? '99+' : unreadCount }}
            </span>
          </RouterLink>
          <span
            class="rounded-full border border-forge-teal/20 bg-forge-teal/10 px-3 py-1 text-xs font-semibold text-forge-teal"
          >
            {{ roleLabel }}
          </span>
        </div>
      </header>

      <div
        v-if="!isOnline"
        class="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-800 md:px-8"
        role="status"
      >
        Anda sedang offline. Halaman yang tersimpan tetap dapat dibuka; data terbaru memerlukan
        koneksi internet.
      </div>

      <main class="flex-1 px-4 py-6 md:px-8 md:py-8">
        <RouterView />
      </main>
    </div>
  </div>
</template>
