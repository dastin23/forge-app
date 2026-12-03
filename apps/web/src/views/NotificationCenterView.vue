<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Bell,
  BellRing,
  CalendarClock,
  CalendarX,
  CheckCheck,
  ChevronRight,
  CreditCard,
  Dumbbell,
  Info,
} from 'lucide-vue-next'
import { NotificationType } from '@forge/shared'
import type {
  ApiResponse,
  NotificationListResult,
  NotificationSummary,
  NotificationType as NotificationTypeValue,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatDate } from '@/services/format'

const router = useRouter()

const items = ref<NotificationSummary[]>([])
const total = ref(0)
const unreadCount = ref(0)
const page = ref(1)
const pageSize = ref(20)
const unreadOnly = ref(false)
const loading = ref(false)
const markingAll = ref(false)
const error = ref('')
const notice = ref('')

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
const rangeStart = computed(() => (total.value === 0 ? 0 : (page.value - 1) * pageSize.value + 1))
const rangeEnd = computed(() => Math.min(page.value * pageSize.value, total.value))

interface NotificationVisual {
  label: string
  icon: typeof Bell
  tone: string
  severity: string
}

const visuals: Record<NotificationTypeValue, NotificationVisual> = {
  [NotificationType.MembershipExpiring]: {
    label: 'Membership',
    icon: CalendarClock,
    tone: 'bg-amber-50 text-amber-700',
    severity: 'Pengingat',
  },
  [NotificationType.MembershipExpired]: {
    label: 'Membership',
    icon: CalendarX,
    tone: 'bg-red-50 text-red-700',
    severity: 'Penting',
  },
  [NotificationType.PaymentPending]: {
    label: 'Pembayaran',
    icon: CreditCard,
    tone: 'bg-amber-50 text-amber-700',
    severity: 'Perlu tindakan',
  },
  [NotificationType.PaymentConfirmed]: {
    label: 'Pembayaran',
    icon: CheckCheck,
    tone: 'bg-emerald-50 text-emerald-700',
    severity: 'Selesai',
  },
  [NotificationType.AssignmentNew]: {
    label: 'Program',
    icon: Dumbbell,
    tone: 'bg-sky-50 text-sky-700',
    severity: 'Baru',
  },
  [NotificationType.System]: {
    label: 'Sistem',
    icon: Info,
    tone: 'bg-slate-100 text-slate-600',
    severity: 'Info',
  },
}

function visualFor(type: NotificationTypeValue): NotificationVisual {
  return visuals[type] ?? visuals[NotificationType.System]!
}

async function fetchNotifications(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<NotificationListResult>>('/notifications', {
      params: {
        page: page.value,
        pageSize: pageSize.value,
        unreadOnly: unreadOnly.value ? 'true' : 'false',
      },
    })
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat notifikasi.')
    }
    items.value = data.data.items
    total.value = data.data.total
    unreadCount.value = data.data.unreadCount
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat notifikasi.')
  } finally {
    loading.value = false
  }
}

function goToPage(next: number): void {
  if (next < 1 || next > totalPages.value || next === page.value) return
  page.value = next
  void fetchNotifications()
}

function setFilter(value: boolean): void {
  if (unreadOnly.value === value) return
  unreadOnly.value = value
  page.value = 1
  void fetchNotifications()
}

async function openNotification(item: NotificationSummary): Promise<void> {
  if (!item.readAt) {
    try {
      await api.patch(`/notifications/${item.id}/read`)
      item.readAt = new Date().toISOString()
      unreadCount.value = Math.max(0, unreadCount.value - 1)
      if (unreadOnly.value) {
        items.value = items.value.filter((row) => row.id !== item.id)
        total.value = Math.max(0, total.value - 1)
      }
    } catch (caught) {
      error.value = getApiErrorMessage(caught, 'Gagal menandai notifikasi.')
      return
    }
  }

  if (item.link) {
    await router.push(item.link)
  }
}

async function markAllRead(): Promise<void> {
  if (markingAll.value || unreadCount.value === 0) return
  markingAll.value = true
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.post<ApiResponse<{ updated: number }>>('/notifications/read-all')
    if (!data.success) throw new Error(data.error ?? 'Gagal menandai semua notifikasi.')
    notice.value = `${data.data?.updated ?? 0} notifikasi ditandai dibaca.`
    await fetchNotifications()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menandai semua notifikasi.')
  } finally {
    markingAll.value = false
  }
}

watch(unreadOnly, () => {
  notice.value = ''
})

onMounted(() => {
  void fetchNotifications()
})
</script>

<template>
  <div class="mx-auto w-full max-w-4xl space-y-6">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">
          Notification Center
        </p>
        <h1 class="mt-1 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
          Notifikasi
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          Pengingat membership, pembayaran, dan program latihan. Notifikasi hanya dibuat sekali
          untuk setiap kejadian.
        </p>
      </div>

      <button
        type="button"
        :disabled="markingAll || unreadCount === 0"
        class="inline-flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-semibold text-forge-black transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
        @click="markAllRead"
      >
        <CheckCheck class="h-4 w-4" />
        {{ markingAll ? 'Memproses...' : 'Tandai semua dibaca' }}
      </button>
    </header>

    <p
      v-if="error"
      class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {{ error }}
    </p>
    <p
      v-if="notice"
      class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
    >
      {{ notice }}
    </p>

    <div class="flex flex-col gap-3 rounded-2xl border border-black/5 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-center gap-1 rounded-xl bg-forge-light p-1">
        <button
          type="button"
          class="rounded-lg px-3 py-1.5 text-xs font-semibold transition"
          :class="!unreadOnly ? 'bg-white text-forge-black shadow-sm' : 'text-forge-slate'"
          @click="setFilter(false)"
        >
          Semua ({{ total }})
        </button>
        <button
          type="button"
          class="rounded-lg px-3 py-1.5 text-xs font-semibold transition"
          :class="unreadOnly ? 'bg-white text-forge-black shadow-sm' : 'text-forge-slate'"
          @click="setFilter(true)"
        >
          Belum dibaca ({{ unreadCount }})
        </button>
      </div>
      <p class="flex items-center gap-2 px-2 text-xs text-forge-slate">
        <BellRing class="h-4 w-4 text-forge-teal" />
        {{ unreadCount }} notifikasi belum dibaca
      </p>
    </div>

    <div class="rounded-2xl border border-black/5 bg-white shadow-sm">
      <div
        v-if="loading"
        class="px-4 py-12 text-center text-sm text-forge-slate"
      >
        Memuat notifikasi...
      </div>

      <div
        v-else-if="items.length === 0"
        class="flex flex-col items-center gap-2 px-4 py-16 text-center"
      >
        <Bell class="h-8 w-8 text-forge-slate/50" />
        <p class="text-sm font-semibold text-forge-black">Tidak ada notifikasi</p>
        <p class="text-xs text-forge-slate">
          Pengingat akan muncul di sini saat ada membership, pembayaran, atau program baru.
        </p>
      </div>

      <ul v-else class="divide-y divide-black/5">
        <li v-for="item in items" :key="item.id">
          <button
            type="button"
            class="flex w-full items-start gap-3 px-4 py-4 text-left transition hover:bg-forge-light/60"
            :class="item.readAt ? '' : 'bg-forge-teal/[0.03]'"
            @click="openNotification(item)"
          >
            <span
              class="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              :class="visualFor(item.type).tone"
            >
              <component :is="visualFor(item.type).icon" class="h-5 w-5" />
            </span>

            <span class="min-w-0 flex-1">
              <span class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-semibold text-forge-black">{{ item.title }}</span>
                <span
                  class="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                  :class="visualFor(item.type).tone"
                >
                  {{ visualFor(item.type).severity }}
                </span>
                <span v-if="!item.readAt" class="h-2 w-2 rounded-full bg-forge-teal" />
              </span>
              <span class="mt-1 block text-sm text-forge-slate">{{ item.message }}</span>
              <span class="mt-1.5 block text-[11px] text-forge-slate">
                {{ visualFor(item.type).label }} · {{ formatDate(item.createdAt, true) }}
                <span v-if="!item.readAt" class="font-semibold text-forge-teal">· Belum dibaca</span>
              </span>
            </span>

            <ChevronRight class="mt-2 h-4 w-4 shrink-0 text-forge-slate/60" />
          </button>
        </li>
      </ul>

      <div
        class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between"
      >
        <p>Menampilkan {{ rangeStart }}–{{ rangeEnd }} dari {{ total }} notifikasi</p>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="rounded-lg border border-black/10 px-3 py-1.5 font-semibold hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="page <= 1"
            @click="goToPage(page - 1)"
          >
            Sebelumnya
          </button>
          <span class="px-1 font-semibold text-forge-black">{{ page }} / {{ totalPages }}</span>
          <button
            type="button"
            class="rounded-lg border border-black/10 px-3 py-1.5 font-semibold hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="page >= totalPages"
            @click="goToPage(page + 1)"
          >
            Berikutnya
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
