<script setup lang="ts">
import { computed, onMounted, ref, watch, type Component } from 'vue'
import {
  Activity,
  CalendarCheck,
  CreditCard,
  Repeat,
  TrendingUp,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  Wallet,
} from 'lucide-vue-next'
import type {
  AnalyticsOverview,
  ApiResponse,
  DashboardPeriodPreset,
} from '@forge/shared'
import BarTrend from '@/components/dashboard/BarTrend.vue'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatCurrency } from '@/services/format'

type PeriodValue = Exclude<DashboardPeriodPreset, 'custom'>

const PERIOD_OPTIONS: Array<{ value: PeriodValue; label: string }> = [
  { value: '7d', label: '7 hari terakhir' },
  { value: '30d', label: '30 hari terakhir' },
  { value: '90d', label: '90 hari terakhir' },
  { value: '12m', label: '12 bulan terakhir' },
]

const result = ref<AnalyticsOverview | null>(null)
const preset = ref<PeriodValue>('30d')
const loading = ref(false)
const error = ref('')

interface StatCard {
  label: string
  value: string
  hint?: string
  icon: Component
  tone: string
}

const cards = computed<StatCard[]>(() => {
  const data = result.value
  if (!data) return []
  return [
    {
      label: 'Total Member',
      value: formatNumber(data.stats.totalMembers),
      icon: Users,
      tone: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Member Aktif',
      value: formatNumber(data.stats.activeMembers),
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
      label: 'Renewal Rate',
      value: formatPercent(data.stats.renewalRate),
      hint: 'Membership diperpanjang / eligible',
      icon: Repeat,
      tone: 'bg-indigo-50 text-indigo-700',
    },
    {
      label: 'Retention Rate',
      value: formatPercent(data.stats.retentionRate),
      hint: 'Member lama dengan aktivitas',
      icon: Activity,
      tone: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Attendance Rate',
      value: formatPercent(data.stats.attendanceRate),
      hint: 'Member hadir / member aktif',
      icon: CalendarCheck,
      tone: 'bg-forge-teal/10 text-forge-teal',
    },
    {
      label: 'Pendapatan',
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
      tone: 'bg-rose-50 text-rose-700',
    },
  ]
})

const periodLabel = computed(
  () => PERIOD_OPTIONS.find((option) => option.value === preset.value)?.label ?? '',
)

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

async function fetchAnalytics(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<AnalyticsOverview>>('/analytics/overview', {
      params: { preset: preset.value },
    })
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat analytics.')
    }
    result.value = data.data
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat analytics.')
  } finally {
    loading.value = false
  }
}

watch(preset, () => {
  void fetchAnalytics()
})

onMounted(() => {
  void fetchAnalytics()
})
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">
          Analytics & Reporting
        </p>
        <h1 class="mt-1 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
          Analytics Gym
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          Metrik operasional Owner/Admin berdasarkan periode dan data transaksi tersimpan.
        </p>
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

    <template v-else-if="result">
      <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <article
          v-for="card in cards"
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
        <article class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="font-heading text-base font-bold text-forge-black">Tren Pendapatan</h2>
              <p class="text-xs text-forge-slate">{{ periodLabel }}</p>
            </div>
            <Wallet class="h-5 w-5 text-forge-teal" />
          </div>
          <div class="mt-4">
            <BarTrend :points="result.revenueTrend" format="currency" tone="teal" />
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
            <BarTrend :points="result.attendanceTrend" tone="amber" />
          </div>
        </article>

        <article class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="font-heading text-base font-bold text-forge-black">
                Pertumbuhan Member
              </h2>
              <p class="text-xs text-forge-slate">Member baru per periode</p>
            </div>
            <UserPlus class="h-5 w-5 text-sky-500" />
          </div>
          <div class="mt-4">
            <BarTrend :points="result.memberGrowth" tone="sky" />
          </div>
        </article>

        <article class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="font-heading text-base font-bold text-forge-black">
                Membership Renewal
              </h2>
              <p class="text-xs text-forge-slate">Membership diperpanjang per periode</p>
            </div>
            <Repeat class="h-5 w-5 text-indigo-500" />
          </div>
          <div class="mt-4">
            <BarTrend :points="result.membershipRenewal" tone="rose" />
          </div>
        </article>
      </section>

      <section class="grid gap-4 lg:grid-cols-2">
        <article class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
          <h2 class="font-heading text-base font-bold text-forge-black">
            Distribusi Membership
          </h2>
          <p class="text-xs text-forge-slate">Member aktif per paket</p>
          <div v-if="result.membershipDistribution.length === 0" class="py-8 text-center text-sm text-forge-slate">
            Belum ada membership aktif.
          </div>
          <ul v-else class="mt-4 space-y-3">
            <li
              v-for="slice in result.membershipDistribution"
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
                  :style="{ width: shareWidth(slice.count, result.stats.activeMembers) }"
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
          <div v-if="result.paymentDistribution.length === 0" class="py-8 text-center text-sm text-forge-slate">
            Belum ada pembayaran lunas pada periode ini.
          </div>
          <ul v-else class="mt-4 space-y-3">
            <li
              v-for="slice in result.paymentDistribution"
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
                      result.paymentDistribution.reduce((sum, item) => sum + item.count, 0),
                    ),
                  }"
                />
              </div>
            </li>
          </ul>
        </article>
      </section>

      <p class="flex items-center gap-2 text-xs text-forge-slate">
        <TrendingUp class="h-4 w-4 text-forge-teal" />
        Semua metrik dihitung dari data member, membership, pembayaran, kehadiran, dan sesi latihan
        yang tersimpan. Tidak ada angka statis.
      </p>
    </template>

    <div
      v-else-if="!loading"
      class="flex flex-col items-center gap-2 rounded-2xl border border-black/5 bg-white px-6 py-16 text-center shadow-sm"
    >
      <Users class="h-9 w-9 text-forge-slate/50" />
      <h2 class="font-heading text-lg font-bold text-forge-black">Belum ada data analytics</h2>
      <p class="max-w-md text-sm text-forge-slate">
        Tambahkan member, membership, dan pembayaran untuk melihat analitik operasional.
      </p>
    </div>
  </div>
</template>
