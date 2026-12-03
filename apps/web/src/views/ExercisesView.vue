<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Copy, Pencil, Plus, Search, X } from 'lucide-vue-next'
import {
  EQUIPMENT_OPTIONS,
  ExerciseDifficulty,
  ExerciseStatus,
  ExerciseType,
  MUSCLE_GROUPS,
  Role,
} from '@forge/shared'
import type {
  ApiResponse,
  ExerciseDifficulty as ExerciseDifficultyType,
  ExerciseStatus as ExerciseStatusType,
  ExerciseSummary,
  ExerciseType as ExerciseTypeType,
  Paginated,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { useAuthStore } from '@/stores/auth'

interface ExerciseForm {
  name: string
  muscleGroup: string
  secondaryMuscleGroup: string
  equipment: string
  exerciseType: ExerciseTypeType | ''
  difficulty: ExerciseDifficultyType | ''
  instructions: string
  imageUrl: string
  videoUrl: string
  status: ExerciseStatusType
  weightIncrement: string
  progressionMinSessions: string
}

const auth = useAuthStore()
const canManage = computed(() => auth.role !== Role.Member)

const exercises = ref<ExerciseSummary[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const search = ref('')
const muscleFilter = ref('')
const equipmentFilter = ref('')
const statusFilter = ref<ExerciseStatusType | ''>('')

const loading = ref(false)
const saving = ref(false)
const error = ref('')
const notice = ref('')

const showForm = ref(false)
const editingId = ref<string | null>(null)
const form = ref<ExerciseForm>(emptyForm())

const statusOptions: Array<{ value: ExerciseStatusType; label: string }> = [
  { value: ExerciseStatus.Active, label: 'Aktif' },
  { value: ExerciseStatus.Inactive, label: 'Nonaktif' },
]

const typeOptions: Array<{ value: ExerciseTypeType; label: string }> = [
  { value: ExerciseType.Compound, label: 'Compound' },
  { value: ExerciseType.Isolation, label: 'Isolation' },
]

const difficultyOptions: Array<{ value: ExerciseDifficultyType; label: string }> = [
  { value: ExerciseDifficulty.Beginner, label: 'Beginner' },
  { value: ExerciseDifficulty.Intermediate, label: 'Intermediate' },
  { value: ExerciseDifficulty.Advanced, label: 'Advanced' },
]

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
const rangeStart = computed(() => (total.value === 0 ? 0 : (page.value - 1) * pageSize.value + 1))
const rangeEnd = computed(() => Math.min(page.value * pageSize.value, total.value))

function emptyForm(): ExerciseForm {
  return {
    name: '',
    muscleGroup: MUSCLE_GROUPS[0],
    secondaryMuscleGroup: '',
    equipment: EQUIPMENT_OPTIONS[0],
    exerciseType: '',
    difficulty: '',
    instructions: '',
    imageUrl: '',
    videoUrl: '',
    status: ExerciseStatus.Active,
    weightIncrement: '2.5',
    progressionMinSessions: '1',
  }
}

async function fetchExercises(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<Paginated<ExerciseSummary>>>('/exercises', {
      params: {
        page: page.value,
        pageSize: pageSize.value,
        search: search.value.trim() || undefined,
        muscleGroup: muscleFilter.value || undefined,
        equipment: equipmentFilter.value || undefined,
        status: statusFilter.value || undefined,
      },
    })
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat exercise.')
    }
    exercises.value = data.data.items
    total.value = data.data.total
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat exercise.')
  } finally {
    loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void fetchExercises()
  }, 350)
})

watch([muscleFilter, equipmentFilter, statusFilter], () => {
  page.value = 1
  void fetchExercises()
})

onMounted(() => {
  void fetchExercises()
})

function goToPage(next: number): void {
  if (next < 1 || next > totalPages.value || next === page.value) return
  page.value = next
  void fetchExercises()
}

function openCreate(): void {
  error.value = ''
  notice.value = ''
  editingId.value = null
  form.value = emptyForm()
  showForm.value = true
}

function openEdit(exercise: ExerciseSummary): void {
  error.value = ''
  notice.value = ''
  editingId.value = exercise.id
  form.value = {
    name: exercise.name,
    muscleGroup: exercise.muscleGroup,
    secondaryMuscleGroup: exercise.secondaryMuscleGroup ?? '',
    equipment: exercise.equipment,
    exerciseType: exercise.exerciseType ?? '',
    difficulty: exercise.difficulty ?? '',
    instructions: exercise.instructions ?? '',
    imageUrl: exercise.imageUrl ?? '',
    videoUrl: exercise.videoUrl ?? '',
    status: exercise.status,
    weightIncrement: exercise.weightIncrement,
    progressionMinSessions: String(exercise.progressionMinSessions),
  }
  showForm.value = true
}

function closeForm(): void {
  showForm.value = false
}

async function submitForm(): Promise<void> {
  if (saving.value) return
  saving.value = true
  error.value = ''
  notice.value = ''

  const payload: Record<string, unknown> = {
    name: form.value.name.trim(),
    muscleGroup: form.value.muscleGroup,
    equipment: form.value.equipment,
    status: form.value.status,
    weightIncrement: Number(form.value.weightIncrement),
    progressionMinSessions: Number(form.value.progressionMinSessions),
  }
  if (form.value.secondaryMuscleGroup.trim()) {
    payload.secondaryMuscleGroup = form.value.secondaryMuscleGroup.trim()
  }
  if (form.value.exerciseType) payload.exerciseType = form.value.exerciseType
  if (form.value.difficulty) payload.difficulty = form.value.difficulty
  if (form.value.instructions.trim()) payload.instructions = form.value.instructions.trim()
  if (form.value.imageUrl.trim()) payload.imageUrl = form.value.imageUrl.trim()
  if (form.value.videoUrl.trim()) payload.videoUrl = form.value.videoUrl.trim()

  try {
    if (editingId.value) {
      const { data } = await api.patch<ApiResponse<ExerciseSummary>>(
        `/exercises/${editingId.value}`,
        payload,
      )
      if (!data.success) throw new Error(data.error ?? 'Gagal memperbarui exercise.')
      notice.value = `Exercise ${data.data?.name ?? form.value.name} berhasil diperbarui.`
    } else {
      const { data } = await api.post<ApiResponse<ExerciseSummary>>('/exercises', payload)
      if (!data.success) throw new Error(data.error ?? 'Gagal membuat exercise.')
      notice.value = `Exercise ${data.data?.name ?? form.value.name} berhasil dibuat.`
    }
    showForm.value = false
    editingId.value = null
    form.value = emptyForm()
    await fetchExercises()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menyimpan exercise.')
  } finally {
    saving.value = false
  }
}

async function toggleStatus(exercise: ExerciseSummary): Promise<void> {
  const next =
    exercise.status === ExerciseStatus.Active ? ExerciseStatus.Inactive : ExerciseStatus.Active
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<ExerciseSummary>>(
      `/exercises/${exercise.id}/status`,
      { status: next },
    )
    if (!data.success) throw new Error(data.error ?? 'Gagal mengubah status exercise.')
    notice.value = `Status ${exercise.name} sekarang ${next === 'active' ? 'aktif' : 'nonaktif'}.`
    await fetchExercises()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengubah status exercise.')
  }
}

async function duplicateExercise(exercise: ExerciseSummary): Promise<void> {
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.post<ApiResponse<ExerciseSummary>>(
      `/exercises/${exercise.id}/duplicate`,
      {},
    )
    if (!data.success) throw new Error(data.error ?? 'Gagal menduplikasi exercise.')
    notice.value = `Exercise ${data.data?.name ?? exercise.name} berhasil diduplikasi.`
    await fetchExercises()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menduplikasi exercise.')
  }
}

function statusClass(status: ExerciseStatusType): string {
  return status === ExerciseStatus.Active
    ? 'bg-forge-success/10 text-forge-success'
    : 'bg-black/5 text-forge-slate'
}
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">
          Training
        </p>
        <h1 class="mt-1 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
          Exercise Library
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          Katalog exercise untuk menyusun program latihan.
        </p>
      </div>
      <button
        v-if="canManage"
        type="button"
        class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
        @click="openCreate"
      >
        <Plus class="h-4 w-4" />
        Tambah exercise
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

    <section class="rounded-2xl border border-black/5 bg-white shadow-sm">
      <div class="grid gap-3 border-b border-black/5 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="relative sm:col-span-2">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forge-slate" />
          <input
            v-model="search"
            type="search"
            placeholder="Cari nama exercise..."
            class="w-full rounded-xl border border-black/10 bg-white py-2.5 pl-9 pr-3.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
          />
        </div>
        <select
          v-model="muscleFilter"
          class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
        >
          <option value="">Semua muscle group</option>
          <option v-for="group in MUSCLE_GROUPS" :key="group" :value="group">{{ group }}</option>
        </select>
        <select
          v-model="equipmentFilter"
          class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
        >
          <option value="">Semua equipment</option>
          <option v-for="item in EQUIPMENT_OPTIONS" :key="item" :value="item">{{ item }}</option>
        </select>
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
        <table class="w-full min-w-[820px] text-left text-sm">
          <thead class="bg-forge-light/60 text-[11px] uppercase tracking-wide text-forge-slate">
            <tr>
              <th class="px-4 py-3 font-semibold">Exercise</th>
              <th class="px-4 py-3 font-semibold">Muscle</th>
              <th class="px-4 py-3 font-semibold">Equipment</th>
              <th class="px-4 py-3 font-semibold">Tipe</th>
              <th class="px-4 py-3 font-semibold">Status</th>
              <th class="px-4 py-3 text-right font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/5">
            <tr v-if="loading">
              <td colspan="6" class="px-4 py-10 text-center text-sm text-forge-slate">
                Memuat exercise...
              </td>
            </tr>
            <tr v-else-if="exercises.length === 0">
              <td colspan="6" class="px-4 py-10 text-center text-sm text-forge-slate">
                Belum ada exercise yang cocok dengan filter.
              </td>
            </tr>
            <template v-else>
              <tr v-for="exercise in exercises" :key="exercise.id" class="align-middle">
                <td class="px-4 py-3">
                  <p class="font-semibold text-forge-black">{{ exercise.name }}</p>
                  <p class="text-xs text-forge-slate">
                    {{ exercise.secondaryMuscleGroup ?? '—' }}
                  </p>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">{{ exercise.muscleGroup }}</td>
                <td class="px-4 py-3 text-xs text-forge-slate">{{ exercise.equipment }}</td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ exercise.exerciseType ?? '—' }}
                  <p v-if="exercise.difficulty" class="text-forge-slate/70">
                    {{ exercise.difficulty }}
                  </p>
                </td>
                <td class="px-4 py-3">
                  <span
                    class="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    :class="statusClass(exercise.status)"
                  >
                    {{ exercise.status === 'active' ? 'Aktif' : 'Nonaktif' }}
                  </span>
                </td>
                <td class="px-4 py-3">
                  <div v-if="canManage" class="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      class="rounded-lg border border-black/10 p-2 text-forge-slate transition hover:bg-black/5"
                      aria-label="Edit exercise"
                      @click="openEdit(exercise)"
                    >
                      <Pencil class="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      class="rounded-lg border border-black/10 p-2 text-forge-slate transition hover:bg-black/5"
                      aria-label="Duplikasi exercise"
                      @click="duplicateExercise(exercise)"
                    >
                      <Copy class="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      class="rounded-lg border border-black/10 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-black/5"
                      :class="exercise.status === 'active' ? 'text-red-600' : 'text-forge-success'"
                      @click="toggleStatus(exercise)"
                    >
                      {{ exercise.status === 'active' ? 'Nonaktifkan' : 'Aktifkan' }}
                    </button>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between">
        <p>Menampilkan {{ rangeStart }}–{{ rangeEnd }} dari {{ total }} exercise</p>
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

    <div
      v-if="showForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="closeForm"
    >
      <div class="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">
              {{ editingId ? 'Edit exercise' : 'Exercise baru' }}
            </h2>
            <p class="mt-1 text-sm text-forge-slate">
              Exercise dapat dipakai ulang di banyak program.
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

        <form class="mt-5 grid gap-4 sm:grid-cols-2" @submit.prevent="submitForm">
          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-name">
              Nama exercise
            </label>
            <input
              id="ex-name"
              v-model="form.name"
              required
              minlength="2"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="Barbell Bench Press"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-muscle">
              Muscle group
            </label>
            <select
              id="ex-muscle"
              v-model="form.muscleGroup"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option v-for="group in MUSCLE_GROUPS" :key="group" :value="group">{{ group }}</option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-secondary">
              Secondary muscle (opsional)
            </label>
            <input
              id="ex-secondary"
              v-model="form.secondaryMuscleGroup"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="Triceps"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-equipment">
              Equipment
            </label>
            <select
              id="ex-equipment"
              v-model="form.equipment"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option v-for="item in EQUIPMENT_OPTIONS" :key="item" :value="item">{{ item }}</option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-type">
              Tipe
            </label>
            <select
              id="ex-type"
              v-model="form.exerciseType"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Tidak diisi</option>
              <option v-for="option in typeOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-difficulty">
              Difficulty
            </label>
            <select
              id="ex-difficulty"
              v-model="form.difficulty"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Tidak diisi</option>
              <option v-for="option in difficultyOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-status">
              Status
            </label>
            <select
              id="ex-status"
              v-model="form.status"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option v-for="option in statusOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-increment">
              Weight increment (kg)
            </label>
            <input
              id="ex-increment"
              v-model="form.weightIncrement"
              type="number"
              min="0.25"
              max="100"
              step="0.25"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
            <p class="mt-1 text-xs text-forge-slate">
              Kenaikan beban yang disarankan saat double progression tercapai.
            </p>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-min-sessions">
              Minimum sesi progresi
            </label>
            <input
              id="ex-min-sessions"
              v-model="form.progressionMinSessions"
              type="number"
              min="1"
              max="10"
              step="1"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
            <p class="mt-1 text-xs text-forge-slate">
              Jumlah sesi berturut-turut yang harus mencapai batas atas rep sebelum disarankan naik.
            </p>
          </div>

          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-instructions">
              Instruksi (opsional)
            </label>
            <textarea
              id="ex-instructions"
              v-model="form.instructions"
              rows="3"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-image">
              Image URL (opsional)
            </label>
            <input
              id="ex-image"
              v-model="form.imageUrl"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="https://..."
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ex-video">
              Video URL (opsional)
            </label>
            <input
              id="ex-video"
              v-model="form.videoUrl"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="https://..."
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
              @click="closeForm"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
