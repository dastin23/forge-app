<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  CalendarCheck,
  CheckCircle2,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  X,
} from 'lucide-vue-next'
import { AttendanceMethod, Role } from '@forge/shared'
import type {
  ApiResponse,
  AttendanceListResult,
  AttendanceQrToken,
  AttendanceStatus,
  AttendanceSummary,
  MemberSummary,
  Paginated,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatDate, todayInput } from '@/services/format'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const isManager = computed(() => auth.role === Role.Owner || auth.role === Role.Admin)
const isMember = computed(() => auth.role === Role.Member)

const attendance = ref<AttendanceSummary[]>([])
const summary = ref<AttendanceListResult['summary']>({
  total: 0,
  currentlyIn: 0,
  checkedOut: 0,
  uniqueMembers: 0,
  averageDurationMinutes: null,
})
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const search = ref('')
const statusFilter = ref<AttendanceStatus | ''>('')
const dateFilter = ref(todayInput())

const loading = ref(false)
const saving = ref(false)
const checkingOutId = ref('')
const error = ref('')
const notice = ref('')

const showForm = ref(false)
const memberSearch = ref('')
const memberResults = ref<MemberSummary[]>([])
const memberLoading = ref(false)
const selectedMember = ref<MemberSummary | null>(null)
const checkInAt = ref(nowDateTimeLocal())
const notes = ref('')

const showQr = ref(false)
const qrToken = ref<AttendanceQrToken | null>(null)
const qrLoading = ref(false)
const qrError = ref('')
const selfChecking = ref(false)
let qrRefreshTimer: ReturnType<typeof setInterval> | undefined

const checkedInToday = computed(() =>
  attendance.value.some((record) => record.attendanceDate === todayInput()),
)

const statusOptions: Array<{ value: AttendanceStatus; label: string }> = [
  { value: 'checked_in', label: 'Masih di gym' },
  { value: 'checked_out', label: 'Sudah check-out' },
]

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
const rangeStart = computed(() => (total.value === 0 ? 0 : (page.value - 1) * pageSize.value + 1))
const rangeEnd = computed(() => Math.min(page.value * pageSize.value, total.value))

function nowDateTimeLocal(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours(),
  )}:${pad(now.getMinutes())}`
}

function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('id-ID', { timeStyle: 'short' }).format(date)
}

function formatMinutes(value: number | null): string {
  if (value === null || value === undefined) return '—'
  if (value < 60) return `${value} menit`
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  return minutes === 0 ? `${hours} jam` : `${hours} jam ${minutes} menit`
}

function methodLabel(method: AttendanceMethod): string {
  if (method === AttendanceMethod.Qr) return 'QR'
  if (method === AttendanceMethod.Self) return 'Mandiri'
  return 'Manual'
}

function statusLabel(status: AttendanceStatus): string {
  return status === 'checked_in' ? 'Masih di gym' : 'Selesai'
}

function statusClass(status: AttendanceStatus): string {
  return status === 'checked_in'
    ? 'bg-forge-success/10 text-forge-success'
    : 'bg-slate-100 text-slate-600'
}

async function fetchAttendance(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<AttendanceListResult>>('/attendance', {
      params: {
        page: page.value,
        pageSize: pageSize.value,
        search: search.value.trim() || undefined,
        status: statusFilter.value || undefined,
        date: dateFilter.value || undefined,
      },
    })
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat attendance.')
    }
    attendance.value = data.data.items
    total.value = data.data.total
    summary.value = data.data.summary
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat attendance.')
  } finally {
    loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void fetchAttendance()
  }, 350)
})

let memberSearchTimer: ReturnType<typeof setTimeout> | undefined
watch(memberSearch, () => {
  if (memberSearchTimer) clearTimeout(memberSearchTimer)
  memberSearchTimer = setTimeout(() => {
    void searchMembers()
  }, 300)
})

watch([statusFilter, dateFilter], () => {
  page.value = 1
  void fetchAttendance()
})

onMounted(() => {
  void fetchAttendance()
  void consumeQrQuery()
})

onBeforeUnmount(() => {
  stopQrRefresh()
})

function goToPage(next: number): void {
  if (next < 1 || next > totalPages.value || next === page.value) return
  page.value = next
  void fetchAttendance()
}

async function searchMembers(): Promise<void> {
  const query = memberSearch.value.trim()
  if (!query) {
    memberResults.value = []
    return
  }
  memberLoading.value = true
  try {
    const { data } = await api.get<ApiResponse<Paginated<MemberSummary>>>('/members', {
      params: { page: 1, pageSize: 10, search: query },
    })
    memberResults.value = data.data?.items ?? []
  } catch {
    memberResults.value = []
  } finally {
    memberLoading.value = false
  }
}

function openForm(): void {
  error.value = ''
  notice.value = ''
  selectedMember.value = null
  memberSearch.value = ''
  memberResults.value = []
  checkInAt.value = nowDateTimeLocal()
  notes.value = ''
  showForm.value = true
}

function closeForm(): void {
  showForm.value = false
}

function selectMember(member: MemberSummary): void {
  selectedMember.value = member
  memberSearch.value = ''
  memberResults.value = []
}

async function submitCheckIn(): Promise<void> {
  if (saving.value) return
  if (!selectedMember.value) {
    error.value = 'Pilih member terlebih dahulu.'
    return
  }

  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const payload: Record<string, unknown> = { memberId: selectedMember.value.id }
    if (checkInAt.value) {
      const parsed = new Date(checkInAt.value)
      if (!Number.isNaN(parsed.getTime())) payload.checkInAt = parsed.toISOString()
    }
    if (notes.value.trim()) payload.notes = notes.value.trim()

    const { data } = await api.post<ApiResponse<AttendanceSummary>>('/attendance', payload)
    if (!data.success) throw new Error(data.error ?? 'Gagal mencatat check-in.')
    notice.value = `Check-in ${data.data?.memberName ?? selectedMember.value.fullName} berhasil dicatat.`
    showForm.value = false
    selectedMember.value = null
    await fetchAttendance()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mencatat check-in.')
  } finally {
    saving.value = false
  }
}

async function checkOut(record: AttendanceSummary): Promise<void> {
  if (
    !window.confirm(
      `Check-out ${record.memberName} sekarang? Durasi akan dihitung dari waktu check-in.`,
    )
  ) {
    return
  }
  checkingOutId.value = record.id
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<AttendanceSummary>>(`/attendance/${record.id}`, {
      checkOutAt: new Date().toISOString(),
    })
    if (!data.success) throw new Error(data.error ?? 'Gagal mencatat check-out.')
    notice.value = `Check-out ${record.memberName} berhasil dicatat.`
    await fetchAttendance()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mencatat check-out.')
  } finally {
    checkingOutId.value = ''
  }
}

function stopQrRefresh(): void {
  if (qrRefreshTimer) {
    clearInterval(qrRefreshTimer)
    qrRefreshTimer = undefined
  }
}

async function fetchQrToken(): Promise<void> {
  qrLoading.value = true
  qrError.value = ''
  try {
    const { data } = await api.get<ApiResponse<AttendanceQrToken>>('/attendance/qr-token')
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal membuat QR check-in.')
    }
    qrToken.value = data.data
  } catch (caught) {
    qrError.value = getApiErrorMessage(caught, 'Gagal membuat QR check-in.')
  } finally {
    qrLoading.value = false
  }
}

function openQr(): void {
  showQr.value = true
  qrToken.value = null
  void fetchQrToken()
  stopQrRefresh()
  qrRefreshTimer = setInterval(() => {
    void fetchQrToken()
  }, 60_000)
}

function closeQr(): void {
  showQr.value = false
  stopQrRefresh()
}

async function memberSelfCheckIn(token?: string): Promise<void> {
  if (selfChecking.value) return
  selfChecking.value = true
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.post<ApiResponse<AttendanceSummary>>(
      '/attendance/self-check-in',
      token ? { token } : {},
    )
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal mencatat check-in.')
    }
    notice.value = `Check-in ${data.data.memberName} berhasil dicatat pada ${formatDate(
      data.data.checkInAt,
      true,
    )}.`
    await fetchAttendance()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mencatat check-in mandiri.')
  } finally {
    selfChecking.value = false
  }
}

async function consumeQrQuery(): Promise<void> {
  const value = route.query.checkin
  const token = typeof value === 'string' ? value : ''
  if (!token) return

  if (isMember.value) {
    await memberSelfCheckIn(token)
  } else if (isManager.value) {
    notice.value = 'QR check-in hanya dapat digunakan oleh akun Member.'
  }

  const query = { ...route.query }
  delete query.checkin
  await router.replace({ query })
}
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">
          Operasional
        </p>
        <h1 class="mt-1 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
          {{ isMember ? 'Kehadiran Saya' : 'Attendance' }}
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          {{
            isMember
              ? 'Riwayat check-in Anda di gym.'
              : 'Catat check-in manual, pantau member yang masih di gym, dan lihat laporan harian.'
          }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <template v-if="isManager">
          <button
            type="button"
            class="inline-flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-semibold text-forge-black transition hover:bg-black/5"
            @click="openQr"
          >
            <QrCode class="h-4 w-4" />
            QR Check-in
          </button>
          <button
            type="button"
            class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
            @click="openForm"
          >
            <Plus class="h-4 w-4" />
            Check-in member
          </button>
        </template>
        <template v-else-if="isMember">
          <span
            v-if="checkedInToday"
            class="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700"
          >
            <CheckCircle2 class="h-4 w-4" />
            Sudah check-in hari ini
          </span>
          <button
            v-else
            type="button"
            :disabled="selfChecking"
            class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
            @click="memberSelfCheckIn()"
          >
            <ScanLine class="h-4 w-4" />
            {{ selfChecking ? 'Memproses...' : 'Check-in mandiri' }}
          </button>
        </template>
      </div>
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

    <section class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
        <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">Total check-in</p>
        <p class="mt-2 font-heading text-2xl font-bold text-forge-black">{{ summary.total }}</p>
        <p class="mt-1 text-xs text-forge-slate">{{ summary.uniqueMembers }} member unik</p>
      </div>
      <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
        <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">Masih di gym</p>
        <p class="mt-2 font-heading text-2xl font-bold text-forge-success">
          {{ summary.currentlyIn }}
        </p>
        <p class="mt-1 text-xs text-forge-slate">Belum check-out</p>
      </div>
      <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
        <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">Sudah check-out</p>
        <p class="mt-2 font-heading text-2xl font-bold text-forge-black">
          {{ summary.checkedOut }}
        </p>
        <p class="mt-1 text-xs text-forge-slate">Selesai hari ini</p>
      </div>
      <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
        <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">
          Rata-rata durasi
        </p>
        <p class="mt-2 font-heading text-2xl font-bold text-forge-black">
          {{ formatMinutes(summary.averageDurationMinutes) }}
        </p>
        <p class="mt-1 text-xs text-forge-slate">Dari yang sudah check-out</p>
      </div>
    </section>

    <section class="rounded-2xl border border-black/5 bg-white shadow-sm">
      <div class="grid gap-3 border-b border-black/5 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="relative sm:col-span-2 lg:col-span-2">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forge-slate" />
          <input
            v-model="search"
            type="search"
            placeholder="Cari nama, kode member, atau telepon..."
            class="w-full rounded-xl border border-black/10 bg-white py-2.5 pl-9 pr-3.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
          />
        </div>
        <input
          v-model="dateFilter"
          type="date"
          class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
          aria-label="Tanggal attendance"
        />
        <select
          v-model="statusFilter"
          class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
        >
          <option value="">Semua status</option>
          <option v-for="option in statusOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[900px] text-left text-sm">
          <thead class="bg-forge-light/60 text-[11px] uppercase tracking-wide text-forge-slate">
            <tr>
              <th class="px-4 py-3 font-semibold">Member</th>
              <th class="px-4 py-3 font-semibold">Tanggal</th>
              <th class="px-4 py-3 font-semibold">Check-in</th>
              <th class="px-4 py-3 font-semibold">Check-out</th>
              <th class="px-4 py-3 font-semibold">Durasi</th>
              <th class="px-4 py-3 font-semibold">Metode</th>
              <th class="px-4 py-3 font-semibold">Status</th>
              <th class="px-4 py-3 font-semibold">Dicatat oleh</th>
              <th v-if="isManager" class="px-4 py-3 font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/5">
            <tr v-if="loading">
              <td :colspan="isManager ? 9 : 8" class="px-4 py-10 text-center text-sm text-forge-slate">
                Memuat attendance...
              </td>
            </tr>
            <tr v-else-if="attendance.length === 0">
              <td :colspan="isManager ? 9 : 8" class="px-4 py-10 text-center text-sm text-forge-slate">
                Belum ada attendance yang cocok dengan filter.
              </td>
            </tr>
            <template v-else>
              <tr v-for="record in attendance" :key="record.id" class="align-middle">
                <td class="px-4 py-3">
                  <p class="font-semibold text-forge-black">{{ record.memberName }}</p>
                  <p class="text-xs text-forge-slate">{{ record.memberCode }}</p>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ formatDate(record.attendanceDate) }}
                </td>
                <td class="px-4 py-3 text-xs font-semibold text-forge-black">
                  {{ formatTime(record.checkInAt) }}
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ formatTime(record.checkOutAt) }}
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ formatMinutes(record.durationMinutes) }}
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ methodLabel(record.method) }}
                </td>
                <td class="px-4 py-3">
                  <span
                    class="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    :class="statusClass(record.status)"
                  >
                    {{ statusLabel(record.status) }}
                  </span>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ record.recordedBy?.name ?? '—' }}
                </td>
                <td v-if="isManager" class="px-4 py-3">
                  <button
                    v-if="!record.checkOutAt"
                    type="button"
                    :disabled="checkingOutId === record.id"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-2.5 py-1.5 text-xs font-semibold text-forge-slate hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
                    @click="checkOut(record)"
                  >
                    <LogOut class="h-3.5 w-3.5" />
                    {{ checkingOutId === record.id ? 'Memproses...' : 'Check-out' }}
                  </button>
                  <span v-else class="inline-flex items-center gap-1 text-xs text-forge-slate">
                    <CheckCircle2 class="h-3.5 w-3.5 text-forge-success" />
                    Selesai
                  </span>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between">
        <p>Menampilkan {{ rangeStart }}–{{ rangeEnd }} dari {{ total }} attendance</p>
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
    </section>

    <!-- Manual check-in modal -->
    <div
      v-if="showForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="closeForm"
    >
      <div class="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="flex items-center gap-2 font-heading text-lg font-bold text-forge-black">
              <CalendarCheck class="h-4 w-4 text-forge-teal" />
              Check-in member
            </h2>
            <p class="mt-1 text-sm text-forge-slate">
              Pilih member dengan membership aktif. Satu member hanya bisa check-in sekali per hari.
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup form"
            @click="closeForm"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="mt-5 space-y-4" @submit.prevent="submitCheckIn">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="att-member">
              Member
            </label>
            <div v-if="selectedMember" class="rounded-xl border border-forge-teal/30 bg-forge-teal/5 p-3">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="font-semibold text-forge-black">{{ selectedMember.fullName }}</p>
                  <p class="text-xs text-forge-slate">
                    {{ selectedMember.memberCode }} · {{ selectedMember.phone }}
                  </p>
                  <p class="mt-1 text-xs">
                    <span
                      v-if="selectedMember.activeMembership"
                      class="font-semibold text-forge-success"
                    >
                      Membership aktif: {{ selectedMember.activeMembership.planName }}
                    </span>
                    <span v-else class="font-semibold text-red-600">
                      Tidak ada membership aktif — check-in akan ditolak.
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  class="rounded-lg px-2 py-1 text-xs font-semibold text-forge-slate hover:bg-black/5"
                  @click="selectedMember = null"
                >
                  Ganti
                </button>
              </div>
            </div>
            <template v-else>
              <div class="relative">
                <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forge-slate" />
                <input
                  id="att-member"
                  v-model="memberSearch"
                  type="search"
                  placeholder="Cari nama, kode member, atau telepon..."
                  class="w-full rounded-xl border border-black/10 bg-white py-2.5 pl-9 pr-3.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
                />
              </div>
              <div
                v-if="memberLoading"
                class="mt-2 rounded-xl border border-black/5 px-3 py-2 text-xs text-forge-slate"
              >
                Mencari member...
              </div>
              <div
                v-else-if="memberResults.length > 0"
                class="mt-2 max-h-56 divide-y divide-black/5 overflow-y-auto rounded-xl border border-black/10"
              >
                <button
                  v-for="member in memberResults"
                  :key="member.id"
                  type="button"
                  class="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-forge-light/60"
                  @click="selectMember(member)"
                >
                  <span>
                    <span class="block text-sm font-semibold text-forge-black">
                      {{ member.fullName }}
                    </span>
                    <span class="block text-xs text-forge-slate">
                      {{ member.memberCode }} · {{ member.phone }}
                    </span>
                  </span>
                  <span
                    class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    :class="
                      member.activeMembership
                        ? 'bg-forge-success/10 text-forge-success'
                        : 'bg-red-50 text-red-600'
                    "
                  >
                    {{ member.activeMembership ? 'Aktif' : 'Tanpa membership' }}
                  </span>
                </button>
              </div>
              <p
                v-else-if="memberSearch.trim()"
                class="mt-2 rounded-xl border border-black/5 px-3 py-2 text-xs text-forge-slate"
              >
                Member tidak ditemukan.
              </p>
            </template>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="att-time">
                Waktu check-in
              </label>
              <input
                id="att-time"
                v-model="checkInAt"
                type="datetime-local"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="att-notes">
                Catatan (opsional)
              </label>
              <input
                id="att-notes"
                v-model="notes"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
                placeholder="Misal: sesi pagi"
              />
            </div>
          </div>

          <div class="flex items-center gap-3">
            <button
              type="submit"
              :disabled="saving"
              class="inline-flex items-center justify-center rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ saving ? 'Menyimpan...' : 'Simpan check-in' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-forge-slate hover:bg-black/5"
              @click="closeForm"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- QR check-in modal -->
    <div
      v-if="showQr"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="closeQr"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="flex items-center gap-2 font-heading text-lg font-bold text-forge-black">
              <QrCode class="h-4 w-4 text-forge-teal" />
              QR Check-in
            </h2>
            <p class="mt-1 text-sm text-forge-slate">
              Tampilkan QR ini di area gym. Member yang login dapat memindai QR untuk check-in
              otomatis.
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup QR"
            @click="closeQr"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <p
          v-if="qrError"
          class="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {{ qrError }}
        </p>

        <div v-if="qrLoading && !qrToken" class="mt-6 flex justify-center py-10">
          <p class="text-sm text-forge-slate">Membuat QR...</p>
        </div>

        <div v-else-if="qrToken" class="mt-5 flex flex-col items-center gap-3">
          <img
            :src="qrToken.qrDataUrl"
            alt="QR check-in attendance"
            class="h-64 w-64 rounded-xl border border-black/10 bg-white p-2"
          />
          <p class="text-center text-xs text-forge-slate">
            Berlaku sampai {{ formatDate(qrToken.expiresAt, true) }}. QR diperbarui otomatis.
          </p>
          <div class="flex items-center gap-2">
            <button
              type="button"
              :disabled="qrLoading"
              class="inline-flex items-center gap-2 rounded-xl border border-black/10 px-3 py-2 text-xs font-semibold text-forge-slate hover:bg-black/5 disabled:opacity-50"
              @click="fetchQrToken"
            >
              <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': qrLoading }" />
              Perbarui sekarang
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-3 py-2 text-xs font-semibold text-forge-slate hover:bg-black/5"
              @click="closeQr"
            >
              Tutup
            </button>
          </div>
        </div>

        <p class="mt-4 rounded-xl bg-forge-light px-3 py-2 text-[11px] leading-relaxed text-forge-slate">
          Alur: member memindai QR dengan kamera ponsel → halaman attendance terbuka → check-in
          tercatat otomatis. Check-in tetap divalidasi membership aktif dan aturan satu check-in
          per hari di backend.
        </p>
      </div>
    </div>
  </div>
</template>
