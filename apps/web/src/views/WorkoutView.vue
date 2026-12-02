<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Activity,
  CalendarDays,
  ChevronRight,
  Clock,
  Dumbbell,
  Play,
  Search,
  X,
} from 'lucide-vue-next'
import { Role, WorkoutSessionStatus } from '@forge/shared'
import type {
  ApiResponse,
  MemberSummary,
  Paginated,
  ProgramAssignmentDetail,
  ProgramAssignmentSummary,
  WorkoutSessionStatus as WorkoutSessionStatusType,
  WorkoutSessionSummary,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatDate } from '@/services/format'
import { useAuthStore } from '@/stores/auth'

interface StartForm {
  memberId: string
  assignmentId: string
  dayOrder: number
  notes: string
}

const auth = useAuthStore()
const router = useRouter()

const isMember = computed(() => auth.role === Role.Member)

const sessions = ref<WorkoutSessionSummary[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(12)
const search = ref('')
const statusFilter = ref<WorkoutSessionStatusType | ''>('')

const loading = ref(false)
const error = ref('')
const notice = ref('')

const showStart = ref(false)
const starting = ref(false)
const memberOptions = ref<MemberSummary[]>([])
const assignmentOptions = ref<ProgramAssignmentSummary[]>([])
const loadingAssignments = ref(false)
const selectedAssignment = ref<ProgramAssignmentDetail | null>(null)
const loadingDays = ref(false)
const startForm = ref<StartForm>(emptyStartForm())

const statusOptions: Array<{ value: WorkoutSessionStatusType; label: string }> = [
  { value: WorkoutSessionStatus.InProgress, label: 'Berjalan' },
  { value: WorkoutSessionStatus.Completed, label: 'Selesai' },
  { value: WorkoutSessionStatus.Abandoned, label: 'Dibatalkan' },
]

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
const rangeStart = computed(() =>
  total.value === 0 ? 0 : (page.value - 1) * pageSize.value + 1,
)
const rangeEnd = computed(() => Math.min(page.value * pageSize.value, total.value))
const trainingDays = computed(
  () => selectedAssignment.value?.snapshot.days.filter((day) => !day.isRestDay) ?? [],
)
const hasRunning = computed(() =>
  sessions.value.some((session) => session.status === WorkoutSessionStatus.InProgress),
)

function emptyStartForm(): StartForm {
  return { memberId: '', assignmentId: '', dayOrder: 0, notes: '' }
}

function statusLabel(value: WorkoutSessionStatusType): string {
  return statusOptions.find((option) => option.value === value)?.label ?? value
}

function statusClass(value: WorkoutSessionStatusType): string {
  if (value === WorkoutSessionStatus.InProgress) return 'bg-amber-100 text-amber-700'
  if (value === WorkoutSessionStatus.Completed) return 'bg-forge-success/10 text-forge-success'
  return 'bg-black/5 text-forge-slate'
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0m'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours > 0) return `${hours}j ${minutes}m`
  return `${minutes}m`
}

function formatVolume(value: string): string {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric <= 0) return '—'
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(numeric)} kg`
}

async function fetchSessions(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<Paginated<WorkoutSessionSummary>>>('/sessions', {
      params: {
        page: page.value,
        pageSize: pageSize.value,
        search: search.value.trim() || undefined,
        status: statusFilter.value || undefined,
      },
    })
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal memuat riwayat latihan.')
    sessions.value = data.data.items
    total.value = data.data.total
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat riwayat latihan.')
  } finally {
    loading.value = false
  }
}

async function fetchMembers(): Promise<void> {
  if (isMember.value) return
  try {
    const { data } = await api.get<ApiResponse<Paginated<MemberSummary>>>('/members', {
      params: { page: 1, pageSize: 100 },
    })
    memberOptions.value = (data.data?.items ?? []).filter(
      (member) => member.status !== 'archived',
    )
  } catch {
    // Non-critical; member can retry by reopening the modal.
  }
}

async function fetchAssignments(): Promise<void> {
  if (!isMember.value && !startForm.value.memberId) {
    assignmentOptions.value = []
    selectedAssignment.value = null
    return
  }
  loadingAssignments.value = true
  selectedAssignment.value = null
  startForm.value.assignmentId = ''
  startForm.value.dayOrder = 0
  try {
    const { data } = await api.get<ApiResponse<Paginated<ProgramAssignmentSummary>>>(
      '/assignments',
      {
        params: {
          page: 1,
          pageSize: 100,
          status: 'active',
          memberId: isMember.value ? undefined : startForm.value.memberId,
        },
      },
    )
    assignmentOptions.value = data.data?.items ?? []
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat program aktif.')
  } finally {
    loadingAssignments.value = false
  }
}

async function handleAssignmentChange(): Promise<void> {
  selectedAssignment.value = null
  startForm.value.dayOrder = 0
  if (!startForm.value.assignmentId) return
  loadingDays.value = true
  try {
    const { data } = await api.get<ApiResponse<ProgramAssignmentDetail>>(
      `/assignments/${startForm.value.assignmentId}`,
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal memuat program.')
    selectedAssignment.value = data.data
    startForm.value.dayOrder = trainingDays.value[0]?.order ?? 0
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat detail program.')
  } finally {
    loadingDays.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void fetchSessions()
  }, 350)
})

watch(statusFilter, () => {
  page.value = 1
  void fetchSessions()
})

watch(
  () => startForm.value.memberId,
  () => {
    if (showStart.value) void fetchAssignments()
  },
)

onMounted(() => {
  void fetchSessions()
  void fetchMembers()
})

function goToPage(next: number): void {
  if (next < 1 || next > totalPages.value || next === page.value) return
  page.value = next
  void fetchSessions()
}

function openStart(): void {
  error.value = ''
  notice.value = ''
  startForm.value = emptyStartForm()
  assignmentOptions.value = []
  selectedAssignment.value = null
  showStart.value = true
  if (isMember.value) void fetchAssignments()
}

function closeStart(): void {
  showStart.value = false
  assignmentOptions.value = []
  selectedAssignment.value = null
}

async function submitStart(): Promise<void> {
  if (starting.value) return
  if (!isMember.value && !startForm.value.memberId) {
    error.value = 'Member wajib dipilih.'
    return
  }
  if (!startForm.value.assignmentId) {
    error.value = 'Program aktif wajib dipilih.'
    return
  }
  if (!startForm.value.dayOrder) {
    error.value = 'Hari latihan wajib dipilih.'
    return
  }

  starting.value = true
  error.value = ''
  try {
    const payload: Record<string, unknown> = {
      assignmentId: startForm.value.assignmentId,
      dayOrder: startForm.value.dayOrder,
    }
    if (!isMember.value) payload.memberId = startForm.value.memberId
    if (startForm.value.notes.trim()) payload.notes = startForm.value.notes.trim()

    const { data } = await api.post<ApiResponse<{ id: string }>>('/sessions', payload)
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal memulai latihan.')
    showStart.value = false
    await router.push({ name: 'workout-session', params: { id: data.data.id } })
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memulai latihan.')
  } finally {
    starting.value = false
  }
}

function openSession(session: WorkoutSessionSummary): void {
  void router.push({ name: 'workout-session', params: { id: session.id } })
}
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">
          Performance
        </p>
        <h1 class="mt-1 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
          {{ isMember ? 'Latihan Saya' : 'Riwayat Latihan' }}
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          {{
            isMember
              ? 'Mulai sesi, catat set, dan lihat riwayat performa Anda.'
              : 'Pantau sesi latihan member beserta volume dan penyelesaian set.'
          }}
        </p>
      </div>
      <button
        type="button"
        class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
        @click="openStart"
      >
        <Play class="h-4 w-4" />
        Mulai latihan
      </button>
    </header>

    <p v-if="error" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {{ error }}
    </p>
    <p
      v-if="notice"
      class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
    >
      {{ notice }}
    </p>
    <p
      v-if="hasRunning"
      class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
    >
      Ada sesi latihan yang masih berjalan. Buka sesi tersebut untuk melanjutkan.
    </p>

    <section class="rounded-2xl border border-black/5 bg-white shadow-sm">
      <div class="flex flex-col gap-3 border-b border-black/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative w-full sm:max-w-xs">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forge-slate" />
          <input
            v-model="search"
            type="search"
            :placeholder="isMember ? 'Cari hari atau program...' : 'Cari member atau hari...'"
            class="w-full rounded-xl border border-black/10 bg-white py-2.5 pl-9 pr-3.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
          />
        </div>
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

      <div v-if="loading" class="px-4 py-12 text-center text-sm text-forge-slate">
        Memuat riwayat latihan...
      </div>
      <div
        v-else-if="sessions.length === 0"
        class="px-4 py-12 text-center text-sm text-forge-slate"
      >
        {{ isMember ? 'Belum ada sesi latihan. Mulai latihan pertama Anda.' : 'Belum ada sesi latihan yang cocok dengan filter.' }}
      </div>
      <div v-else class="grid gap-3 p-4 sm:grid-cols-2">
        <button
          v-for="session in sessions"
          :key="session.id"
          type="button"
          class="group flex flex-col gap-3 rounded-xl border border-black/10 p-4 text-left transition hover:border-forge-teal/40 hover:bg-forge-teal/[0.03]"
          @click="openSession(session)"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="truncate font-heading text-base font-bold text-forge-black">
                {{ session.dayName ?? 'Latihan' }}
              </p>
              <p class="truncate text-xs text-forge-slate">
                {{ session.programName ?? 'Tanpa program' }}
                <span v-if="session.versionNumber"> · v{{ session.versionNumber }}</span>
              </p>
              <p v-if="!isMember" class="mt-1 truncate text-xs font-medium text-forge-black">
                {{ session.memberName }} · {{ session.memberCode }}
              </p>
            </div>
            <span
              class="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold"
              :class="statusClass(session.status)"
            >
              {{ statusLabel(session.status) }}
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-forge-slate">
            <span class="inline-flex items-center gap-1">
              <CalendarDays class="h-3.5 w-3.5" />
              {{ formatDate(session.startedAt, true) }}
            </span>
            <span class="inline-flex items-center gap-1">
              <Clock class="h-3.5 w-3.5" />
              {{ formatDuration(session.durationSeconds) }}
            </span>
            <span class="inline-flex items-center gap-1">
              <Dumbbell class="h-3.5 w-3.5" />
              {{ session.completedSetCount }}/{{ Math.max(session.setCount, session.completedSetCount) }} set
            </span>
            <span class="inline-flex items-center gap-1">
              <Activity class="h-3.5 w-3.5" />
              {{ formatVolume(session.totalVolume) }}
            </span>
          </div>

          <span
            class="inline-flex items-center gap-1 text-xs font-semibold text-forge-teal"
          >
            {{ session.status === WorkoutSessionStatus.InProgress ? 'Lanjutkan sesi' : 'Lihat ringkasan' }}
            <ChevronRight class="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
          </span>
        </button>
      </div>

      <div class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between">
        <p>Menampilkan {{ rangeStart }}–{{ rangeEnd }} dari {{ total }} sesi</p>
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

    <!-- Start session modal -->
    <div
      v-if="showStart"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="closeStart"
    >
      <div class="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Mulai latihan</h2>
            <p class="mt-1 text-sm text-forge-slate">
              Pilih program aktif dan hari latihan. Target akan disalin dari snapshot versi program.
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup form"
            @click="closeStart"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="mt-5 space-y-4" @submit.prevent="submitStart">
          <div v-if="!isMember">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ws-member">
              Member
            </label>
            <select
              id="ws-member"
              v-model="startForm.memberId"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Pilih member</option>
              <option v-for="member in memberOptions" :key="member.id" :value="member.id">
                {{ member.fullName }} — {{ member.memberCode }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ws-assignment">
              Program aktif
            </label>
            <select
              id="ws-assignment"
              v-model="startForm.assignmentId"
              required
              :disabled="loadingAssignments || (!isMember && !startForm.memberId)"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal disabled:bg-black/5 disabled:text-forge-slate"
              @change="handleAssignmentChange"
            >
              <option value="">
                {{
                  loadingAssignments
                    ? 'Memuat program...'
                    : assignmentOptions.length === 0
                      ? 'Tidak ada program aktif'
                      : 'Pilih program'
                }}
              </option>
              <option
                v-for="assignment in assignmentOptions"
                :key="assignment.id"
                :value="assignment.id"
              >
                {{ assignment.programName }} (v{{ assignment.versionNumber }})
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ws-day">
              Hari latihan
            </label>
            <select
              id="ws-day"
              v-model.number="startForm.dayOrder"
              required
              :disabled="loadingDays || trainingDays.length === 0"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal disabled:bg-black/5 disabled:text-forge-slate"
            >
              <option :value="0">
                {{ loadingDays ? 'Memuat hari...' : 'Pilih hari' }}
              </option>
              <option v-for="day in trainingDays" :key="day.order" :value="day.order">
                {{ day.order }}. {{ day.name }} — {{ day.exercises.length }} exercise
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ws-notes">
              Catatan sesi (opsional)
            </label>
            <textarea
              id="ws-notes"
              v-model="startForm.notes"
              rows="2"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div class="flex items-center gap-3">
            <button
              type="submit"
              :disabled="starting"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Play class="h-4 w-4" />
              {{ starting ? 'Memulai...' : 'Mulai sekarang' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-forge-slate hover:bg-black/5"
              @click="closeStart"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
