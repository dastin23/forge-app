<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Activity, BarChart3, CheckCircle2, Dumbbell, Users, X } from 'lucide-vue-next'
import { Role } from '@forge/shared'
import type {
  ApiResponse,
  ExerciseProgressSummary,
  ExerciseProgressionDetail,
  MemberSummary,
  Paginated,
  PerformanceTrend,
  PersonalRecordEntry,
  PersonalRecordType,
  ProgressionState,
  ProgressionSummary,
  VolumeTrendPoint,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatDate } from '@/services/format'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const isMember = computed(() => auth.role === Role.Member)

const members = ref<MemberSummary[]>([])
const selectedMemberId = ref('')
const weeks = ref(8)

const summary = ref<ProgressionSummary | null>(null)
const loading = ref(false)
const error = ref('')

const selectedExerciseId = ref<string | null>(null)
const detail = ref<ExerciseProgressionDetail | null>(null)
const detailLoading = ref(false)
const detailError = ref('')

const stateLabels: Record<ProgressionState, string> = {
  maintain: 'Pertahankan',
  increase_suggested: 'Naikkan beban',
  reps_progression: 'Progresi rep',
  performance_declined: 'Performa turun',
  review_required: 'Review trainer',
  pr_achieved: 'PR baru',
}

const stateClasses: Record<ProgressionState, string> = {
  maintain: 'bg-black/5 text-forge-slate',
  increase_suggested: 'bg-emerald-100 text-emerald-700',
  reps_progression: 'bg-sky-100 text-sky-700',
  performance_declined: 'bg-amber-100 text-amber-700',
  review_required: 'bg-red-100 text-red-700',
  pr_achieved: 'bg-forge-teal/10 text-forge-teal',
}

const trendLabels: Record<PerformanceTrend, string> = {
  improving: 'Meningkat',
  maintaining: 'Stabil',
  declining: 'Menurun',
  insufficient_data: 'Belum cukup data',
}

const trendClasses: Record<PerformanceTrend, string> = {
  improving: 'text-forge-success',
  maintaining: 'text-forge-slate',
  declining: 'text-red-600',
  insufficient_data: 'text-forge-slate',
}

const prLabels: Record<PersonalRecordType, string> = {
  max_weight: 'Beban maksimum',
  best_estimated_one_rm: 'Estimasi 1RM',
  best_volume: 'Volume sesi',
  best_reps_at_weight: 'Rep terbaik di beban max',
}

const totalPages = computed(() => Math.max(1, Math.ceil(members.value.length / 100)))
const exerciseRows = computed(() => summary.value?.exercises ?? [])
const maxWeeklyVolume = computed(() => {
  const values = summary.value?.volumeTrend.map((point) => Number(point.volume)) ?? []
  return Math.max(1, ...values)
})
const hasHistory = computed(() => (detail.value?.history.length ?? 0) > 0)

const sparklinePoints = computed(() => {
  const points = detail.value?.history ?? []
  const values = points.map((point) => Number(point.estimatedOneRm ?? point.topWeight ?? 0))
  if (values.length < 2) return ''
  const max = Math.max(...values)
  const min = Math.min(...values)
  const range = max - min || 1
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 300
      const y = 70 - ((value - min) / range) * 60
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
})

function formatVolume(value: string | number | null | undefined): string {
  const numeric = typeof value === 'string' ? Number(value) : (value ?? 0)
  if (!Number.isFinite(numeric) || numeric <= 0) return '0 kg'
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(numeric)} kg`
}

function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '0%'
  return `${Math.round(value * 1000) / 10}%`
}

function barHeight(point: VolumeTrendPoint): string {
  const value = Number(point.volume)
  if (!Number.isFinite(value) || value <= 0) return '4px'
  return `${Math.max(4, Math.round((value / maxWeeklyVolume.value) * 120))}px`
}

function prValue(record: PersonalRecordEntry): string {
  if (record.type === 'best_volume') return formatVolume(record.value)
  if (record.type === 'best_reps_at_weight') {
    return `${record.value} rep${record.weight ? ` @ ${record.weight} kg` : ''}`
  }
  return `${record.value} kg`
}

function stateLabel(state: ProgressionState): string {
  return stateLabels[state] ?? state
}

function stateClass(state: ProgressionState): string {
  return stateClasses[state] ?? 'bg-black/5 text-forge-slate'
}

function trendLabel(trend: PerformanceTrend): string {
  return trendLabels[trend] ?? trend
}

function trendClass(trend: PerformanceTrend): string {
  return trendClasses[trend] ?? 'text-forge-slate'
}

function trendSymbol(trend: PerformanceTrend): string {
  if (trend === 'improving') return '↑'
  if (trend === 'declining') return '↓'
  return '→'
}

async function fetchMembers(): Promise<void> {
  if (isMember.value) return
  try {
    const { data } = await api.get<ApiResponse<Paginated<MemberSummary>>>('/members', {
      params: { page: 1, pageSize: 100 },
    })
    members.value = data.data?.items ?? []
    if (!selectedMemberId.value && members.value.length > 0) {
      selectedMemberId.value = members.value[0]!.id
    }
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat daftar member.')
  }
}

async function fetchSummary(): Promise<void> {
  if (!isMember.value && !selectedMemberId.value) return
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<ProgressionSummary>>('/progression/summary', {
      params: {
        memberId: isMember.value ? undefined : selectedMemberId.value,
        weeks: weeks.value,
      },
    })
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal memuat progress.')
    summary.value = data.data
    if (
      selectedExerciseId.value &&
      !data.data.exercises.some((row) => row.exerciseId === selectedExerciseId.value)
    ) {
      selectedExerciseId.value = null
      detail.value = null
    }
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat progress.')
  } finally {
    loading.value = false
  }
}

async function fetchDetail(): Promise<void> {
  if (!selectedExerciseId.value) return
  detailLoading.value = true
  detailError.value = ''
  try {
    const { data } = await api.get<ApiResponse<ExerciseProgressionDetail>>(
      `/progression/exercises/${selectedExerciseId.value}`,
      {
        params: {
          memberId: isMember.value ? undefined : selectedMemberId.value,
          limit: 12,
        },
      },
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal memuat detail progres.')
    detail.value = data.data
  } catch (caught) {
    detailError.value = getApiErrorMessage(caught, 'Gagal memuat detail progres.')
  } finally {
    detailLoading.value = false
  }
}

function selectExercise(row: ExerciseProgressSummary): void {
  selectedExerciseId.value = row.exerciseId
  detail.value = null
  void fetchDetail()
}

function closeDetail(): void {
  selectedExerciseId.value = null
  detail.value = null
  detailError.value = ''
}

watch(selectedMemberId, () => {
  closeDetail()
  if (selectedMemberId.value) void fetchSummary()
})

watch(weeks, () => {
  void fetchSummary()
  if (selectedExerciseId.value) void fetchDetail()
})

onMounted(() => {
  if (isMember.value) {
    void fetchSummary()
  } else {
    void fetchMembers()
  }
})
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">
          Progression
        </p>
        <h1 class="mt-1 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
          {{ isMember ? 'Progress Saya' : 'Progress Member' }}
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          Double progression, volume, personal record, dan estimasi 1RM dari sesi yang selesai.
        </p>
      </div>

      <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
        <select
          v-if="!isMember"
          v-model="selectedMemberId"
          class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
        >
          <option value="">Pilih member</option>
          <option v-for="member in members" :key="member.id" :value="member.id">
            {{ member.fullName }} — {{ member.memberCode }}
          </option>
        </select>
        <select
          v-model.number="weeks"
          class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
        >
          <option :value="4">4 minggu</option>
          <option :value="8">8 minggu</option>
          <option :value="12">12 minggu</option>
          <option :value="26">26 minggu</option>
          <option :value="52">52 minggu</option>
        </select>
      </div>
    </header>

    <p v-if="error" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {{ error }}
    </p>

    <div
      v-if="!isMember && members.length === 0"
      class="rounded-2xl border border-black/5 bg-white px-4 py-12 text-center text-sm text-forge-slate shadow-sm"
    >
      Belum ada member yang dapat dilihat.
    </div>

    <div
      v-else-if="loading && !summary"
      class="rounded-2xl border border-black/5 bg-white px-4 py-12 text-center text-sm text-forge-slate shadow-sm"
    >
      Memuat progress...
    </div>

    <template v-else-if="summary">
      <div class="flex flex-col gap-2 rounded-2xl border border-black/5 bg-white px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-center gap-2 text-sm text-forge-black">
          <Users class="h-4 w-4 text-forge-slate" />
          <span class="font-semibold">{{ summary.member.fullName }}</span>
          <span class="text-forge-slate">· {{ summary.member.memberCode }}</span>
          <span v-if="summary.member.assignedTrainerName" class="text-forge-slate">
            · Trainer {{ summary.member.assignedTrainerName }}
          </span>
        </div>
        <p class="text-xs text-forge-slate">
          {{ formatDate(summary.period.from) }} – {{ formatDate(summary.period.to) }}
          <span v-if="loading"> · memuat...</span>
        </p>
      </div>

      <section class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">Sesi selesai</p>
            <CheckCircle2 class="h-4 w-4 text-forge-success" />
          </div>
          <p class="mt-2 font-heading text-2xl font-bold text-forge-black">
            {{ summary.totals.sessionsCompleted }}
          </p>
          <p class="mt-1 text-xs text-forge-slate">
            dari {{ summary.totals.sessionsStarted }} sesi dimulai ·
            {{ summary.totals.sessionsAbandoned }} dibatalkan
          </p>
        </div>

        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">Konsistensi</p>
            <Activity class="h-4 w-4 text-forge-teal" />
          </div>
          <p class="mt-2 font-heading text-2xl font-bold text-forge-black">
            {{ formatPercent(summary.totals.completionRate) }}
          </p>
          <p class="mt-1 text-xs text-forge-slate">
            {{ summary.totals.averageSessionsPerWeek }} sesi/minggu ·
            {{ summary.totals.activeWeeks }}/{{ summary.period.weeks }} minggu aktif
          </p>
        </div>

        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">Volume</p>
            <BarChart3 class="h-4 w-4 text-forge-slate" />
          </div>
          <p class="mt-2 font-heading text-2xl font-bold text-forge-black">
            {{ formatVolume(summary.totals.totalVolume) }}
          </p>
          <p class="mt-1 text-xs text-forge-slate">
            rata-rata {{ formatVolume(summary.totals.averageSessionVolume) }}/sesi
          </p>
        </div>

        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">PR periode</p>
            <Dumbbell class="h-4 w-4 text-forge-teal" />
          </div>
          <p class="mt-2 font-heading text-2xl font-bold text-forge-black">
            {{ summary.recentPersonalRecords.length }}
          </p>
          <p class="mt-1 text-xs text-forge-slate">
            {{ summary.totals.totalCompletedSets }} set selesai ·
            {{ summary.totals.totalReps }} rep
          </p>
        </div>
      </section>

      <section class="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm sm:p-5">
          <div class="flex items-center justify-between">
            <h2 class="font-heading text-lg font-bold text-forge-black">Volume per minggu</h2>
            <span class="text-xs text-forge-slate">Total beban × rep</span>
          </div>
          <div class="mt-4 flex h-40 items-end gap-2 overflow-x-auto pb-1">
            <div
              v-for="point in summary.volumeTrend"
              :key="point.weekStart"
              class="flex min-w-[2.25rem] flex-1 flex-col items-center justify-end gap-1"
              :title="`${point.label}: ${formatVolume(point.volume)} · ${point.sessionsCompleted} sesi`"
            >
              <div
                class="w-full rounded-t-md bg-forge-teal/70 transition hover:bg-forge-teal"
                :style="{ height: barHeight(point) }"
              />
              <span class="text-[10px] text-forge-slate">{{ point.label }}</span>
            </div>
          </div>
          <p v-if="summary.totals.sessionsCompleted === 0" class="mt-2 text-sm text-forge-slate">
            Belum ada sesi selesai pada periode ini.
          </p>
        </div>

        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm sm:p-5">
          <h2 class="font-heading text-lg font-bold text-forge-black">Distribusi muscle group</h2>
          <div v-if="summary.muscleGroups.length === 0" class="mt-4 text-sm text-forge-slate">
            Belum ada data set selesai.
          </div>
          <div v-else class="mt-4 space-y-3">
            <div v-for="group in summary.muscleGroups" :key="group.muscleGroup">
              <div class="flex items-center justify-between text-xs">
                <span class="font-semibold text-forge-black">{{ group.muscleGroup }}</span>
                <span class="text-forge-slate">{{ formatVolume(group.volume) }}</span>
              </div>
              <div class="mt-1 h-2 overflow-hidden rounded-full bg-black/5">
                <div
                  class="h-full rounded-full bg-forge-teal"
                  :style="{ width: `${Math.max(2, Math.round(group.share * 100))}%` }"
                />
              </div>
              <p class="mt-0.5 text-[11px] text-forge-slate">{{ group.completedSetCount }} set · {{ formatPercent(group.share) }} volume</p>
            </div>
          </div>
        </div>
      </section>

      <section class="rounded-2xl border border-black/5 bg-white shadow-sm">
        <div class="flex items-center justify-between border-b border-black/5 p-4 sm:p-5">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Progres per exercise</h2>
            <p class="mt-1 text-sm text-forge-slate">
              Pilih exercise untuk melihat riwayat, PR, dan saran double progression.
            </p>
          </div>
          <span class="hidden text-xs text-forge-slate sm:block">{{ exerciseRows.length }} exercise</span>
        </div>

        <div v-if="exerciseRows.length === 0" class="px-4 py-12 text-center text-sm text-forge-slate">
          Belum ada exercise yang tercatat pada periode ini.
        </div>

        <div v-else class="grid gap-2 p-4 sm:grid-cols-2">
          <button
            v-for="row in exerciseRows"
            :key="row.exerciseId"
            type="button"
            class="flex flex-col gap-3 rounded-xl border p-3 text-left transition hover:border-forge-teal/40 hover:bg-forge-teal/[0.03]"
            :class="selectedExerciseId === row.exerciseId ? 'border-forge-teal/60 bg-forge-teal/[0.04]' : 'border-black/10'"
            @click="selectExercise(row)"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="truncate font-heading text-base font-bold text-forge-black">
                  {{ row.exerciseName }}
                </p>
                <p class="truncate text-xs text-forge-slate">
                  {{ row.muscleGroup }} · {{ row.equipment }} · {{ row.sessionCount }} sesi
                </p>
              </div>
              <span class="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold" :class="stateClass(row.state)">
                {{ stateLabel(row.state) }}
              </span>
            </div>

            <div class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div>
                <p class="text-forge-slate">Beban terakhir</p>
                <p class="font-semibold text-forge-black">
                  {{ row.latestTopWeight ? `${row.latestTopWeight} kg` : '—' }}
                  <span v-if="row.latestTopReps !== null">× {{ row.latestTopReps }}</span>
                </p>
              </div>
              <div>
                <p class="text-forge-slate">Est. 1RM</p>
                <p class="font-semibold text-forge-black">
                  {{ row.estimatedOneRm ? `${row.estimatedOneRm} kg` : '—' }}
                </p>
              </div>
              <div>
                <p class="text-forge-slate">Volume terakhir</p>
                <p class="font-semibold text-forge-black">{{ formatVolume(row.latestVolume) }}</p>
              </div>
              <div>
                <p class="text-forge-slate">PR periode</p>
                <p class="font-semibold text-forge-black">{{ row.personalRecordCount }}</p>
              </div>
            </div>

            <div class="flex items-center justify-between text-[11px]">
              <span :class="trendClass(row.trend)">
                {{ trendSymbol(row.trend) }} {{ trendLabel(row.trend) }}
              </span>
              <span v-if="row.suggestedWeight" class="font-semibold text-forge-teal">
                Saran: {{ row.suggestedWeight }} kg
              </span>
              <span v-else class="text-forge-slate">{{ formatDate(row.lastPerformedAt) }}</span>
            </div>
          </button>
        </div>
      </section>

      <section v-if="selectedExerciseId" class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="font-heading text-xl font-bold text-forge-black">Detail progres</h2>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-3 py-1.5 text-xs font-semibold text-forge-slate hover:bg-black/5"
            @click="closeDetail"
          >
            <X class="h-3.5 w-3.5" /> Tutup
          </button>
        </div>

        <p v-if="detailError" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {{ detailError }}
        </p>

        <div v-if="detailLoading" class="rounded-2xl border border-black/5 bg-white px-4 py-12 text-center text-sm text-forge-slate shadow-sm">
          Memuat detail progres...
        </div>

        <template v-else-if="detail">
          <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm sm:p-5">
            <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-wide text-forge-slate">
                  {{ detail.exercise.muscleGroup }} · {{ detail.exercise.equipment }}
                </p>
                <h3 class="mt-1 font-heading text-2xl font-bold text-forge-black">
                  {{ detail.exercise.name }}
                </h3>
                <p class="mt-1 text-xs text-forge-slate">
                  {{ detail.sessionCount }} sesi tercatat · total volume {{ formatVolume(detail.totalVolume) }}
                </p>
              </div>
              <span class="w-fit rounded-full px-3 py-1 text-xs font-semibold" :class="stateClass(detail.suggestion.state)">
                {{ stateLabel(detail.suggestion.state) }}
              </span>
            </div>

            <div class="mt-4 rounded-xl border border-forge-teal/20 bg-forge-teal/[0.04] p-4">
              <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">Saran progresi</p>
                  <p class="mt-1 text-sm text-forge-black">{{ detail.suggestion.rationale }}</p>
                </div>
                <div v-if="detail.suggestion.suggestedWeight" class="rounded-xl bg-white px-4 py-2 text-center shadow-sm">
                  <p class="text-[10px] font-semibold uppercase tracking-wide text-forge-slate">Beban berikutnya</p>
                  <p class="font-heading text-xl font-bold text-forge-black">
                    {{ detail.suggestion.suggestedWeight }} kg
                  </p>
                </div>
              </div>
              <p class="mt-3 text-xs text-forge-slate">
                Metode double progression · increment {{ detail.config.weightIncrement }} kg ·
                minimum {{ detail.config.progressionMinSessions }} sesi ·
                target {{ detail.config.targetSets ?? '—' }} set ·
                {{ detail.config.targetRepsMin ?? '—' }}–{{ detail.config.targetRepsMax ?? '—' }} rep
                <span v-if="detail.config.targetRpe"> · RPE {{ detail.config.targetRpe }}</span>
                <span v-if="detail.config.restSeconds !== null"> · rest {{ detail.config.restSeconds }}s</span>
              </p>
            </div>

            <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div class="rounded-xl bg-forge-light p-3">
                <p class="text-xs text-forge-slate">Beban sekarang</p>
                <p class="font-heading text-lg font-bold text-forge-black">
                  {{ detail.suggestion.currentWeight ? `${detail.suggestion.currentWeight} kg` : '—' }}
                </p>
                <p class="text-[11px] text-forge-slate">
                  sebelumnya {{ detail.suggestion.previousWeight ? `${detail.suggestion.previousWeight} kg` : '—' }}
                </p>
              </div>
              <div class="rounded-xl bg-forge-light p-3">
                <p class="text-xs text-forge-slate">Rep terakhir</p>
                <p class="font-heading text-lg font-bold text-forge-black">
                  {{ detail.suggestion.currentReps ?? '—' }}
                </p>
                <p class="text-[11px] text-forge-slate">
                  sebelumnya {{ detail.suggestion.previousReps ?? '—' }}
                </p>
              </div>
              <div class="rounded-xl bg-forge-light p-3">
                <p class="text-xs text-forge-slate">Est. 1RM terbaik</p>
                <p class="font-heading text-lg font-bold text-forge-black">
                  {{ detail.personalRecords.find((record) => record.type === 'best_estimated_one_rm')?.value ?? '—' }}
                  <span class="text-sm">kg</span>
                </p>
                <p class="text-[11px] text-forge-slate">Epley: weight × (1 + reps/30)</p>
              </div>
              <div class="rounded-xl bg-forge-light p-3">
                <p class="text-xs text-forge-slate">Tren</p>
                <p class="font-heading text-lg font-bold" :class="trendClass(detail.suggestion.trend)">
                  {{ trendSymbol(detail.suggestion.trend) }} {{ trendLabel(detail.suggestion.trend) }}
                </p>
                <p class="text-[11px] text-forge-slate">
                  {{ detail.suggestion.prAchieved ? 'PR di sesi terakhir' : 'Tidak ada PR baru' }}
                </p>
              </div>
            </div>

            <div class="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div
                v-for="record in detail.personalRecords"
                :key="record.type"
                class="rounded-xl border border-black/10 p-3"
              >
                <p class="text-[11px] font-semibold uppercase tracking-wide text-forge-slate">
                  {{ prLabels[record.type] }}
                </p>
                <p class="mt-1 font-heading text-lg font-bold text-forge-black">
                  {{ prValue(record) }}
                </p>
                <p class="text-[11px] text-forge-slate">{{ formatDate(record.achievedAt) }}</p>
              </div>
            </div>
          </div>

          <div class="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
            <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm sm:p-5">
              <div class="flex items-center justify-between">
                <h3 class="font-heading text-lg font-bold text-forge-black">Tren estimasi 1RM</h3>
                <span class="text-xs text-forge-slate">{{ detail.history.length }} sesi terakhir</span>
              </div>
              <div v-if="!hasHistory" class="mt-4 text-sm text-forge-slate">
                Belum ada riwayat untuk exercise ini.
              </div>
              <template v-else>
                <svg v-if="sparklinePoints" viewBox="0 0 300 80" class="mt-3 h-24 w-full text-forge-teal" preserveAspectRatio="none">
                  <polyline
                    :points="sparklinePoints"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
                <p v-else class="mt-3 text-sm text-forge-slate">Butuh minimal 2 sesi untuk menampilkan tren.</p>

                <div class="mt-3 max-h-64 overflow-y-auto">
                  <table class="w-full text-left text-xs">
                    <thead class="text-[10px] uppercase tracking-wide text-forge-slate">
                      <tr>
                        <th class="py-1.5 pr-2 font-semibold">Tanggal</th>
                        <th class="py-1.5 pr-2 font-semibold">Top set</th>
                        <th class="py-1.5 pr-2 font-semibold">Set</th>
                        <th class="py-1.5 pr-2 font-semibold">Volume</th>
                        <th class="py-1.5 font-semibold">Est. 1RM</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-black/5">
                      <tr v-for="point in [...detail.history].reverse()" :key="point.sessionId">
                        <td class="py-1.5 pr-2 text-forge-slate">{{ formatDate(point.performedAt) }}</td>
                        <td class="py-1.5 pr-2 font-semibold text-forge-black">
                          {{ point.topWeight ? `${point.topWeight} kg` : '—' }}
                          <span v-if="point.topReps !== null">× {{ point.topReps }}</span>
                        </td>
                        <td class="py-1.5 pr-2 text-forge-slate">
                          {{ point.completedSetCount }}/{{ point.targetSets ?? '—' }}
                        </td>
                        <td class="py-1.5 pr-2 text-forge-slate">{{ formatVolume(point.volume) }}</td>
                        <td class="py-1.5 text-forge-slate">
                          {{ point.estimatedOneRm ? `${point.estimatedOneRm} kg` : '—' }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </template>
            </div>

            <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm sm:p-5">
              <h3 class="font-heading text-lg font-bold text-forge-black">PR dalam periode</h3>
              <div v-if="summary.recentPersonalRecords.length === 0" class="mt-3 text-sm text-forge-slate">
                Belum ada PR baru pada periode ini.
              </div>
              <div v-else class="mt-3 space-y-2">
                <div
                  v-for="record in summary.recentPersonalRecords"
                  :key="`${record.exerciseId}-${record.type}`"
                  class="flex items-start justify-between gap-3 rounded-xl border border-black/10 px-3 py-2.5"
                >
                  <div class="min-w-0">
                    <p class="truncate text-sm font-semibold text-forge-black">{{ record.exerciseName }}</p>
                    <p class="text-xs text-forge-slate">{{ prLabels[record.type] }} · {{ formatDate(record.achievedAt) }}</p>
                  </div>
                  <span class="shrink-0 text-sm font-bold text-forge-teal">{{ prValue(record) }}</span>
                </div>
              </div>
            </div>
          </div>
        </template>
      </section>
    </template>
  </div>
</template>
