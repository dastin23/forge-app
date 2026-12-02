<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Archive,
  FileText,
  History,
  Pencil,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-vue-next'
import {
  ProgramDifficulty,
  ProgramGoal,
  ProgramStatus,
} from '@forge/shared'
import type {
  ApiResponse,
  ExerciseSummary,
  Paginated,
  ProgramDayDetail,
  ProgramDifficulty as ProgramDifficultyType,
  ProgramExerciseDetail,
  ProgramGoal as ProgramGoalType,
  ProgramSnapshot,
  ProgramStatus as ProgramStatusType,
  ProgramVersionDetail,
  ProgramVersionSummary,
  WorkoutProgramDetail,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatDate } from '@/services/format'

interface MetaForm {
  name: string
  description: string
  goal: ProgramGoalType | ''
  difficulty: ProgramDifficultyType | ''
  durationWeeks: string
}

interface DayForm {
  name: string
  isRestDay: boolean
}

interface ExerciseForm {
  exerciseId: string
  targetSets: string
  targetRepsMin: string
  targetRepsMax: string
  targetWeight: string
  targetRpe: string
  restSeconds: string
  tempo: string
  notes: string
}

const route = useRoute()

const program = ref<WorkoutProgramDetail | null>(null)
const exerciseOptions = ref<ExerciseSummary[]>([])

const loading = ref(true)
const saving = ref(false)
const error = ref('')
const notice = ref('')

const showMetaForm = ref(false)
const metaForm = ref<MetaForm>(emptyMetaForm())

const showDayForm = ref(false)
const editingDay = ref<ProgramDayDetail | null>(null)
const dayForm = ref<DayForm>({ name: '', isRestDay: false })

const showExerciseForm = ref(false)
const targetDay = ref<ProgramDayDetail | null>(null)
const editingExercise = ref<ProgramExerciseDetail | null>(null)
const exerciseForm = ref<ExerciseForm>(emptyExerciseForm())

const showPublishForm = ref(false)
const publishNotes = ref('')
const publishing = ref(false)

const showVersionModal = ref(false)
const versionLoading = ref(false)
const versionDetail = ref<ProgramVersionDetail | null>(null)

const goalOptions: Array<{ value: ProgramGoalType; label: string }> = [
  { value: ProgramGoal.Strength, label: 'Strength' },
  { value: ProgramGoal.Hypertrophy, label: 'Hypertrophy' },
  { value: ProgramGoal.Endurance, label: 'Endurance' },
  { value: ProgramGoal.GeneralFitness, label: 'General fitness' },
]

const difficultyOptions: Array<{ value: ProgramDifficultyType; label: string }> = [
  { value: ProgramDifficulty.Beginner, label: 'Beginner' },
  { value: ProgramDifficulty.Intermediate, label: 'Intermediate' },
  { value: ProgramDifficulty.Advanced, label: 'Advanced' },
]

const programId = computed(() => String(route.params.id))
const isArchived = computed(() => program.value?.status === ProgramStatus.Archived)
const canPublish = computed(
  () => !isArchived.value && (program.value?.exerciseCount ?? 0) > 0,
)

function emptyMetaForm(): MetaForm {
  return { name: '', description: '', goal: '', difficulty: '', durationWeeks: '' }
}

function emptyExerciseForm(): ExerciseForm {
  return {
    exerciseId: '',
    targetSets: '3',
    targetRepsMin: '8',
    targetRepsMax: '12',
    targetWeight: '',
    targetRpe: '',
    restSeconds: '',
    tempo: '',
    notes: '',
  }
}

function goalLabel(value: ProgramGoalType | null): string {
  return goalOptions.find((option) => option.value === value)?.label ?? '—'
}

function difficultyLabel(value: ProgramDifficultyType | null): string {
  return difficultyOptions.find((option) => option.value === value)?.label ?? '—'
}

function statusLabel(value: ProgramStatusType): string {
  if (value === ProgramStatus.Active) return 'Aktif'
  if (value === ProgramStatus.Draft) return 'Draft'
  return 'Arsip'
}

function statusClass(value: ProgramStatusType): string {
  if (value === ProgramStatus.Active) return 'bg-forge-success/10 text-forge-success'
  if (value === ProgramStatus.Draft) return 'bg-amber-100 text-amber-700'
  return 'bg-black/5 text-forge-slate'
}

function formatReps(row: ProgramExerciseDetail): string {
  if (row.targetRepsMin === null && row.targetRepsMax === null) return '—'
  if (row.targetRepsMin !== null && row.targetRepsMax !== null) {
    return `${row.targetRepsMin}–${row.targetRepsMax}`
  }
  return `${row.targetRepsMin ?? row.targetRepsMax}`
}

function formatLoad(row: ProgramExerciseDetail): string {
  return row.targetWeight ? `${row.targetWeight} kg` : '—'
}

function applyProgram(data: WorkoutProgramDetail): void {
  program.value = data
}

async function fetchProgram(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<WorkoutProgramDetail>>(
      `/programs/${programId.value}`,
    )
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat program.')
    }
    applyProgram(data.data)
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat program.')
  } finally {
    loading.value = false
  }
}

async function fetchExerciseOptions(): Promise<void> {
  try {
    const { data } = await api.get<ApiResponse<Paginated<ExerciseSummary>>>('/exercises', {
      params: { page: 1, pageSize: 100, status: 'active' },
    })
    exerciseOptions.value = data.data?.items ?? []
  } catch {
    // Exercise picker will simply be empty; builder still renders.
  }
}

onMounted(() => {
  void fetchProgram()
  void fetchExerciseOptions()
})

function openMetaEdit(): void {
  if (!program.value) return
  error.value = ''
  notice.value = ''
  metaForm.value = {
    name: program.value.name,
    description: program.value.description ?? '',
    goal: program.value.goal ?? '',
    difficulty: program.value.difficulty ?? '',
    durationWeeks: program.value.durationWeeks ? String(program.value.durationWeeks) : '',
  }
  showMetaForm.value = true
}

async function submitMeta(): Promise<void> {
  if (saving.value) return
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const payload: Record<string, unknown> = { name: metaForm.value.name.trim() }
    payload.description = metaForm.value.description.trim()
    if (metaForm.value.goal) payload.goal = metaForm.value.goal
    if (metaForm.value.difficulty) payload.difficulty = metaForm.value.difficulty
    if (metaForm.value.durationWeeks) {
      payload.durationWeeks = Number(metaForm.value.durationWeeks)
    }

    const { data } = await api.patch<ApiResponse<WorkoutProgramDetail>>(
      `/programs/${programId.value}`,
      payload,
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal menyimpan program.')
    applyProgram(data.data)
    notice.value = 'Metadata program berhasil diperbarui.'
    showMetaForm.value = false
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menyimpan program.')
  } finally {
    saving.value = false
  }
}

async function archiveProgram(): Promise<void> {
  if (!program.value) return
  if (!window.confirm(`Arsipkan program "${program.value.name}"? Program arsip tidak dapat diubah.`)) {
    return
  }
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<WorkoutProgramDetail>>(
      `/programs/${programId.value}`,
      { status: ProgramStatus.Archived },
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal mengarsipkan program.')
    applyProgram(data.data)
    notice.value = 'Program berhasil diarsipkan.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengarsipkan program.')
  }
}

function openCreateDay(): void {
  error.value = ''
  notice.value = ''
  editingDay.value = null
  dayForm.value = { name: '', isRestDay: false }
  showDayForm.value = true
}

function openEditDay(day: ProgramDayDetail): void {
  error.value = ''
  notice.value = ''
  editingDay.value = day
  dayForm.value = { name: day.name, isRestDay: day.isRestDay }
  showDayForm.value = true
}

async function submitDay(): Promise<void> {
  if (saving.value) return
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const payload: Record<string, unknown> = {
      name: dayForm.value.name.trim(),
      isRestDay: dayForm.value.isRestDay,
    }
    const request = editingDay.value
      ? api.patch<ApiResponse<WorkoutProgramDetail>>(
          `/programs/${programId.value}/days/${editingDay.value.id}`,
          payload,
        )
      : api.post<ApiResponse<WorkoutProgramDetail>>(
          `/programs/${programId.value}/days`,
          payload,
        )
    const { data } = await request
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal menyimpan hari latihan.')
    applyProgram(data.data)
    notice.value = editingDay.value ? 'Hari latihan diperbarui.' : 'Hari latihan ditambahkan.'
    showDayForm.value = false
    editingDay.value = null
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menyimpan hari latihan.')
  } finally {
    saving.value = false
  }
}

async function deleteDay(day: ProgramDayDetail): Promise<void> {
  if (!window.confirm(`Hapus hari "${day.name}" beserta exercise di dalamnya?`)) return
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.delete<ApiResponse<WorkoutProgramDetail>>(
      `/programs/${programId.value}/days/${day.id}`,
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal menghapus hari latihan.')
    applyProgram(data.data)
    notice.value = 'Hari latihan dihapus.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menghapus hari latihan.')
  }
}

async function reorderDays(ids: string[]): Promise<void> {
  error.value = ''
  try {
    const { data } = await api.post<ApiResponse<WorkoutProgramDetail>>(
      `/programs/${programId.value}/days/reorder`,
      { ids },
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal mengubah urutan hari.')
    applyProgram(data.data)
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengubah urutan hari.')
  }
}

function moveDay(index: number, direction: -1 | 1): void {
  if (!program.value) return
  const next = index + direction
  if (next < 0 || next >= program.value.days.length) return
  const ids = program.value.days.map((day) => day.id)
  const [moved] = ids.splice(index, 1)
  if (!moved) return
  ids.splice(next, 0, moved)
  void reorderDays(ids)
}

function openAddExercise(day: ProgramDayDetail): void {
  error.value = ''
  notice.value = ''
  targetDay.value = day
  editingExercise.value = null
  exerciseForm.value = emptyExerciseForm()
  showExerciseForm.value = true
}

function openEditExercise(day: ProgramDayDetail, row: ProgramExerciseDetail): void {
  error.value = ''
  notice.value = ''
  targetDay.value = day
  editingExercise.value = row
  exerciseForm.value = {
    exerciseId: row.exerciseId,
    targetSets: String(row.targetSets),
    targetRepsMin: row.targetRepsMin !== null ? String(row.targetRepsMin) : '',
    targetRepsMax: row.targetRepsMax !== null ? String(row.targetRepsMax) : '',
    targetWeight: row.targetWeight ?? '',
    targetRpe: row.targetRpe ?? '',
    restSeconds: row.restSeconds !== null ? String(row.restSeconds) : '',
    tempo: row.tempo ?? '',
    notes: row.notes ?? '',
  }
  showExerciseForm.value = true
}

function closeExerciseForm(): void {
  showExerciseForm.value = false
  targetDay.value = null
  editingExercise.value = null
}

async function submitExercise(): Promise<void> {
  if (saving.value || !targetDay.value) return
  if (!exerciseForm.value.exerciseId) {
    error.value = 'Pilih exercise terlebih dahulu.'
    return
  }
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const payload: Record<string, unknown> = {
      exerciseId: exerciseForm.value.exerciseId,
      targetSets: Number(exerciseForm.value.targetSets),
    }
    if (exerciseForm.value.targetRepsMin) {
      payload.targetRepsMin = Number(exerciseForm.value.targetRepsMin)
    }
    if (exerciseForm.value.targetRepsMax) {
      payload.targetRepsMax = Number(exerciseForm.value.targetRepsMax)
    }
    if (exerciseForm.value.targetWeight) {
      payload.targetWeight = Number(exerciseForm.value.targetWeight)
    }
    if (exerciseForm.value.targetRpe) {
      payload.targetRpe = Number(exerciseForm.value.targetRpe)
    }
    if (exerciseForm.value.restSeconds) {
      payload.restSeconds = Number(exerciseForm.value.restSeconds)
    }
    if (exerciseForm.value.tempo.trim()) payload.tempo = exerciseForm.value.tempo.trim()
    if (exerciseForm.value.notes.trim()) payload.notes = exerciseForm.value.notes.trim()

    const dayId = targetDay.value.id
    const request = editingExercise.value
      ? api.patch<ApiResponse<WorkoutProgramDetail>>(
          `/programs/${programId.value}/days/${dayId}/exercises/${editingExercise.value.id}`,
          payload,
        )
      : api.post<ApiResponse<WorkoutProgramDetail>>(
          `/programs/${programId.value}/days/${dayId}/exercises`,
          payload,
        )
    const { data } = await request
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal menyimpan exercise.')
    applyProgram(data.data)
    notice.value = editingExercise.value ? 'Exercise program diperbarui.' : 'Exercise ditambahkan.'
    closeExerciseForm()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menyimpan exercise.')
  } finally {
    saving.value = false
  }
}

async function deleteExercise(day: ProgramDayDetail, row: ProgramExerciseDetail): Promise<void> {
  if (!window.confirm(`Hapus "${row.exerciseName}" dari ${day.name}?`)) return
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.delete<ApiResponse<WorkoutProgramDetail>>(
      `/programs/${programId.value}/days/${day.id}/exercises/${row.id}`,
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal menghapus exercise.')
    applyProgram(data.data)
    notice.value = 'Exercise dihapus dari program.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menghapus exercise.')
  }
}

async function reorderExercises(dayId: string, ids: string[]): Promise<void> {
  error.value = ''
  try {
    const { data } = await api.post<ApiResponse<WorkoutProgramDetail>>(
      `/programs/${programId.value}/days/${dayId}/exercises/reorder`,
      { ids },
    )
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal mengubah urutan exercise.')
    }
    applyProgram(data.data)
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengubah urutan exercise.')
  }
}

function moveExercise(day: ProgramDayDetail, index: number, direction: -1 | 1): void {
  const next = index + direction
  if (next < 0 || next >= day.exercises.length) return
  const ids = day.exercises.map((row) => row.id)
  const [moved] = ids.splice(index, 1)
  if (!moved) return
  ids.splice(next, 0, moved)
  void reorderExercises(day.id, ids)
}

function openPublish(): void {
  error.value = ''
  notice.value = ''
  publishNotes.value = ''
  showPublishForm.value = true
}

async function publishVersion(): Promise<void> {
  if (publishing.value) return
  publishing.value = true
  error.value = ''
  notice.value = ''
  try {
    const payload: Record<string, unknown> = {}
    if (publishNotes.value.trim()) payload.notes = publishNotes.value.trim()
    const { data } = await api.post<ApiResponse<ProgramVersionDetail>>(
      `/programs/${programId.value}/versions`,
      payload,
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal mempublikasikan versi.')
    notice.value = `Versi v${data.data.versionNumber} berhasil dipublikasikan.`
    showPublishForm.value = false
    publishNotes.value = ''
    await fetchProgram()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mempublikasikan versi.')
  } finally {
    publishing.value = false
  }
}

async function openVersion(version: ProgramVersionSummary): Promise<void> {
  showVersionModal.value = true
  versionLoading.value = true
  versionDetail.value = null
  try {
    const { data } = await api.get<ApiResponse<ProgramVersionDetail>>(
      `/programs/${programId.value}/versions/${version.id}`,
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal memuat versi.')
    versionDetail.value = data.data
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat versi.')
    showVersionModal.value = false
  } finally {
    versionLoading.value = false
  }
}

function snapshotOf(version: ProgramVersionDetail | null): ProgramSnapshot | null {
  return version?.snapshot ?? null
}
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <div class="flex items-center gap-2 text-sm">
      <RouterLink
        :to="{ name: 'programs' }"
        class="inline-flex items-center gap-1.5 font-semibold text-forge-slate hover:text-forge-teal"
      >
        <ArrowLeft class="h-4 w-4" />
        Kembali ke daftar program
      </RouterLink>
    </div>

    <p v-if="error" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {{ error }}
    </p>
    <p
      v-if="notice"
      class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
    >
      {{ notice }}
    </p>

    <div v-if="loading" class="rounded-2xl border border-black/5 bg-white px-4 py-16 text-center text-sm text-forge-slate">
      Memuat program...
    </div>

    <template v-else-if="program">
      <header class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">
            Program Builder
          </p>
          <div class="mt-1 flex flex-wrap items-center gap-2">
            <h1 class="font-heading text-2xl font-bold text-forge-black sm:text-3xl">
              {{ program.name }}
            </h1>
            <span
              class="rounded-full px-2.5 py-1 text-[11px] font-semibold"
              :class="statusClass(program.status)"
            >
              {{ statusLabel(program.status) }}
            </span>
          </div>
          <p class="mt-1 max-w-2xl text-sm text-forge-slate">
            {{ program.description ?? 'Belum ada deskripsi program.' }}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-if="!isArchived"
            type="button"
            class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="!canPublish"
            :title="canPublish ? undefined : 'Tambahkan minimal satu exercise sebelum publikasi.'"
            @click="openPublish"
          >
            <Send class="h-4 w-4" />
            Publikasi versi
          </button>
          <button
            v-if="!isArchived"
            type="button"
            class="inline-flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50"
            @click="archiveProgram"
          >
            <Archive class="h-4 w-4" />
            Arsipkan
          </button>
        </div>
      </header>

      <p
        v-if="isArchived"
        class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
      >
        Program ini diarsipkan. Builder dalam mode baca-saja; versi lama tetap dapat dilihat.
      </p>

      <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-forge-slate">Tujuan</p>
          <p class="mt-1 font-heading text-lg font-bold text-forge-black">
            {{ goalLabel(program.goal) }}
          </p>
        </div>
        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-forge-slate">Level</p>
          <p class="mt-1 font-heading text-lg font-bold text-forge-black">
            {{ difficultyLabel(program.difficulty) }}
          </p>
          <p class="text-xs text-forge-slate">
            {{ program.durationWeeks ? `${program.durationWeeks} minggu` : 'Durasi belum diisi' }}
          </p>
        </div>
        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-forge-slate">Struktur</p>
          <p class="mt-1 font-heading text-lg font-bold text-forge-black">
            {{ program.dayCount }} hari
          </p>
          <p class="text-xs text-forge-slate">{{ program.exerciseCount }} exercise</p>
        </div>
        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-forge-slate">Versi</p>
          <p class="mt-1 font-heading text-lg font-bold text-forge-black">
            {{ program.latestVersionNumber !== null ? `v${program.latestVersionNumber}` : '—' }}
          </p>
          <p class="text-xs text-forge-slate">{{ program.versionCount }} versi tersimpan</p>
        </div>
      </section>

      <section class="rounded-2xl border border-black/5 bg-white shadow-sm">
        <div class="flex items-center justify-between border-b border-black/5 px-4 py-3">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Metadata</h2>
            <p class="text-xs text-forge-slate">
              Perubahan metadata tidak mengubah snapshot versi yang sudah dipublikasikan.
            </p>
          </div>
          <button
            v-if="!isArchived"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-3 py-1.5 text-xs font-semibold text-forge-slate hover:bg-black/5"
            @click="openMetaEdit"
          >
            <Pencil class="h-3.5 w-3.5" />
            Edit
          </button>
        </div>
        <dl class="grid gap-4 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt class="text-xs text-forge-slate">Dibuat oleh</dt>
            <dd class="font-medium text-forge-black">{{ program.creator?.name ?? '—' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-forge-slate">Dibuat</dt>
            <dd class="font-medium text-forge-black">{{ formatDate(program.createdAt, true) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-forge-slate">Terakhir diubah</dt>
            <dd class="font-medium text-forge-black">{{ formatDate(program.updatedAt, true) }}</dd>
          </div>
        </dl>
      </section>

      <section class="space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Hari latihan</h2>
            <p class="text-xs text-forge-slate">
              Susunan hari dan exercise yang akan dibekukan saat publikasi.
            </p>
          </div>
          <button
            v-if="!isArchived"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-white px-3 py-2 text-sm font-semibold text-forge-slate transition hover:bg-black/5"
            @click="openCreateDay"
          >
            <Plus class="h-4 w-4" />
            Tambah hari
          </button>
        </div>

        <div
          v-if="program.days.length === 0"
          class="rounded-2xl border border-dashed border-black/15 bg-white px-4 py-12 text-center text-sm text-forge-slate"
        >
          Belum ada hari latihan. Tambahkan hari untuk mulai menyusun program.
        </div>

        <article
          v-for="(day, dayIndex) in program.days"
          :key="day.id"
          class="rounded-2xl border border-black/5 bg-white shadow-sm"
        >
          <div class="flex flex-col gap-3 border-b border-black/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-start gap-3">
              <span
                class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forge-steel text-xs font-bold text-white"
              >
                {{ day.order }}
              </span>
              <div>
                <p class="font-semibold text-forge-black">
                  {{ day.name }}
                  <span
                    v-if="day.isRestDay"
                    class="ml-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-700"
                  >
                    Rest day
                  </span>
                </p>
                <p class="text-xs text-forge-slate">{{ day.exercises.length }} exercise</p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <template v-if="!isArchived">
                <button
                  type="button"
                  class="rounded-lg border border-black/10 p-2 text-forge-slate hover:bg-black/5 disabled:opacity-30"
                  :disabled="dayIndex === 0"
                  aria-label="Naikkan hari"
                  @click="moveDay(dayIndex, -1)"
                >
                  <ArrowUp class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-black/10 p-2 text-forge-slate hover:bg-black/5 disabled:opacity-30"
                  :disabled="dayIndex === program.days.length - 1"
                  aria-label="Turunkan hari"
                  @click="moveDay(dayIndex, 1)"
                >
                  <ArrowDown class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-black/10 p-2 text-forge-slate hover:bg-black/5"
                  aria-label="Edit hari"
                  @click="openEditDay(day)"
                >
                  <Pencil class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-black/10 p-2 text-red-600 hover:bg-red-50"
                  aria-label="Hapus hari"
                  @click="deleteDay(day)"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-2.5 py-1.5 text-xs font-semibold text-forge-slate hover:bg-black/5"
                  @click="openAddExercise(day)"
                >
                  <Plus class="h-3.5 w-3.5" />
                  Exercise
                </button>
              </template>
            </div>
          </div>

          <div v-if="day.exercises.length === 0" class="px-4 py-6 text-center text-xs text-forge-slate">
            Belum ada exercise di hari ini.
          </div>

          <div v-else class="overflow-x-auto">
            <table class="w-full min-w-[760px] text-left text-sm">
              <thead class="text-[11px] uppercase tracking-wide text-forge-slate">
                <tr>
                  <th class="px-4 py-2 font-semibold">#</th>
                  <th class="px-4 py-2 font-semibold">Exercise</th>
                  <th class="px-4 py-2 font-semibold">Set x Reps</th>
                  <th class="px-4 py-2 font-semibold">Beban</th>
                  <th class="px-4 py-2 font-semibold">RPE</th>
                  <th class="px-4 py-2 font-semibold">Rest</th>
                  <th class="px-4 py-2 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-black/5">
                <tr
                  v-for="(row, rowIndex) in day.exercises"
                  :key="row.id"
                  class="align-middle"
                >
                  <td class="px-4 py-3 text-xs font-semibold text-forge-slate">{{ row.order }}</td>
                  <td class="px-4 py-3">
                    <p class="font-semibold text-forge-black">{{ row.exerciseName }}</p>
                    <p class="text-xs text-forge-slate">{{ row.muscleGroup }} · {{ row.equipment }}</p>
                    <p v-if="row.notes" class="text-xs text-forge-slate/80">{{ row.notes }}</p>
                  </td>
                  <td class="px-4 py-3 text-xs text-forge-slate">
                    {{ row.targetSets }} x {{ formatReps(row) }}
                  </td>
                  <td class="px-4 py-3 text-xs text-forge-slate">{{ formatLoad(row) }}</td>
                  <td class="px-4 py-3 text-xs text-forge-slate">{{ row.targetRpe ?? '—' }}</td>
                  <td class="px-4 py-3 text-xs text-forge-slate">
                    {{ row.restSeconds !== null ? `${row.restSeconds}s` : '—' }}
                  </td>
                  <td class="px-4 py-3">
                    <div v-if="!isArchived" class="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        class="rounded-lg border border-black/10 p-2 text-forge-slate hover:bg-black/5 disabled:opacity-30"
                        :disabled="rowIndex === 0"
                        aria-label="Naikkan exercise"
                        @click="moveExercise(day, rowIndex, -1)"
                      >
                        <ArrowUp class="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        class="rounded-lg border border-black/10 p-2 text-forge-slate hover:bg-black/5 disabled:opacity-30"
                        :disabled="rowIndex === day.exercises.length - 1"
                        aria-label="Turunkan exercise"
                        @click="moveExercise(day, rowIndex, 1)"
                      >
                        <ArrowDown class="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        class="rounded-lg border border-black/10 p-2 text-forge-slate hover:bg-black/5"
                        aria-label="Edit exercise"
                        @click="openEditExercise(day, row)"
                      >
                        <Pencil class="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        class="rounded-lg border border-black/10 p-2 text-red-600 hover:bg-red-50"
                        aria-label="Hapus exercise"
                        @click="deleteExercise(day, row)"
                      >
                        <Trash2 class="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section class="rounded-2xl border border-black/5 bg-white shadow-sm">
        <div class="flex items-center gap-2 border-b border-black/5 px-4 py-3">
          <History class="h-4 w-4 text-forge-slate" />
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Riwayat versi</h2>
            <p class="text-xs text-forge-slate">
              Assignment selalu mengacu pada snapshot versi, bukan template terbaru.
            </p>
          </div>
        </div>
        <div v-if="program.versions.length === 0" class="px-4 py-8 text-center text-sm text-forge-slate">
          Belum ada versi. Publikasikan program untuk membuat snapshot pertama.
        </div>
        <ul v-else class="divide-y divide-black/5">
          <li
            v-for="version in program.versions"
            :key="version.id"
            class="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div class="flex items-start gap-3">
              <span class="flex h-8 w-8 items-center justify-center rounded-full bg-forge-teal/10 text-xs font-bold text-forge-teal">
                v{{ version.versionNumber }}
              </span>
              <div>
                <p class="text-sm font-semibold text-forge-black">
                  Versi {{ version.versionNumber }}
                  <span class="font-normal text-forge-slate">
                    · {{ version.dayCount }} hari · {{ version.exerciseCount }} exercise
                  </span>
                </p>
                <p class="text-xs text-forge-slate">
                  {{ formatDate(version.createdAt, true) }} · {{ version.createdBy?.name ?? '—' }}
                </p>
                <p v-if="version.notes" class="text-xs text-forge-slate/80">{{ version.notes }}</p>
              </div>
            </div>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 self-start rounded-lg border border-black/10 px-3 py-1.5 text-xs font-semibold text-forge-slate hover:bg-black/5 sm:self-auto"
              @click="openVersion(version)"
            >
              <FileText class="h-3.5 w-3.5" />
              Lihat snapshot
            </button>
          </li>
        </ul>
      </section>
    </template>

    <!-- Metadata modal -->
    <div
      v-if="showMetaForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="showMetaForm = false"
    >
      <div class="w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Edit metadata</h2>
            <p class="mt-1 text-sm text-forge-slate">
              Data ini hanya memengaruhi versi yang dipublikasikan berikutnya.
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup form"
            @click="showMetaForm = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <form class="mt-5 grid gap-4 sm:grid-cols-2" @submit.prevent="submitMeta">
          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="meta-name">
              Nama program
            </label>
            <input
              id="meta-name"
              v-model="metaForm.name"
              required
              minlength="2"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="meta-goal">
              Tujuan
            </label>
            <select
              id="meta-goal"
              v-model="metaForm.goal"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Tidak diisi</option>
              <option v-for="option in goalOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="meta-difficulty">
              Level
            </label>
            <select
              id="meta-difficulty"
              v-model="metaForm.difficulty"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Tidak diisi</option>
              <option v-for="option in difficultyOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="meta-weeks">
              Durasi (minggu)
            </label>
            <input
              id="meta-weeks"
              v-model="metaForm.durationWeeks"
              type="number"
              min="1"
              max="104"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>
          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="meta-desc">
              Deskripsi
            </label>
            <textarea
              id="meta-desc"
              v-model="metaForm.description"
              rows="3"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>
          <div class="flex items-center gap-3 sm:col-span-2">
            <button
              type="submit"
              :disabled="saving"
              class="inline-flex items-center justify-center rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ saving ? 'Menyimpan...' : 'Simpan' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-forge-slate hover:bg-black/5"
              @click="showMetaForm = false"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Day modal -->
    <div
      v-if="showDayForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="showDayForm = false"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <h2 class="font-heading text-lg font-bold text-forge-black">
            {{ editingDay ? 'Edit hari latihan' : 'Hari latihan baru' }}
          </h2>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup form"
            @click="showDayForm = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <form class="mt-5 space-y-4" @submit.prevent="submitDay">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="day-name">
              Nama hari
            </label>
            <input
              id="day-name"
              v-model="dayForm.name"
              required
              minlength="2"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="Day 1 - Push"
            />
          </div>
          <label class="flex items-center gap-2 text-sm text-forge-black">
            <input
              v-model="dayForm.isRestDay"
              type="checkbox"
              class="h-4 w-4 rounded border-black/20 text-forge-teal focus:ring-forge-teal"
            />
            Tandai sebagai rest day
          </label>
          <div class="flex items-center gap-3">
            <button
              type="submit"
              :disabled="saving"
              class="inline-flex items-center justify-center rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ saving ? 'Menyimpan...' : 'Simpan' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-forge-slate hover:bg-black/5"
              @click="showDayForm = false"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Exercise modal -->
    <div
      v-if="showExerciseForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="closeExerciseForm"
    >
      <div class="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">
              {{ editingExercise ? 'Edit exercise program' : 'Tambah exercise' }}
            </h2>
            <p class="mt-1 text-sm text-forge-slate">
              Hari: <span class="font-semibold text-forge-black">{{ targetDay?.name }}</span>
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup form"
            @click="closeExerciseForm"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="mt-5 grid gap-4 sm:grid-cols-2" @submit.prevent="submitExercise">
          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-select">
              Exercise
            </label>
            <select
              id="ex-select"
              v-model="exerciseForm.exerciseId"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Pilih exercise</option>
              <option v-for="option in exerciseOptions" :key="option.id" :value="option.id">
                {{ option.name }} — {{ option.muscleGroup }} / {{ option.equipment }}
              </option>
            </select>
            <p v-if="exerciseOptions.length === 0" class="mt-1.5 text-xs text-amber-600">
              Belum ada exercise aktif. Tambahkan dari Exercise Library terlebih dahulu.
            </p>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-sets">
              Target set
            </label>
            <input
              id="ex-sets"
              v-model="exerciseForm.targetSets"
              type="number"
              min="1"
              max="20"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-reps-min">
                Rep min
              </label>
              <input
                id="ex-reps-min"
                v-model="exerciseForm.targetRepsMin"
                type="number"
                min="1"
                max="100"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-reps-max">
                Rep max
              </label>
              <input
                id="ex-reps-max"
                v-model="exerciseForm.targetRepsMax"
                type="number"
                min="1"
                max="100"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-weight">
              Beban (kg, opsional)
            </label>
            <input
              id="ex-weight"
              v-model="exerciseForm.targetWeight"
              type="number"
              min="0"
              step="0.5"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-rpe">
              Target RPE (opsional)
            </label>
            <input
              id="ex-rpe"
              v-model="exerciseForm.targetRpe"
              type="number"
              min="1"
              max="10"
              step="0.5"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-rest">
              Rest (detik, opsional)
            </label>
            <input
              id="ex-rest"
              v-model="exerciseForm.restSeconds"
              type="number"
              min="0"
              max="3600"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-tempo">
              Tempo (opsional)
            </label>
            <input
              id="ex-tempo"
              v-model="exerciseForm.tempo"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="3-0-1"
            />
          </div>

          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-notes">
              Catatan (opsional)
            </label>
            <textarea
              id="ex-notes"
              v-model="exerciseForm.notes"
              rows="2"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div class="flex items-center gap-3 sm:col-span-2">
            <button
              type="submit"
              :disabled="saving"
              class="inline-flex items-center justify-center rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ saving ? 'Menyimpan...' : 'Simpan exercise' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-forge-slate hover:bg-black/5"
              @click="closeExerciseForm"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Publish modal -->
    <div
      v-if="showPublishForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="showPublishForm = false"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Publikasi versi</h2>
            <p class="mt-1 text-sm text-forge-slate">
              Snapshot hari dan exercise akan dibekukan. Assignment baru memakai versi ini.
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup form"
            @click="showPublishForm = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <form class="mt-5 space-y-4" @submit.prevent="publishVersion">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="publish-notes">
              Catatan versi (opsional)
            </label>
            <textarea
              id="publish-notes"
              v-model="publishNotes"
              rows="3"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="Perubahan utama pada versi ini..."
            />
          </div>
          <div class="flex items-center gap-3">
            <button
              type="submit"
              :disabled="publishing"
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send class="h-4 w-4" />
              {{ publishing ? 'Mempublikasikan...' : 'Publikasikan' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-forge-slate hover:bg-black/5"
              @click="showPublishForm = false"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Version snapshot modal -->
    <div
      v-if="showVersionModal"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="showVersionModal = false"
    >
      <div class="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">
              Snapshot versi {{ versionDetail ? `v${versionDetail.versionNumber}` : '' }}
            </h2>
            <p class="mt-1 text-sm text-forge-slate">
              Data ini adalah salinan beku yang dipakai assignment.
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup snapshot"
            @click="showVersionModal = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div v-if="versionLoading" class="py-10 text-center text-sm text-forge-slate">
          Memuat snapshot...
        </div>

        <div
          v-else-if="snapshotOf(versionDetail)"
          class="mt-5 max-h-[60vh] space-y-4 overflow-y-auto pr-1"
        >
          <div class="rounded-xl bg-forge-light px-4 py-3 text-sm">
            <p class="font-semibold text-forge-black">
              {{ snapshotOf(versionDetail)?.program.name }}
            </p>
            <p class="text-xs text-forge-slate">
              {{ snapshotOf(versionDetail)?.program.description ?? 'Tanpa deskripsi' }}
            </p>
            <p v-if="versionDetail?.notes" class="mt-1 text-xs text-forge-slate">
              Catatan: {{ versionDetail.notes }}
            </p>
          </div>

          <div
            v-for="day in snapshotOf(versionDetail)?.days ?? []"
            :key="`${day.order}-${day.name}`"
            class="rounded-xl border border-black/10"
          >
            <div class="flex items-center justify-between border-b border-black/5 px-3 py-2">
              <p class="text-sm font-semibold text-forge-black">{{ day.order }}. {{ day.name }}</p>
              <span
                v-if="day.isRestDay"
                class="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-700"
              >
                Rest day
              </span>
            </div>
            <ul class="divide-y divide-black/5">
              <li
                v-for="row in day.exercises"
                :key="`${day.order}-${row.order}-${row.exerciseId}`"
                class="flex flex-col gap-1 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p class="font-medium text-forge-black">
                    {{ row.order }}. {{ row.exerciseName }}
                  </p>
                  <p class="text-xs text-forge-slate">{{ row.muscleGroup }} · {{ row.equipment }}</p>
                </div>
                <p class="text-xs text-forge-slate">
                  {{ row.targetSets }} x {{ row.targetRepsMin ?? '—' }}{{ row.targetRepsMax ? `–${row.targetRepsMax}` : '' }}
                  <span v-if="row.targetWeight"> · {{ row.targetWeight }} kg</span>
                  <span v-if="row.targetRpe"> · RPE {{ row.targetRpe }}</span>
                  <span v-if="row.restSeconds !== null"> · {{ row.restSeconds }}s</span>
                </p>
              </li>
              <li
                v-if="day.exercises.length === 0"
                class="px-3 py-3 text-xs text-forge-slate"
              >
                Tidak ada exercise.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
