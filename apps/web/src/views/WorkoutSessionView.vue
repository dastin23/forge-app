<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Circle,
  Dumbbell,
  Plus,
  Repeat,
  Save,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-vue-next'
import { WorkoutSessionStatus } from '@forge/shared'
import type {
  ApiResponse,
  ExerciseSummary,
  Paginated,
  UpsertSetLogInput,
  WorkoutExerciseLogDetail,
  WorkoutSessionDetail,
  WorkoutSessionStatus as WorkoutSessionStatusType,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatDate } from '@/services/format'
import {
  isSoundEnabled,
  notificationPermission,
  playRestFinishedSound,
  requestNotificationPermission,
  setSoundEnabled,
  showRestFinishedNotification,
  unlockAudio,
  vibrateRestFinished,
} from '@/composables/useRestTimerAlert'

interface SetDraft {
  weight: string
  reps: string
  rpe: string
  completed: boolean
  notes: string
}

interface RestState {
  logId: string
  endsAt: number
  notified: boolean
}

const route = useRoute()
const router = useRouter()

const session = ref<WorkoutSessionDetail | null>(null)
const loading = ref(false)
const error = ref('')
const notice = ref('')

const now = ref(Date.now())
const setDrafts = reactive<Record<string, SetDraft>>({})
const extraSets = reactive<Record<string, number>>({})
const exerciseNotes = reactive<Record<string, string>>({})
const savingKeys = reactive<Record<string, boolean>>({})
const savedKeys = reactive<Record<string, boolean>>({})
const exerciseNotesSaving = reactive<Record<string, boolean>>({})
const debounceTimers: Record<string, ReturnType<typeof setTimeout>> = {}

const sessionNotes = ref('')
const sessionNotesSaving = ref(false)

const rest = ref<RestState | null>(null)
const soundEnabled = ref(isSoundEnabled())
const browserNotificationPermission = ref(notificationPermission())

const showFinish = ref(false)
const finishTarget = ref<WorkoutSessionStatusType>(WorkoutSessionStatus.Completed)
const finishing = ref(false)

const showSubstitute = ref(false)
const substituteTarget = ref<WorkoutExerciseLogDetail | null>(null)
const exerciseSearch = ref('')
const exerciseOptions = ref<ExerciseSummary[]>([])
const loadingExercises = ref(false)
const substituting = ref(false)

let tickTimer: ReturnType<typeof setInterval> | undefined
let searchTimer: ReturnType<typeof setTimeout> | undefined

const cacheKey = computed(() => `forge:workout:${String(route.params.id ?? '')}`)
const isInProgress = computed(() => session.value?.status === WorkoutSessionStatus.InProgress)
const isReadOnly = computed(() => !isInProgress.value)
const statusLabel = computed(() => {
  if (session.value?.status === WorkoutSessionStatus.Completed) return 'Selesai'
  if (session.value?.status === WorkoutSessionStatus.Abandoned) return 'Dibatalkan'
  return 'Berjalan'
})
const statusClass = computed(() => {
  if (session.value?.status === WorkoutSessionStatus.Completed) {
    return 'bg-forge-success/10 text-forge-success'
  }
  if (session.value?.status === WorkoutSessionStatus.Abandoned) {
    return 'bg-black/5 text-forge-slate'
  }
  return 'bg-amber-100 text-amber-700'
})
const elapsedSeconds = computed(() => {
  if (!session.value) return 0
  if (session.value.status !== WorkoutSessionStatus.InProgress) {
    return session.value.durationSeconds
  }
  return Math.max(
    0,
    Math.floor((now.value - new Date(session.value.startedAt).getTime()) / 1000),
  )
})
const plannedSetCount = computed(
  () => session.value?.exercises.reduce((sum, log) => sum + (log.targetSets ?? 0), 0) ?? 0,
)
const draftStats = computed(() => {
  let completedSetCount = 0
  let totalSetCount = 0
  let totalVolume = 0

  for (const log of session.value?.exercises ?? []) {
    const count = rowCount(log)
    totalSetCount += count
    for (let n = 1; n <= count; n += 1) {
      const draft = setDrafts[setKey(log.id, n)]
      if (!draft?.completed) continue
      completedSetCount += 1
      totalVolume += (Number(draft.weight) || 0) * (Number(draft.reps) || 0)
    }
  }

  return { completedSetCount, totalSetCount, totalVolume }
})
const restExerciseName = computed(() => {
  if (!rest.value) return ''
  return (
    session.value?.exercises.find((log) => log.id === rest.value?.logId)?.exerciseName ?? ''
  )
})
const restSecondsLeft = computed(() => {
  if (!rest.value) return 0
  return Math.max(0, Math.ceil((rest.value.endsAt - now.value) / 1000))
})
const restFinished = computed(() => rest.value?.notified === true)

function setKey(logId: string, setNumber: number): string {
  return `${logId}:${setNumber}`
}

function rowCount(log: WorkoutExerciseLogDetail): number {
  const base = Math.max(log.targetSets ?? 0, log.sets.length, 1)
  return base + (extraSets[log.id] ?? 0)
}

function readCache(): Record<string, Partial<SetDraft>> {
  try {
    const raw = localStorage.getItem(cacheKey.value)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, Partial<SetDraft>>)
      : {}
  } catch {
    return {}
  }
}

function persistCache(): void {
  if (!isInProgress.value) return
  try {
    localStorage.setItem(cacheKey.value, JSON.stringify(setDrafts))
  } catch {
    // Local storage can be unavailable; server autosave still applies.
  }
}

function clearCache(): void {
  try {
    localStorage.removeItem(cacheKey.value)
  } catch {
    // Ignore.
  }
}

function buildDraft(
  log: WorkoutExerciseLogDetail,
  setNumber: number,
  cached: Record<string, Partial<SetDraft>>,
): SetDraft {
  const existing = log.sets.find((set) => set.setNumber === setNumber)
  const cache = cached[setKey(log.id, setNumber)]
  const previousTop = log.previous?.sets[0]

  return {
    weight: existing?.weight ?? cache?.weight ?? previousTop?.weight ?? log.targetWeight ?? '',
    reps: existing?.reps?.toString() ?? cache?.reps ?? '',
    rpe: existing?.rpe ?? cache?.rpe ?? '',
    completed: existing?.completed ?? cache?.completed ?? false,
    notes: existing?.notes ?? cache?.notes ?? '',
  }
}

function draftFor(log: WorkoutExerciseLogDetail, setNumber: number): SetDraft {
  const key = setKey(log.id, setNumber)
  const existing = setDrafts[key]
  if (existing) return existing
  const created = buildDraft(log, setNumber, {})
  setDrafts[key] = created
  return created
}

function hydrateDrafts(): void {
  for (const key of Object.keys(setDrafts)) delete setDrafts[key]
  for (const key of Object.keys(extraSets)) delete extraSets[key]
  for (const key of Object.keys(exerciseNotes)) delete exerciseNotes[key]
  for (const key of Object.keys(savingKeys)) delete savingKeys[key]
  for (const key of Object.keys(savedKeys)) delete savedKeys[key]

  if (!session.value) return

  sessionNotes.value = session.value.notes ?? ''
  const cached = isInProgress.value ? readCache() : {}

  for (const log of session.value.exercises) {
    exerciseNotes[log.id] = log.notes ?? ''
    const count = Math.max(log.targetSets ?? 0, log.sets.length, 1)
    for (let n = 1; n <= count; n += 1) {
      setDrafts[setKey(log.id, n)] = buildDraft(log, n, cached)
    }
  }
}

function applySession(data: WorkoutSessionDetail): void {
  session.value = data
  hydrateDrafts()
}

async function loadSession(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<WorkoutSessionDetail>>(
      `/sessions/${String(route.params.id ?? '')}`,
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal memuat sesi latihan.')
    applySession(data.data)
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat sesi latihan.')
  } finally {
    loading.value = false
  }
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

function formatVolume(value: number | string): string {
  const numeric = typeof value === 'string' ? Number(value) : value
  if (!Number.isFinite(numeric) || numeric <= 0) return '0 kg'
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(numeric)} kg`
}

function formatTarget(log: WorkoutExerciseLogDetail): string {
  const reps =
    log.targetRepsMin !== null && log.targetRepsMax !== null
      ? `${log.targetRepsMin}–${log.targetRepsMax}`
      : (log.targetRepsMin ?? log.targetRepsMax ?? '—')
  const parts = [`${log.targetSets ?? '—'} set`, `${reps} rep`]
  if (log.targetWeight) parts.push(`${log.targetWeight} kg`)
  if (log.targetRpe) parts.push(`RPE ${log.targetRpe}`)
  if (log.restSeconds !== null) parts.push(`rest ${log.restSeconds}s`)
  return parts.join(' · ')
}

function formatPrevious(log: WorkoutExerciseLogDetail): string {
  if (!log.previous || log.previous.sets.length === 0) return ''
  return log.previous.sets
    .map((set) => `${set.weight ?? '—'}kg×${set.reps ?? '—'}`)
    .join(' · ')
}

function markSaving(key: string): void {
  savingKeys[key] = true
  delete savedKeys[key]
}

function markSaved(key: string): void {
  delete savingKeys[key]
  savedKeys[key] = true
  setTimeout(() => {
    delete savedKeys[key]
  }, 1600)
}

function isSavingLog(logId: string): boolean {
  return Object.keys(savingKeys).some((key) => key.startsWith(`${logId}:`))
}

function isSavedLog(logId: string): boolean {
  return Object.keys(savedKeys).some((key) => key.startsWith(`${logId}:`))
}

function scheduleSave(log: WorkoutExerciseLogDetail, setNumber: number): void {
  persistCache()
  const key = setKey(log.id, setNumber)
  const existing = debounceTimers[key]
  if (existing) clearTimeout(existing)
  debounceTimers[key] = setTimeout(() => {
    delete debounceTimers[key]
    void saveSet(log, setNumber)
  }, 600)
}

function buildSetPayload(draft: SetDraft): UpsertSetLogInput | null {
  const payload: UpsertSetLogInput = {}
  if (draft.weight.trim() !== '') payload.weight = Number(draft.weight)
  if (draft.reps.trim() !== '') payload.reps = Number(draft.reps)
  if (draft.rpe.trim() !== '') payload.rpe = Number(draft.rpe)
  if (draft.notes.trim() !== '') payload.notes = draft.notes.trim()
  if (draft.completed) payload.completed = true

  if (
    payload.weight === undefined &&
    payload.reps === undefined &&
    payload.rpe === undefined &&
    payload.notes === undefined &&
    payload.completed === undefined
  ) {
    return null
  }
  if (payload.completed && payload.reps === undefined) {
    error.value = 'Isi repetisi sebelum menandai set selesai.'
    return null
  }
  return payload
}

async function saveSet(log: WorkoutExerciseLogDetail, setNumber: number): Promise<void> {
  if (!session.value || isReadOnly.value) return
  const draft = setDrafts[setKey(log.id, setNumber)]
  if (!draft) return
  const payload = buildSetPayload(draft)
  if (!payload) return

  const key = setKey(log.id, setNumber)
  markSaving(key)
  try {
    const { data } = await api.put<ApiResponse<unknown>>(
      `/sessions/${session.value.id}/exercises/${log.id}/sets/${setNumber}`,
      payload,
    )
    if (!data.success) throw new Error(data.error ?? 'Gagal menyimpan set.')
    markSaved(key)
  } catch (caught) {
    delete savingKeys[key]
    error.value = getApiErrorMessage(caught, 'Gagal menyimpan set.')
  }
}

function onSetInput(
  log: WorkoutExerciseLogDetail,
  setNumber: number,
  field: 'weight' | 'reps' | 'rpe' | 'notes',
  event: Event,
): void {
  if (isReadOnly.value) return
  const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value
  const draft = draftFor(log, setNumber)
  draft[field] = value
  scheduleSave(log, setNumber)
}

function toggleSetComplete(log: WorkoutExerciseLogDetail, setNumber: number): void {
  if (isReadOnly.value) return
  const draft = draftFor(log, setNumber)
  if (!draft.completed) {
    if (draft.reps.trim() === '') {
      error.value = 'Isi repetisi sebelum menandai set selesai.'
      return
    }
    draft.completed = true
    startRest(log)
  } else {
    draft.completed = false
  }
  persistCache()
  void saveSet(log, setNumber)
}

function addSet(log: WorkoutExerciseLogDetail): void {
  if (isReadOnly.value) return
  const current = rowCount(log)
  if (current >= 20) {
    error.value = 'Maksimal 20 set per exercise.'
    return
  }
  extraSets[log.id] = (extraSets[log.id] ?? 0) + 1
  const nextNumber = current + 1
  const previous = setDrafts[setKey(log.id, current)]
  const created = buildDraft(log, nextNumber, {})
  if (previous?.weight) created.weight = previous.weight
  setDrafts[setKey(log.id, nextNumber)] = created
  persistCache()
}

function startRest(log: WorkoutExerciseLogDetail): void {
  const total = log.restSeconds && log.restSeconds > 0 ? log.restSeconds : 90
  rest.value = {
    logId: log.id,
    endsAt: Date.now() + total * 1000,
    notified: false,
  }
  void unlockAudio()
  void requestNotificationPermission().then((permission) => {
    browserNotificationPermission.value = permission
  })
}

function adjustRest(delta: number): void {
  if (!rest.value) return
  const base = Math.max(rest.value.endsAt, Date.now())
  const nextEndsAt = base + delta * 1000
  if (nextEndsAt <= Date.now()) {
    rest.value = null
    return
  }
  rest.value.endsAt = nextEndsAt
  rest.value.notified = false
  void unlockAudio()
}

function skipRest(): void {
  rest.value = null
}

function continueToNextSet(): void {
  const logId = rest.value?.logId
  rest.value = null
  if (!logId) return
  const card = document.getElementById(`exercise-${logId}`)
  card?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const log = session.value?.exercises.find((item) => item.id === logId)
  if (!log) return
  for (let setNumber = 1; setNumber <= rowCount(log); setNumber += 1) {
    if (!setDrafts[setKey(logId, setNumber)]?.completed) {
      document
        .getElementById(`set-${logId}-${setNumber}-reps`)
        ?.focus({ preventScroll: true })
      break
    }
  }
}

function toggleSound(): void {
  soundEnabled.value = !soundEnabled.value
  setSoundEnabled(soundEnabled.value)
  if (soundEnabled.value) void unlockAudio()
}

async function enableBrowserNotifications(): Promise<void> {
  browserNotificationPermission.value = await requestNotificationPermission()
}

function triggerRestFinishedAlert(): void {
  const current = rest.value
  if (!current || current.notified) return
  current.notified = true
  void playRestFinishedSound()
  vibrateRestFinished()
  showRestFinishedNotification(restExerciseName.value)
}

function tick(): void {
  now.value = Date.now()
  if (!rest.value || rest.value.notified) return
  if (rest.value.endsAt - now.value <= 0) triggerRestFinishedAlert()
}

function handleVisibilityChange(): void {
  if (document.visibilityState === 'visible') tick()
}

async function saveSessionNotes(): Promise<void> {
  if (!session.value || sessionNotesSaving.value) return
  sessionNotesSaving.value = true
  error.value = ''
  try {
    const { data } = await api.patch<ApiResponse<WorkoutSessionDetail>>(
      `/sessions/${session.value.id}`,
      { notes: sessionNotes.value.trim() },
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal menyimpan catatan.')
    session.value.notes = data.data.notes
    notice.value = 'Catatan sesi tersimpan.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menyimpan catatan.')
  } finally {
    sessionNotesSaving.value = false
  }
}

function noteFor(log: WorkoutExerciseLogDetail): string {
  return exerciseNotes[log.id] ?? ''
}

function onExerciseNoteInput(log: WorkoutExerciseLogDetail, event: Event): void {
  exerciseNotes[log.id] = (event.target as HTMLTextAreaElement).value
}

async function saveExerciseNotes(log: WorkoutExerciseLogDetail): Promise<void> {
  if (!session.value || exerciseNotesSaving[log.id]) return
  exerciseNotesSaving[log.id] = true
  error.value = ''
  try {
    const { data } = await api.patch<ApiResponse<WorkoutSessionDetail>>(
      `/sessions/${session.value.id}/exercises/${log.id}`,
      { notes: noteFor(log).trim() },
    )
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal menyimpan catatan exercise.')
    }
    session.value = data.data
    notice.value = 'Catatan exercise tersimpan.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menyimpan catatan exercise.')
  } finally {
    exerciseNotesSaving[log.id] = false
  }
}

function openFinish(target: WorkoutSessionStatusType): void {
  error.value = ''
  finishTarget.value = target
  showFinish.value = true
}

async function confirmFinish(): Promise<void> {
  if (!session.value || finishing.value) return
  finishing.value = true
  error.value = ''
  try {
    const { data } = await api.patch<ApiResponse<WorkoutSessionDetail>>(
      `/sessions/${session.value.id}`,
      { status: finishTarget.value },
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal menyelesaikan sesi.')
    rest.value = null
    clearCache()
    applySession(data.data)
    showFinish.value = false
    notice.value =
      data.data.status === WorkoutSessionStatus.Completed
        ? 'Sesi latihan selesai. Ringkasan performa sudah diperbarui.'
        : 'Sesi latihan dibatalkan dan tetap tersimpan sebagai riwayat.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menyelesaikan sesi.')
  } finally {
    finishing.value = false
  }
}

function openSubstitute(log: WorkoutExerciseLogDetail): void {
  if (isReadOnly.value) return
  substituteTarget.value = log
  exerciseSearch.value = ''
  exerciseOptions.value = []
  showSubstitute.value = true
  void fetchExercises()
}

function closeSubstitute(): void {
  showSubstitute.value = false
  substituteTarget.value = null
  exerciseOptions.value = []
}

async function fetchExercises(): Promise<void> {
  loadingExercises.value = true
  try {
    const { data } = await api.get<ApiResponse<Paginated<ExerciseSummary>>>('/exercises', {
      params: {
        page: 1,
        pageSize: 50,
        status: 'active',
        search: exerciseSearch.value.trim() || undefined,
      },
    })
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal memuat exercise.')
    exerciseOptions.value = data.data.items.filter(
      (exercise) => exercise.id !== substituteTarget.value?.exerciseId,
    )
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat exercise.')
  } finally {
    loadingExercises.value = false
  }
}

function onExerciseSearchInput(): void {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    void fetchExercises()
  }, 350)
}

async function submitSubstitute(exercise: ExerciseSummary): Promise<void> {
  if (!session.value || !substituteTarget.value || substituting.value) return
  substituting.value = true
  error.value = ''
  try {
    const { data } = await api.patch<ApiResponse<WorkoutSessionDetail>>(
      `/sessions/${session.value.id}/exercises/${substituteTarget.value.id}`,
      { exerciseId: exercise.id },
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal mengganti exercise.')
    applySession(data.data)
    showSubstitute.value = false
    substituteTarget.value = null
    notice.value = `Exercise diganti menjadi ${exercise.name}.`
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengganti exercise.')
  } finally {
    substituting.value = false
  }
}

function goBack(): void {
  void router.push({ name: 'workout' })
}

watch(
  () => route.params.id,
  () => {
    clearCache()
    void loadSession()
  },
)

onMounted(() => {
  void loadSession()
  tickTimer = setInterval(tick, 1000)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('focus', tick)
})

onUnmounted(() => {
  if (tickTimer) clearInterval(tickTimer)
  if (searchTimer) clearTimeout(searchTimer)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('focus', tick)
  for (const timer of Object.values(debounceTimers)) clearTimeout(timer)
})
</script>

<template>
  <div class="mx-auto w-full max-w-4xl space-y-5" :class="rest ? 'pb-28' : ''">
    <button
      type="button"
      class="inline-flex items-center gap-1.5 text-sm font-semibold text-forge-slate hover:text-forge-black"
      @click="goBack"
    >
      <ArrowLeft class="h-4 w-4" />
      Kembali ke riwayat
    </button>

    <p v-if="error" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {{ error }}
    </p>
    <p
      v-if="notice"
      class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
    >
      {{ notice }}
    </p>

    <div v-if="loading" class="rounded-2xl border border-black/5 bg-white px-4 py-16 text-center text-sm text-forge-slate shadow-sm">
      Memuat sesi latihan...
    </div>

    <template v-else-if="session">
      <header class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm sm:p-5">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-full px-2.5 py-1 text-[11px] font-semibold" :class="statusClass">
                {{ statusLabel }}
              </span>
              <span class="text-xs text-forge-slate">
                {{ formatDate(session.startedAt, true) }}
              </span>
            </div>
            <h1 class="mt-2 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
              {{ session.dayName ?? 'Sesi latihan' }}
            </h1>
            <p class="mt-1 text-sm text-forge-slate">
              {{ session.memberName }} · {{ session.programName ?? 'Tanpa program' }}
              <span v-if="session.versionNumber"> · v{{ session.versionNumber }}</span>
            </p>
          </div>

          <div class="flex items-center gap-3">
            <div class="rounded-xl bg-forge-light px-4 py-2 text-center">
              <p class="text-[10px] font-semibold uppercase tracking-wide text-forge-slate">Durasi</p>
              <p class="font-heading text-xl font-bold text-forge-black">
                {{ formatClock(elapsedSeconds) }}
              </p>
            </div>
            <button
              v-if="isInProgress"
              type="button"
              class="inline-flex items-center gap-2 rounded-xl bg-forge-teal px-4 py-3 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
              @click="openFinish(WorkoutSessionStatus.Completed)"
            >
              <CheckCircle2 class="h-4 w-4" />
              Selesai
            </button>
          </div>
        </div>

        <div class="mt-4 grid grid-cols-3 gap-2 text-center">
          <div class="rounded-xl bg-forge-light px-2 py-2.5">
            <p class="font-heading text-lg font-bold text-forge-black">
              {{ draftStats.completedSetCount }}/{{ Math.max(plannedSetCount, draftStats.totalSetCount) }}
            </p>
            <p class="text-[10px] font-semibold uppercase tracking-wide text-forge-slate">Set</p>
          </div>
          <div class="rounded-xl bg-forge-light px-2 py-2.5">
            <p class="font-heading text-lg font-bold text-forge-black">
              {{ formatVolume(draftStats.totalVolume) }}
            </p>
            <p class="text-[10px] font-semibold uppercase tracking-wide text-forge-slate">Volume</p>
          </div>
          <div class="rounded-xl bg-forge-light px-2 py-2.5">
            <p class="font-heading text-lg font-bold text-forge-black">
              {{ session.exercises.length }}
            </p>
            <p class="text-[10px] font-semibold uppercase tracking-wide text-forge-slate">Exercise</p>
          </div>
        </div>

        <div v-if="isInProgress" class="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border border-black/10 px-3 py-2 text-xs font-semibold text-forge-slate hover:bg-black/5"
            @click="openFinish(WorkoutSessionStatus.Abandoned)"
          >
            <X class="h-3.5 w-3.5" />
            Batalkan sesi
          </button>
        </div>
      </header>

      <!-- Session summary -->
      <section
        v-if="!isInProgress"
        class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm sm:p-5"
      >
        <div class="flex items-center gap-2">
          <CheckCircle2 class="h-5 w-5 text-forge-success" />
          <h2 class="font-heading text-lg font-bold text-forge-black">Ringkasan sesi</h2>
        </div>
        <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div class="rounded-xl bg-forge-light p-3">
            <p class="text-xs text-forge-slate">Durasi</p>
            <p class="font-heading text-lg font-bold text-forge-black">
              {{ formatClock(session.durationSeconds) }}
            </p>
          </div>
          <div class="rounded-xl bg-forge-light p-3">
            <p class="text-xs text-forge-slate">Set selesai</p>
            <p class="font-heading text-lg font-bold text-forge-black">
              {{ session.stats.completedSetCount }}/{{ session.stats.setCount }}
            </p>
          </div>
          <div class="rounded-xl bg-forge-light p-3">
            <p class="text-xs text-forge-slate">Total rep</p>
            <p class="font-heading text-lg font-bold text-forge-black">{{ session.stats.totalReps }}</p>
          </div>
          <div class="rounded-xl bg-forge-light p-3">
            <p class="text-xs text-forge-slate">Volume</p>
            <p class="font-heading text-lg font-bold text-forge-black">
              {{ formatVolume(session.stats.totalVolume) }}
            </p>
          </div>
        </div>

        <div v-if="session.stats.muscleGroups.length > 0" class="mt-4">
          <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">Per muscle group</p>
          <div class="mt-2 flex flex-wrap gap-2">
            <span
              v-for="group in session.stats.muscleGroups"
              :key="group.muscleGroup"
              class="rounded-full border border-black/10 px-3 py-1 text-xs text-forge-black"
            >
              {{ group.muscleGroup }} · {{ group.completedSetCount }} set ·
              {{ formatVolume(group.volume) }}
            </span>
          </div>
        </div>

        <div v-if="session.notes" class="mt-4 rounded-xl bg-forge-light px-4 py-3 text-sm text-forge-black">
          {{ session.notes }}
        </div>
      </section>

      <!-- Exercise logs -->
      <section class="space-y-4">
        <article
          v-for="log in session.exercises"
          :id="`exercise-${log.id}`"
          :key="log.id"
          class="scroll-mt-4 rounded-2xl border border-black/5 bg-white p-4 shadow-sm sm:p-5"
        >
          <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div class="min-w-0">
              <p class="text-[11px] font-semibold uppercase tracking-wide text-forge-slate">
                Exercise {{ log.order }}
              </p>
              <h2 class="font-heading text-lg font-bold text-forge-black">
                {{ log.exerciseName }}
              </h2>
              <p class="mt-1 text-xs text-forge-slate">{{ formatTarget(log) }}</p>
              <p v-if="log.substitutedFromName" class="mt-1 text-xs text-amber-700">
                Pengganti dari {{ log.substitutedFromName }}
              </p>
              <p v-if="log.previous" class="mt-1 text-xs text-forge-slate/80">
                Terakhir ({{ formatDate(log.previous.performedAt) }}): {{ formatPrevious(log) }}
              </p>
            </div>
            <button
              v-if="isInProgress"
              type="button"
              class="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-black/10 px-3 py-2 text-xs font-semibold text-forge-slate hover:bg-black/5"
              @click="openSubstitute(log)"
            >
              <Repeat class="h-3.5 w-3.5" />
              Ganti exercise
            </button>
          </div>

          <div class="mt-4 overflow-hidden rounded-xl border border-black/10">
            <div class="grid grid-cols-[2.5rem_1fr_1fr_4.5rem_3.5rem] items-center gap-2 bg-forge-light px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-forge-slate">
              <span>Set</span>
              <span>Kg</span>
              <span>Reps</span>
              <span>RPE</span>
              <span class="text-center">Selesai</span>
            </div>

            <div
              v-for="n in rowCount(log)"
              :key="`${log.id}-${n}`"
              class="grid grid-cols-[2.5rem_1fr_1fr_4.5rem_3.5rem] items-center gap-2 border-t border-black/5 px-3 py-2"
              :class="draftFor(log, n).completed ? 'bg-forge-success/5' : ''"
            >
              <span class="text-sm font-semibold text-forge-slate">{{ n }}</span>
              <input
                :value="draftFor(log, n).weight"
                type="number"
                inputmode="decimal"
                min="0"
                step="0.5"
                :disabled="isReadOnly"
                placeholder="0"
                class="w-full rounded-lg border border-black/10 bg-white px-2 py-2.5 text-center text-base font-semibold text-forge-black outline-none focus:border-forge-teal disabled:bg-black/5"
                @input="onSetInput(log, n, 'weight', $event)"
              />
              <input
                :id="`set-${log.id}-${n}-reps`"
                :value="draftFor(log, n).reps"
                type="number"
                inputmode="numeric"
                min="0"
                step="1"
                :disabled="isReadOnly"
                placeholder="0"
                class="w-full rounded-lg border border-black/10 bg-white px-2 py-2.5 text-center text-base font-semibold text-forge-black outline-none focus:border-forge-teal disabled:bg-black/5"
                @input="onSetInput(log, n, 'reps', $event)"
              />
              <input
                :value="draftFor(log, n).rpe"
                type="number"
                inputmode="decimal"
                min="1"
                max="10"
                step="0.5"
                :disabled="isReadOnly"
                placeholder="—"
                class="w-full rounded-lg border border-black/10 bg-white px-2 py-2.5 text-center text-base font-semibold text-forge-black outline-none focus:border-forge-teal disabled:bg-black/5"
                @input="onSetInput(log, n, 'rpe', $event)"
              />
              <button
                type="button"
                :disabled="isReadOnly"
                class="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border transition disabled:cursor-not-allowed"
                :class="
                  draftFor(log, n).completed
                    ? 'border-forge-success bg-forge-success text-white'
                    : 'border-black/15 bg-white text-forge-slate hover:border-forge-teal'
                "
                :aria-label="draftFor(log, n).completed ? 'Batalkan set selesai' : 'Tandai set selesai'"
                @click="toggleSetComplete(log, n)"
              >
                <Check v-if="draftFor(log, n).completed" class="h-5 w-5" />
                <Circle v-else class="h-5 w-5" />
              </button>
            </div>
          </div>

          <div class="mt-2 flex items-center justify-between">
            <div class="text-[11px] text-forge-slate">
              <span v-if="isSavingLog(log.id)">Menyimpan...</span>
              <span v-else-if="isSavedLog(log.id)">Tersimpan otomatis</span>
            </div>
            <button
              v-if="isInProgress"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-forge-teal hover:bg-forge-teal/10"
              @click="addSet(log)"
            >
              <Plus class="h-3.5 w-3.5" />
              Tambah set
            </button>
          </div>

          <div class="mt-3">
            <label class="mb-1 block text-xs font-medium text-forge-slate" :for="`note-${log.id}`">
              Catatan exercise
            </label>
            <div class="flex items-start gap-2">
              <textarea
                :id="`note-${log.id}`"
                :value="noteFor(log)"
                rows="2"
                :disabled="isReadOnly"
                placeholder="Opsional, misalnya teknik atau rasa nyeri."
                class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm text-forge-black outline-none focus:border-forge-teal disabled:bg-black/5"
                @input="onExerciseNoteInput(log, $event)"
              />
              <button
                v-if="isInProgress"
                type="button"
                class="mt-0.5 inline-flex shrink-0 items-center justify-center rounded-xl border border-black/10 p-2.5 text-forge-slate hover:bg-black/5 disabled:opacity-50"
                :disabled="exerciseNotesSaving[log.id]"
                aria-label="Simpan catatan exercise"
                @click="saveExerciseNotes(log)"
              >
                <Save class="h-4 w-4" />
              </button>
            </div>
          </div>
        </article>
      </section>

      <!-- Session notes -->
      <section class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm sm:p-5">
        <h2 class="font-heading text-lg font-bold text-forge-black">Catatan sesi</h2>
        <template v-if="isInProgress">
          <textarea
            v-model="sessionNotes"
            rows="3"
            placeholder="Bagaimana kondisi latihan hari ini?"
            class="mt-3 w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
          />
          <button
            type="button"
            class="mt-3 inline-flex items-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
            :disabled="sessionNotesSaving"
            @click="saveSessionNotes"
          >
            <Save class="h-4 w-4" />
            {{ sessionNotesSaving ? 'Menyimpan...' : 'Simpan catatan' }}
          </button>
        </template>
        <p v-else class="mt-2 text-sm text-forge-slate">
          {{ session.notes || 'Tidak ada catatan sesi.' }}
        </p>
      </section>

      <!-- Finish confirmation -->
      <div
        v-if="showFinish"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="showFinish = false"
      >
        <div class="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl sm:p-6">
          <div class="flex items-start justify-between">
            <div>
              <h2 class="font-heading text-lg font-bold text-forge-black">
                {{ finishTarget === WorkoutSessionStatus.Completed ? 'Selesaikan sesi?' : 'Batalkan sesi?' }}
              </h2>
              <p class="mt-1 text-sm text-forge-slate">
                {{
                  finishTarget === WorkoutSessionStatus.Completed
                    ? 'Set yang sudah dicatat tetap tersimpan dan sesi masuk ke riwayat.'
                    : 'Sesi akan ditandai dibatalkan, tetapi data set yang sudah dicatat tetap tersimpan.'
                }}
              </p>
            </div>
            <button
              type="button"
              class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
              aria-label="Tutup"
              @click="showFinish = false"
            >
              <X class="h-4 w-4" />
            </button>
          </div>
          <div class="mt-5 flex items-center gap-3">
            <button
              type="button"
              :disabled="finishing"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
              @click="confirmFinish"
            >
              <CheckCircle2 class="h-4 w-4" />
              {{ finishing ? 'Menyimpan...' : 'Ya, lanjutkan' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-forge-slate hover:bg-black/5"
              @click="showFinish = false"
            >
              Batal
            </button>
          </div>
        </div>
      </div>

      <!-- Substitute exercise modal -->
      <div
        v-if="showSubstitute"
        class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
        @click.self="closeSubstitute"
      >
        <div class="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl sm:p-6">
          <div class="flex items-start justify-between">
            <div>
              <h2 class="font-heading text-lg font-bold text-forge-black">Ganti exercise</h2>
              <p class="mt-1 text-sm text-forge-slate">
                {{ substituteTarget?.exerciseName }} akan diganti. Set yang sudah dicatat tetap tersimpan.
              </p>
            </div>
            <button
              type="button"
              class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
              aria-label="Tutup"
              @click="closeSubstitute"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <input
            v-model="exerciseSearch"
            type="search"
            placeholder="Cari exercise pengganti..."
            class="mt-4 w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            @input="onExerciseSearchInput"
          />

          <div class="mt-3 max-h-[50vh] space-y-2 overflow-y-auto pr-1">
            <div v-if="loadingExercises" class="py-8 text-center text-sm text-forge-slate">
              Memuat exercise...
            </div>
            <div v-else-if="exerciseOptions.length === 0" class="py-8 text-center text-sm text-forge-slate">
              Tidak ada exercise yang cocok.
            </div>
            <button
              v-for="exercise in exerciseOptions"
              :key="exercise.id"
              type="button"
              :disabled="substituting"
              class="flex w-full items-center justify-between gap-3 rounded-xl border border-black/10 px-3 py-3 text-left transition hover:border-forge-teal/40 hover:bg-forge-teal/[0.03] disabled:opacity-50"
              @click="submitSubstitute(exercise)"
            >
              <span class="min-w-0">
                <span class="block truncate text-sm font-semibold text-forge-black">
                  {{ exercise.name }}
                </span>
                <span class="block truncate text-xs text-forge-slate">
                  {{ exercise.muscleGroup }} · {{ exercise.equipment }}
                </span>
              </span>
              <Dumbbell class="h-4 w-4 shrink-0 text-forge-slate" />
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- Rest timer -->
    <div
      v-if="rest"
      class="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 px-4 py-3 text-white shadow-2xl transition-colors"
      :class="restFinished ? 'bg-emerald-600' : 'bg-forge-steel'"
    >
      <div class="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-start gap-3 sm:items-center">
          <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CheckCircle2 v-if="restFinished" class="h-6 w-6" />
            <Timer v-else class="h-6 w-6" />
          </div>
          <div class="min-w-0">
            <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">
              {{ restFinished ? 'Istirahat selesai' : 'Rest timer' }}
              <span v-if="restExerciseName"> · {{ restExerciseName }}</span>
            </p>
            <p v-if="restFinished" class="font-heading text-xl font-bold">
              Saatnya lanjut set berikutnya
            </p>
            <p v-else class="font-heading text-2xl font-bold tabular-nums">
              {{ formatClock(restSecondsLeft) }}
            </p>
            <div
              v-if="browserNotificationPermission === 'default' && !restFinished"
              class="mt-1 text-[11px] text-white/60"
            >
              <button
                type="button"
                class="underline underline-offset-2 hover:text-white"
                @click="enableBrowserNotifications"
              >
                Aktifkan notifikasi browser
              </button>
              agar tetap tahu saat membuka tab lain.
            </div>
            <p
              v-else-if="browserNotificationPermission === 'denied' && !restFinished"
              class="mt-1 text-[11px] text-white/60"
            >
              Notifikasi browser diblokir; banner dan suara tetap aktif.
            </p>
            <p
              v-else-if="browserNotificationPermission === 'unsupported' && !restFinished"
              class="mt-1 text-[11px] text-white/60"
            >
              Browser tidak mendukung notifikasi; banner dan suara tetap aktif.
            </p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 px-3 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
            :aria-label="soundEnabled ? 'Matikan suara rest timer' : 'Aktifkan suara rest timer'"
            :title="soundEnabled ? 'Suara aktif' : 'Suara nonaktif'"
            @click="toggleSound"
          >
            <Volume2 v-if="soundEnabled" class="h-4 w-4" />
            <VolumeX v-else class="h-4 w-4" />
            <span class="hidden sm:inline">{{ soundEnabled ? 'Suara' : 'Bisu' }}</span>
          </button>
          <button
            type="button"
            class="inline-flex flex-1 items-center justify-center rounded-xl border border-white/20 px-3 py-2.5 text-sm font-semibold text-white hover:bg-white/10 sm:flex-none"
            @click="adjustRest(15)"
          >
            +15s
          </button>
          <button
            v-if="restFinished"
            type="button"
            class="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-white/90 sm:flex-none"
            @click="continueToNextSet"
          >
            <Check class="h-4 w-4" />
            Lanjut set
          </button>
          <button
            v-else
            type="button"
            class="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white hover:bg-forge-teal/90 sm:flex-none"
            @click="skipRest"
          >
            <SkipForward class="h-4 w-4" />
            Lewati
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
