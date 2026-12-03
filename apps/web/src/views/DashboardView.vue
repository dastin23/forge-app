<script setup lang="ts">
import { computed, onMounted, ref, watch, type Component } from 'vue'
import { RouterLink } from 'vue-router'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  Dumbbell,
  Ruler,
  TrendingUp,
  Trophy,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  Wallet,
} from 'lucide-vue-next'
import type {
  ApiResponse,
  AssignmentStatus,
  DashboardPeriodPreset,
  DashboardResult,
  ManagerDashboard,
  MemberDashboard,
  MembershipStatus,
  PaymentStatus,
  TrainerDashboard,
  WorkoutSessionStatus,
} from '@forge/shared'
import BarTrend from '@/components/dashboard/BarTrend.vue'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatCurrency, formatDate } from '@/services/format'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()

type PeriodValue = Exclude<DashboardPeriodPreset, 'custom'>

const PERIOD_OPTIONS: Array<{ value: PeriodValue; label: string }> = [
  { value: '7d', label: '7 hari terakhir' },
  { value: '30d', label: '30 hari terakhir' },
  { value: '90d', label: '90 hari terakhir' },
  { value: '12m', label: '12 bulan terakhir' },
]

const result = ref<DashboardResult | null>(null)
const preset = ref<PeriodValue>('30d')
const loading = ref(false)
const error = ref('')

const manager = computed<ManagerDashboard | null>(() =>
  result.value?.role === 'manager' ? result.value : null,
)
const trainer = computed<TrainerDashboard | null>(() =>
  result.value?.role === 'trainer' ? result.value : null,
)
const member = computed<MemberDashboard | null>(() =>
  result.value?.role === 'member' ? result.value : null,
)

interface StatCard {
  label: string
  value: string
  hint?: string
  icon: Component
  tone: string
}

const managerCards = computed<StatCard[]>(() => {
  const data = manager.value
  if (!data) return []
  return [
    {
      label: 'Total Member',
      value: formatNumber(data.stats.totalMembers),
      hint: `${formatNumber(data.stats.newMembers)} baru pada periode ini`,
      icon: Users,
      tone: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Member Aktif',
      value: formatNumber(data.stats.activeMembers),
      hint: `${formatNumber(data.stats.expiringSoon)} akan berakhir ≤ 7 hari`,
      icon: UserCheck,
      tone: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Member Expired',
      value: formatNumber(data.stats.expiredMembers),
      icon: UserX,
      tone: 'bg-rose-50 text-rose-700',
    },
    {
      label: 'Member Baru',
      value: formatNumber(data.stats.newMembers),
      hint: periodLabel.value,
      icon: UserPlus,
      tone: 'bg-forge-teal/10 text-forge-teal',
    },
    {
      label: 'Hadir Hari Ini',
      value: formatNumber(data.stats.todayAttendance),
      hint: `${formatNumber(data.stats.attendanceInGym)} masih di gym`,
      icon: CalendarCheck,
      tone: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Sedang di Gym',
      value: formatNumber(data.stats.attendanceInGym),
      icon: Activity,
      tone: 'bg-indigo-50 text-indigo-700',
    },
    {
      label: 'Pendapatan Periode',
      value: formatCurrency(data.stats.revenue),
      hint: periodLabel.value,
      icon: Wallet,
      tone: 'bg-forge-teal/10 text-forge-teal',
    },
    {
      label: 'Pembayaran Pending',
      value: formatNumber(data.stats.pendingPaymentsCount),
      hint: formatCurrency(data.stats.pendingPaymentsAmount),
      icon: CreditCard,
      tone: 'bg-amber-50 text-amber-700',
    },
  ]
})

const trainerCards = computed<StatCard[]>(() => {
  const data = trainer.value
  if (!data) return []
  return [
    {
      label: 'Member Dibina',
      value: formatNumber(data.stats.assignedMembers),
      icon: Users,
      tone: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Assignment Aktif',
      value: formatNumber(data.stats.activeAssignments),
      icon: ClipboardList,
      tone: 'bg-forge-teal/10 text-forge-teal',
    },
    {
      label: 'Sesi Minggu Ini',
      value: formatNumber(data.stats.sessionsThisWeek),
      icon: Activity,
      tone: 'bg-indigo-50 text-indigo-700',
    },
    {
      label: 'Sesi Hari Ini',
      value: formatNumber(data.stats.sessionsToday),
      hint: `${formatNumber(data.stats.attendanceToday)} member hadir`,
      icon: CalendarCheck,
      tone: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Perlu Perhatian',
      value: formatNumber(data.stats.membersNeedingAttention),
      hint: 'Tanpa sesi ≥ 7 hari',
      icon: AlertTriangle,
      tone: 'bg-rose-50 text-rose-700',
    },
  ]
})

const memberCards = computed<StatCard[]>(() => {
  const data = member.value
  if (!data) return []
  return [
    {
      label: 'Sesi Latihan',
      value: formatNumber(data.stats.sessions),
      hint: periodLabel.value,
      icon: Dumbbell,
      tone: 'bg-forge-teal/10 text-forge-teal',
    },
    {
      label: 'Kehadiran',
      value: formatNumber(data.stats.attendance),
      hint: periodLabel.value,
      icon: CalendarCheck,
      tone: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Volume Latihan',
      value: `${formatNumber(Number(data.stats.volume))} kg`,
      hint: `${formatNumber(data.stats.completedSets)} set selesai`,
      icon: TrendingUp,
      tone: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Personal Record',
      value: formatNumber(data.stats.personalRecords),
      hint: '8 minggu terakhir',
      icon: Trophy,
      tone: 'bg-indigo-50 text-indigo-700',
    },
  ]
})

const periodLabel = computed(
  () => PERIOD_OPTIONS.find((option) => option.value === preset.value)?.label ?? '',
)

const roleDescription = computed(() => {
  if (manager.value) return 'Ringkasan operasional gym dari data yang tersimpan.'
  if (trainer.value) return 'Ringkasan member binaan dan aktivitas latihan Anda.'
  if (member.value) return 'Ringkasan membership, program, dan aktivitas latihan Anda.'
  return 'Ringkasan aktivitas sesuai role Anda.'
})

function formatNumber(value: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(value)
}

function formatPercent(value: number): string {
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value * 100)}%`
}

function shareWidth(count: number, total: number): string {
  if (total <= 0) return '0%'
  return `${Math.max(4, Math.round((count / total) * 100))}%`
}

const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  paid: 'Lunas',
  pending: 'Pending',
  failed: 'Gagal',
  refunded: 'Refund',
}

const PAYMENT_STATUS_CLASSES: Record<PaymentStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-700',
  pending: 'bg-amber-50 text-amber-700',
  failed: 'bg-rose-50 text-rose-700',
  refunded: 'bg-slate-100 text-slate-600',
}

const MEMBERSHIP_STATUS_LABELS: Record<MembershipStatus, string> = {
  active: 'Aktif',
  pending: 'Pending',
  expired: 'Kedaluwarsa',
  cancelled: 'Dibatalkan',
  frozen: 'Dibekukan',
}

const MEMBERSHIP_STATUS_CLASSES: Record<MembershipStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700',
  pending: 'bg-amber-50 text-amber-700',
  expired: 'bg-rose-50 text-rose-700',
  cancelled: 'bg-slate-100 text-slate-600',
  frozen: 'bg-sky-50 text-sky-700',
}

const SESSION_STATUS_LABELS: Record<WorkoutSessionStatus, string> = {
  completed: 'Selesai',
  in_progress: 'Berlangsung',
  abandoned: 'Dibatalkan',
}

const SESSION_STATUS_CLASSES: Record<WorkoutSessionStatus, string> = {
  completed: 'bg-emerald-50 text-emerald-700',
  in_progress: 'bg-amber-50 text-amber-700',
  abandoned: 'bg-rose-50 text-rose-700',
}

const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  active: 'Aktif',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
}

async function fetchDashboard(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<DashboardResult>>('/dashboard', {
      params: { preset: preset.value },
    })
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat dashboard.')
    }
    result.value = data.data
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat dashboard.')
  } finally {
    loading.value = false
  }
}

watch(preset, () => {
  void fetchDashboard()
})

onMounted(() => {
  void fetchDashboard()
})
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">
          Dashboard
        </p>
        <h1 class="mt-1 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
          Selamat datang, {{ auth.user?.name ?? 'Pengguna' }}.
        </h1>
        <p class="mt-1 text-sm text-forge-slate">{{ roleDescription }}</p>
      </div>

      <label class="flex items-center gap-2 text-xs font-semibold text-forge-slate">
        Periode
        <select
          v-model="preset"
          class="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm font-semibold text-forge-black shadow-sm outline-none focus:border-forge-teal"
        >
          <option v-for="option in PERIOD_OPTIONS" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </label>
    </header>

    <p
      v-if="error"
      class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {{ error }}
    </p>

    <div v-if="loading" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div
        v-for="index in 8"
        :key="index"
        class="h-28 animate-pulse rounded-2xl border border-black/5 bg-white"
      />
    </div>

    <template v-else-if="manager">
      <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article
          v-for="card in managerCards"
          :key="card.label"
          class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex h-9 w-9 items-center justify-center rounded-xl" :class="card.tone">
              <component :is="card.icon" class="h-4.5 w-4.5" />
            </div>
          </div>
          <p class="mt-3 text-[11px] font-semibold uppercase tracking-wide text-forge-slate">
            {{ card.label }}
          </p>
          <p class="mt-1 font-heading text-xl font-bold text-forge-black">{{ card.value }}</p>
          <p v-if="card.hint" class="mt-0.5 text-[11px] text-forge-slate">{{ card.hint }}</p>
        </article>
      </section>

      <section class="grid gap-4 lg:grid-cols-2">
        <article class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="font-heading text-base font-bold text-forge-black">Tren Pendapatan</h2>
              <p class="text-xs text-forge-slate">{{ periodLabel }}</p>
            </div>
            <Wallet class="h-5 w-5 text-forge-teal" />
          </div>
          <div class="mt-4">
            <BarTrend :points="manager.revenueTrend" format="currency" tone="teal" />
          </div>
        </article>

        <article class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="font-heading text-base font-bold text-forge-black">Tren Kehadiran</h2>
              <p class="text-xs text-forge-slate">Check-in per tanggal</p>
            </div>
            <CalendarCheck class="h-5 w-5 text-amber-500" />
          </div>
          <div class="mt-4">
            <BarTrend :points="manager.attendanceTrend" tone="amber" />
          </div>
        </article>

        <article class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm lg:col-span-2">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="font-heading text-base font-bold text-forge-black">
                Pertumbuhan Member
              </h2>
              <p class="text-xs text-forge-slate">Member baru berdasarkan tanggal bergabung</p>
            </div>
            <UserPlus class="h-5 w-5 text-sky-500" />
          </div>
          <div class="mt-4">
            <BarTrend :points="manager.memberGrowth" tone="sky" />
          </div>
        </article>
      </section>

      <section class="grid gap-4 lg:grid-cols-2">
        <article class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
          <h2 class="font-heading text-base font-bold text-forge-black">
            Distribusi Membership
          </h2>
          <p class="text-xs text-forge-slate">Member aktif per paket</p>
          <div v-if="manager.membershipDistribution.length === 0" class="py-8 text-center text-sm text-forge-slate">
            Belum ada membership aktif.
          </div>
          <ul v-else class="mt-4 space-y-3">
            <li
              v-for="slice in manager.membershipDistribution"
              :key="slice.key"
              class="space-y-1.5"
            >
              <div class="flex items-center justify-between text-sm">
                <span class="font-medium text-forge-black">{{ slice.label }}</span>
                <span class="text-forge-slate">{{ slice.count }} member</span>
              </div>
              <div class="h-2 overflow-hidden rounded-full bg-forge-light">
                <div
                  class="h-full rounded-full bg-forge-teal"
                  :style="{ width: shareWidth(slice.count, manager.stats.activeMembers) }"
                />
              </div>
            </li>
          </ul>
        </article>

        <article class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
          <h2 class="font-heading text-base font-bold text-forge-black">
            Distribusi Pembayaran
          </h2>
          <p class="text-xs text-forge-slate">Pembayaran lunas pada periode</p>
          <div v-if="manager.paymentDistribution.length === 0" class="py-8 text-center text-sm text-forge-slate">
            Belum ada pembayaran lunas pada periode ini.
          </div>
          <ul v-else class="mt-4 space-y-3">
            <li
              v-for="slice in manager.paymentDistribution"
              :key="slice.key"
              class="space-y-1.5"
            >
              <div class="flex items-center justify-between text-sm">
                <span class="font-medium text-forge-black">{{ slice.label }}</span>
                <span class="text-forge-slate">
                  {{ slice.count }}x · {{ formatCurrency(slice.amount) }}
                </span>
              </div>
              <div class="h-2 overflow-hidden rounded-full bg-forge-light">
                <div
                  class="h-full rounded-full bg-sky-500"
                  :style="{
                    width: shareWidth(
                      slice.count,
                      manager.paymentDistribution.reduce((sum, item) => sum + item.count, 0),
                    ),
                  }"
                />
              </div>
            </li>
          </ul>
        </article>
      </section>

      <section class="grid gap-4 lg:grid-cols-2">
        <article class="rounded-2xl border border-black/5 bg-white shadow-sm">
          <div class="flex items-center justify-between border-b border-black/5 px-5 py-4">
            <div>
              <h2 class="font-heading text-base font-bold text-forge-black">
                Membership Akan Berakhir
              </h2>
              <p class="text-xs text-forge-slate">Dalam 7 hari ke depan</p>
            </div>
            <RouterLink
              :to="{ name: 'membership' }"
              class="text-xs font-semibold text-forge-teal hover:underline"
            >
              Lihat semua
            </RouterLink>
          </div>
          <div v-if="manager.upcomingExpirations.length === 0" class="px-5 py-10 text-center text-sm text-forge-slate">
            Tidak ada membership yang akan berakhir.
          </div>
          <ul v-else class="divide-y divide-black/5">
            <li
              v-for="item in manager.upcomingExpirations"
              :key="item.id"
              class="flex items-center justify-between gap-3 px-5 py-3"
            >
              <div class="min-w-0">
                <RouterLink
                  :to="{ name: 'member-detail', params: { id: item.memberId } }"
                  class="truncate text-sm font-semibold text-forge-black hover:text-forge-teal"
                >
                  {{ item.memberName }}
                </RouterLink>
                <p class="text-xs text-forge-slate">{{ item.memberCode }} · {{ item.planName }}</p>
              </div>
              <div class="text-right">
                <p class="text-sm font-semibold text-amber-600">
                  {{ item.daysLeft === 0 ? 'Hari ini' : `${item.daysLeft} hari` }}
                </p>
                <p class="text-[11px] text-forge-slate">{{ formatDate(item.endDate) }}</p>
              </div>
            </li>
          </ul>
        </article>

        <article class="rounded-2xl border border-black/5 bg-white shadow-sm">
          <div class="flex items-center justify-between border-b border-black/5 px-5 py-4">
            <div>
              <h2 class="font-heading text-base font-bold text-forge-black">
                Pembayaran Terbaru
              </h2>
              <p class="text-xs text-forge-slate">5 transaksi terakhir</p>
            </div>
            <RouterLink
              :to="{ name: 'payments' }"
              class="text-xs font-semibold text-forge-teal hover:underline"
            >
              Lihat semua
            </RouterLink>
          </div>
          <div v-if="manager.recentPayments.length === 0" class="px-5 py-10 text-center text-sm text-forge-slate">
            Belum ada pembayaran.
          </div>
          <ul v-else class="divide-y divide-black/5">
            <li
              v-for="payment in manager.recentPayments"
              :key="payment.id"
              class="flex items-center justify-between gap-3 px-5 py-3"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-forge-black">
                  {{ payment.memberName }}
                </p>
                <p class="truncate text-xs text-forge-slate">
                  {{ payment.invoiceNumber }} · {{ payment.planName }}
                </p>
              </div>
              <div class="text-right">
                <p class="text-sm font-semibold text-forge-black">
                  {{ formatCurrency(payment.amount) }}
                </p>
                <span
                  class="mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                  :class="PAYMENT_STATUS_CLASSES[payment.status]"
                >
                  {{ PAYMENT_STATUS_LABELS[payment.status] }}
                </span>
              </div>
            </li>
          </ul>
        </article>
      </section>
    </template>

    <template v-else-if="trainer">
      <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <article
          v-for="card in trainerCards"
          :key="card.label"
          class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm"
        >
          <div class="flex h-9 w-9 items-center justify-center rounded-xl" :class="card.tone">
            <component :is="card.icon" class="h-4.5 w-4.5" />
          </div>
          <p class="mt-3 text-[11px] font-semibold uppercase tracking-wide text-forge-slate">
            {{ card.label }}
          </p>
          <p class="mt-1 font-heading text-xl font-bold text-forge-black">{{ card.value }}</p>
          <p v-if="card.hint" class="mt-0.5 text-[11px] text-forge-slate">{{ card.hint }}</p>
        </article>
      </section>

      <section class="grid gap-4 lg:grid-cols-2">
        <article class="rounded-2xl border border-black/5 bg-white shadow-sm">
          <div class="border-b border-black/5 px-5 py-4">
            <h2 class="font-heading text-base font-bold text-forge-black">
              Member Perlu Perhatian
            </h2>
            <p class="text-xs text-forge-slate">Belum ada sesi dalam 7 hari terakhir</p>
          </div>
          <div v-if="trainer.attentionMembers.length === 0" class="px-5 py-10 text-center text-sm text-forge-slate">
            Semua member binaan aktif berlatih. Bagus!
          </div>
          <ul v-else class="divide-y divide-black/5">
            <li
              v-for="row in trainer.attentionMembers"
              :key="row.id"
              class="flex items-center justify-between gap-3 px-5 py-3"
            >
              <div class="min-w-0">
                <RouterLink
                  :to="{ name: 'member-detail', params: { id: row.id } }"
                  class="truncate text-sm font-semibold text-forge-black hover:text-forge-teal"
                >
                  {{ row.fullName }}
                </RouterLink>
                <p class="text-xs text-forge-slate">
                  {{ row.memberCode }} · {{ row.activeAssignments }} assignment aktif
                </p>
              </div>
              <div class="text-right">
                <p class="text-sm font-semibold text-rose-600">
                  {{
                    row.daysSinceLastSession === null
                      ? 'Belum pernah'
                      : `${row.daysSinceLastSession} hari`
                  }}
                </p>
                <p class="text-[11px] text-forge-slate">
                  {{ row.lastSessionAt ? formatDate(row.lastSessionAt) : 'Tidak ada sesi' }}
                </p>
              </div>
            </li>
          </ul>
        </article>

        <article class="rounded-2xl border border-black/5 bg-white shadow-sm">
          <div class="border-b border-black/5 px-5 py-4">
            <h2 class="font-heading text-base font-bold text-forge-black">Sesi Terbaru</h2>
            <p class="text-xs text-forge-slate">Member binaan Anda</p>
          </div>
          <div v-if="trainer.recentSessions.length === 0" class="px-5 py-10 text-center text-sm text-forge-slate">
            Belum ada sesi latihan.
          </div>
          <ul v-else class="divide-y divide-black/5">
            <li
              v-for="session in trainer.recentSessions"
              :key="session.id"
              class="flex items-center justify-between gap-3 px-5 py-3"
            >
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-forge-black">
                  {{ session.memberName }}
                </p>
                <p class="text-xs text-forge-slate">
                  {{ session.dayName ?? 'Sesi latihan' }} ·
                  {{ formatDate(session.startedAt, true) }}
                </p>
              </div>
              <span
                class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                :class="SESSION_STATUS_CLASSES[session.status]"
              >
                {{ SESSION_STATUS_LABELS[session.status] }}
              </span>
            </li>
          </ul>
        </article>
      </section>
    </template>

    <template v-else-if="member">
      <div
        v-if="!member.member"
        class="flex flex-col items-center gap-2 rounded-2xl border border-black/5 bg-white px-6 py-16 text-center shadow-sm"
      >
        <Users class="h-9 w-9 text-forge-slate/50" />
        <h2 class="font-heading text-lg font-bold text-forge-black">Profil member belum terhubung</h2>
        <p class="max-w-md text-sm text-forge-slate">
          Akun Anda belum terhubung ke profil member. Hubungi Owner atau Admin agar data
          membership dan latihan dapat ditampilkan.
        </p>
      </div>

      <template v-else>
        <section class="grid gap-4 lg:grid-cols-2">
          <article class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-wide text-forge-slate">
                  Membership
                </p>
                <h2 class="mt-1 font-heading text-lg font-bold text-forge-black">
                  {{ member.membership?.planName ?? 'Belum ada membership' }}
                </h2>
              </div>
              <span
                v-if="member.membership"
                class="rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide"
                :class="MEMBERSHIP_STATUS_CLASSES[member.membership.status]"
              >
                {{ MEMBERSHIP_STATUS_LABELS[member.membership.status] }}
              </span>
            </div>
            <div v-if="member.membership" class="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <p class="text-xs text-forge-slate">Mulai</p>
                <p class="font-semibold text-forge-black">
                  {{ formatDate(member.membership.startDate) }}
                </p>
              </div>
              <div>
                <p class="text-xs text-forge-slate">Berakhir</p>
                <p class="font-semibold text-forge-black">
                  {{ formatDate(member.membership.endDate) }}
                </p>
              </div>
            </div>
            <p v-if="member.membership" class="mt-3 text-xs text-forge-slate">
              {{
                member.membership.daysLeft === 0
                  ? 'Berakhir hari ini.'
                  : `Sisa ${member.membership.daysLeft} hari.`
              }}
            </p>
            <RouterLink
              v-else
              :to="{ name: 'membership' }"
              class="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-forge-teal"
            >
              Lihat halaman membership <ArrowRight class="h-3.5 w-3.5" />
            </RouterLink>
          </article>

          <article class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-wide text-forge-slate">
                  Program Aktif
                </p>
                <h2 class="mt-1 font-heading text-lg font-bold text-forge-black">
                  {{ member.activeProgram?.programName ?? 'Belum ada program aktif' }}
                </h2>
              </div>
              <span
                v-if="member.activeProgram"
                class="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700"
              >
                {{ ASSIGNMENT_STATUS_LABELS[member.activeProgram.status] }}
              </span>
            </div>
            <template v-if="member.activeProgram">
              <p class="mt-2 text-sm text-forge-slate">
                {{ member.activeProgram.dayCount }} hari latihan ·
                Trainer: {{ member.activeProgram.trainerName ?? 'Belum ditentukan' }}
              </p>
              <p class="mt-3 text-xs text-forge-slate">
                Mulai {{ formatDate(member.activeProgram.startDate) }}
                <span v-if="member.activeProgram.endDate">
                  · Selesai {{ formatDate(member.activeProgram.endDate) }}
                </span>
              </p>
              <RouterLink
                :to="{ name: 'workout' }"
                class="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-forge-teal"
              >
                Mulai latihan <ArrowRight class="h-3.5 w-3.5" />
              </RouterLink>
            </template>
            <RouterLink
              v-else
              :to="{ name: 'assignments' }"
              class="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-forge-teal"
            >
              Lihat assignment saya <ArrowRight class="h-3.5 w-3.5" />
            </RouterLink>
          </article>
        </section>

        <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <article
            v-for="card in memberCards"
            :key="card.label"
            class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm"
          >
            <div class="flex h-9 w-9 items-center justify-center rounded-xl" :class="card.tone">
              <component :is="card.icon" class="h-4.5 w-4.5" />
            </div>
            <p class="mt-3 text-[11px] font-semibold uppercase tracking-wide text-forge-slate">
              {{ card.label }}
            </p>
            <p class="mt-1 font-heading text-xl font-bold text-forge-black">{{ card.value }}</p>
            <p v-if="card.hint" class="mt-0.5 text-[11px] text-forge-slate">{{ card.hint }}</p>
          </article>
        </section>

        <section class="grid gap-4 lg:grid-cols-2">
          <article class="rounded-2xl border border-black/5 bg-white shadow-sm">
            <div class="flex items-center justify-between border-b border-black/5 px-5 py-4">
              <div>
                <h2 class="font-heading text-base font-bold text-forge-black">Metrik Tubuh</h2>
                <p class="text-xs text-forge-slate">12 pengukuran terakhir</p>
              </div>
              <RouterLink
                :to="{ name: 'body-metrics' }"
                class="text-xs font-semibold text-forge-teal hover:underline"
              >
                Lihat semua
              </RouterLink>
            </div>
            <div v-if="member.bodyMetrics.length === 0" class="px-5 py-10 text-center text-sm text-forge-slate">
              Belum ada pengukuran tubuh.
            </div>
            <ul v-else class="divide-y divide-black/5">
              <li
                v-for="point in [...member.bodyMetrics].reverse()"
                :key="point.measuredAt"
                class="flex items-center justify-between px-5 py-3 text-sm"
              >
                <span class="text-forge-slate">{{ formatDate(point.measuredAt) }}</span>
                <span class="font-semibold text-forge-black">
                  {{ formatNumber(Number(point.weightKg)) }} kg
                  <span v-if="point.bodyFatPercent" class="ml-2 text-xs font-normal text-forge-slate">
                    · {{ formatNumber(Number(point.bodyFatPercent)) }}% lemak
                  </span>
                </span>
              </li>
            </ul>
          </article>

          <article class="rounded-2xl border border-black/5 bg-white shadow-sm">
            <div class="flex items-center justify-between border-b border-black/5 px-5 py-4">
              <div>
                <h2 class="font-heading text-base font-bold text-forge-black">
                  Personal Record
                </h2>
                <p class="text-xs text-forge-slate">8 minggu terakhir</p>
              </div>
              <RouterLink
                :to="{ name: 'progress' }"
                class="text-xs font-semibold text-forge-teal hover:underline"
              >
                Lihat progres
              </RouterLink>
            </div>
            <div v-if="member.personalRecords.length === 0" class="px-5 py-10 text-center text-sm text-forge-slate">
              Belum ada personal record pada periode ini.
            </div>
            <ul v-else class="divide-y divide-black/5">
              <li
                v-for="record in member.personalRecords"
                :key="`${record.exerciseId}-${record.type}-${record.achievedAt}`"
                class="flex items-center justify-between gap-3 px-5 py-3"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-semibold text-forge-black">
                    {{ record.exerciseName }}
                  </p>
                  <p class="text-xs text-forge-slate">{{ formatDate(record.achievedAt) }}</p>
                </div>
                <span class="shrink-0 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                  {{ record.value }}
                </span>
              </li>
            </ul>
          </article>
        </section>

        <section class="grid gap-4 lg:grid-cols-2">
          <article class="rounded-2xl border border-black/5 bg-white shadow-sm">
            <div class="flex items-center justify-between border-b border-black/5 px-5 py-4">
              <div>
                <h2 class="font-heading text-base font-bold text-forge-black">Sesi Terbaru</h2>
                <p class="text-xs text-forge-slate">5 sesi terakhir</p>
              </div>
              <RouterLink
                :to="{ name: 'workout' }"
                class="text-xs font-semibold text-forge-teal hover:underline"
              >
                Latihan
              </RouterLink>
            </div>
            <div v-if="member.recentSessions.length === 0" class="px-5 py-10 text-center text-sm text-forge-slate">
              Belum ada sesi latihan.
            </div>
            <ul v-else class="divide-y divide-black/5">
              <li
                v-for="session in member.recentSessions"
                :key="session.id"
                class="flex items-center justify-between gap-3 px-5 py-3"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-semibold text-forge-black">
                    {{ session.dayName ?? 'Sesi latihan' }}
                  </p>
                  <p class="text-xs text-forge-slate">{{ formatDate(session.startedAt, true) }}</p>
                </div>
                <span
                  class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                  :class="SESSION_STATUS_CLASSES[session.status]"
                >
                  {{ SESSION_STATUS_LABELS[session.status] }}
                </span>
              </li>
            </ul>
          </article>

          <article class="rounded-2xl border border-black/5 bg-white shadow-sm">
            <div class="flex items-center justify-between border-b border-black/5 px-5 py-4">
              <div>
                <h2 class="font-heading text-base font-bold text-forge-black">
                  Kehadiran Terbaru
                </h2>
                <p class="text-xs text-forge-slate">5 check-in terakhir</p>
              </div>
              <RouterLink
                :to="{ name: 'attendance' }"
                class="text-xs font-semibold text-forge-teal hover:underline"
              >
                Kehadiran
              </RouterLink>
            </div>
            <div v-if="member.recentAttendance.length === 0" class="px-5 py-10 text-center text-sm text-forge-slate">
              Belum ada data kehadiran.
            </div>
            <ul v-else class="divide-y divide-black/5">
              <li
                v-for="row in member.recentAttendance"
                :key="row.id"
                class="flex items-center justify-between gap-3 px-5 py-3"
              >
                <div>
                  <p class="text-sm font-semibold text-forge-black">
                    {{ formatDate(row.attendanceDate) }}
                  </p>
                  <p class="text-xs text-forge-slate">
                    Check-in {{ formatDate(row.checkInAt, true) }}
                  </p>
                </div>
                <span class="rounded-full bg-forge-light px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-forge-slate">
                  {{ row.method }}
                </span>
              </li>
            </ul>
          </article>
        </section>
      </template>
    </template>

    <div
      v-else-if="!loading"
      class="flex flex-col items-center gap-2 rounded-2xl border border-black/5 bg-white px-6 py-16 text-center shadow-sm"
    >
      <Ruler class="h-9 w-9 text-forge-slate/50" />
      <h2 class="font-heading text-lg font-bold text-forge-black">Dashboard belum tersedia</h2>
      <p class="max-w-md text-sm text-forge-slate">
        Tidak ada data dashboard untuk role ini. Coba muat ulang halaman.
      </p>
    </div>
  </div>
</template>
