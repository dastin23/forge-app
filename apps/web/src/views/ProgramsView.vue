<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Archive, Copy, Plus, Search, X } from 'lucide-vue-next'
import {
  ProgramDifficulty,
  ProgramGoal,
  ProgramStatus,
} from '@forge/shared'
import type {
  ApiResponse,
  Paginated,
  ProgramDifficulty as ProgramDifficultyType,
  ProgramGoal as ProgramGoalType,
  ProgramStatus as ProgramStatusType,
  WorkoutProgramSummary,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'

interface ProgramForm {
  name: string
  description: string
  goal: ProgramGoalType | ''
  difficulty: ProgramDifficultyType | ''
  durationWeeks: string
}

const programs = ref<WorkoutProgramSummary[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const search = ref('')
const statusFilter = ref<ProgramStatusType | ''>('')

const loading = ref(false)
const saving = ref(false)
const error = ref('')
const notice = ref('')

const showForm = ref(false)
const form = ref<ProgramForm>(emptyForm())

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

const statusOptions: Array<{ value: ProgramStatusType; label: string }> = [
  { value: ProgramStatus.Draft, label: 'Draft' },
  { value: ProgramStatus.Active, label: 'Aktif' },
  { value: ProgramStatus.Archived, label: 'Arsip' },
]

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
const rangeStart = computed(() => (total.value === 0 ? 0 : (page.value - 1) * pageSize.value + 1))
const rangeEnd = computed(() => Math.min(page.value * pageSize.value, total.value))

function emptyForm(): ProgramForm {
  return { name: '', description: '', goal: '', difficulty: '', durationWeeks: '' }
}

function goalLabel(value: ProgramGoalType | null): string {
  return goalOptions.find((option) => option.value === value)?.label ?? '—'
}

function difficultyLabel(value: ProgramDifficultyType | null): string {
  return difficultyOptions.find((option) => option.value === value)?.label ?? '—'
}

function statusLabel(value: ProgramStatusType): string {
  return statusOptions.find((option) => option.value === value)?.label ?? value
}

function statusClass(status: ProgramStatusType): string {
  if (status === ProgramStatus.Active) return 'bg-forge-success/10 text-forge-success'
  if (status === ProgramStatus.Draft) return 'bg-amber-100 text-amber-700'
  return 'bg-black/5 text-forge-slate'
}

async function fetchPrograms(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<Paginated<WorkoutProgramSummary>>>('/programs', {
      params: {
        page: page.value,
        pageSize: pageSize.value,
        search: search.value.trim() || undefined,
        status: statusFilter.value || undefined,
      },
    })
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat program.')
    }
    programs.value = data.data.items
    total.value = data.data.total
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat program.')
  } finally {
    loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void fetchPrograms()
  }, 350)
})

watch(statusFilter, () => {
  page.value = 1
  void fetchPrograms()
})

onMounted(() => {
  void fetchPrograms()
})

function goToPage(next: number): void {
  if (next < 1 || next > totalPages.value || next === page.value) return
  page.value = next
  void fetchPrograms()
}

function openCreate(): void {
  error.value = ''
  notice.value = ''
  form.value = emptyForm()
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
  try {
    const payload: Record<string, unknown> = { name: form.value.name.trim() }
    if (form.value.description.trim()) payload.description = form.value.description.trim()
    if (form.value.goal) payload.goal = form.value.goal
    if (form.value.difficulty) payload.difficulty = form.value.difficulty
    if (form.value.durationWeeks) {
      payload.durationWeeks = Number(form.value.durationWeeks)
    }

    const { data } = await api.post<ApiResponse<WorkoutProgramSummary>>('/programs', payload)
    if (!data.success) throw new Error(data.error ?? 'Gagal membuat program.')
    notice.value = `Program ${data.data?.name ?? form.value.name} berhasil dibuat sebagai draft.`
    showForm.value = false
    form.value = emptyForm()
    await fetchPrograms()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal membuat program.')
  } finally {
    saving.value = false
  }
}

async function duplicateProgram(program: WorkoutProgramSummary): Promise<void> {
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.post<ApiResponse<WorkoutProgramSummary>>(
      `/programs/${program.id}/duplicate`,
    )
    if (!data.success) throw new Error(data.error ?? 'Gagal menduplikasi program.')
    notice.value = `Program ${data.data?.name ?? program.name} berhasil diduplikasi sebagai draft.`
    await fetchPrograms()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menduplikasi program.')
  }
}

async function archiveProgram(program: WorkoutProgramSummary): Promise<void> {
  if (!window.confirm(`Arsipkan program "${program.name}"? Program arsip tidak dapat diubah.`)) {
    return
  }
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<WorkoutProgramSummary>>(`/programs/${program.id}`, {
      status: ProgramStatus.Archived,
    })
    if (!data.success) throw new Error(data.error ?? 'Gagal mengarsipkan program.')
    notice.value = `Program ${program.name} berhasil diarsipkan.`
    await fetchPrograms()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengarsipkan program.')
  }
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
          Workout Programs
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          Susun template program, publikasikan versi, lalu tugaskan ke member.
        </p>
      </div>
      <button
        type="button"
        class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
        @click="openCreate"
      >
        <Plus class="h-4 w-4" />
        Program baru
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

    <section class="rounded-2xl border border-black/5 bg-white shadow-sm">
      <div class="flex flex-col gap-3 border-b border-black/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative w-full sm:max-w-xs">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forge-slate" />
          <input
            v-model="search"
            type="search"
            placeholder="Cari program..."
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

      <div class="overflow-x-auto">
        <table class="w-full min-w-[920px] text-left text-sm">
          <thead class="bg-forge-light/60 text-[11px] uppercase tracking-wide text-forge-slate">
            <tr>
              <th class="px-4 py-3 font-semibold">Program</th>
              <th class="px-4 py-3 font-semibold">Tujuan</th>
              <th class="px-4 py-3 font-semibold">Level</th>
              <th class="px-4 py-3 font-semibold">Isi</th>
              <th class="px-4 py-3 font-semibold">Versi</th>
              <th class="px-4 py-3 font-semibold">Status</th>
              <th class="px-4 py-3 text-right font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/5">
            <tr v-if="loading">
              <td colspan="7" class="px-4 py-10 text-center text-sm text-forge-slate">
                Memuat program...
              </td>
            </tr>
            <tr v-else-if="programs.length === 0">
              <td colspan="7" class="px-4 py-10 text-center text-sm text-forge-slate">
                Belum ada program yang cocok dengan filter.
              </td>
            </tr>
            <template v-else>
              <tr v-for="program in programs" :key="program.id" class="align-middle">
                <td class="px-4 py-3">
                  <RouterLink
                    :to="{ name: 'program-detail', params: { id: program.id } }"
                    class="font-semibold text-forge-black hover:text-forge-teal"
                  >
                    {{ program.name }}
                  </RouterLink>
                  <p class="max-w-[280px] truncate text-xs text-forge-slate">
                    {{ program.description ?? 'Tanpa deskripsi' }}
                  </p>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">{{ goalLabel(program.goal) }}</td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ difficultyLabel(program.difficulty) }}
                  <p v-if="program.durationWeeks" class="text-forge-slate/70">
                    {{ program.durationWeeks }} minggu
                  </p>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  <p>{{ program.dayCount }} hari</p>
                  <p>{{ program.exerciseCount }} exercise</p>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  <p v-if="program.latestVersionNumber !== null" class="font-semibold text-forge-black">
                    v{{ program.latestVersionNumber }}
                  </p>
                  <p v-else class="text-amber-600">Belum dipublikasi</p>
                  <p>{{ program.versionCount }} versi</p>
                </td>
                <td class="px-4 py-3">
                  <span
                    class="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    :class="statusClass(program.status)"
                  >
                    {{ statusLabel(program.status) }}
                  </span>
                </td>
                <td class="px-4 py-3">
                  <div class="flex items-center justify-end gap-1.5">
                    <RouterLink
                      :to="{ name: 'program-detail', params: { id: program.id } }"
                      class="rounded-lg border border-black/10 px-2.5 py-1.5 text-xs font-semibold text-forge-slate transition hover:bg-black/5"
                    >
                      Buka
                    </RouterLink>
                    <button
                      type="button"
                      class="rounded-lg border border-black/10 p-2 text-forge-slate transition hover:bg-black/5"
                      aria-label="Duplikasi program"
                      @click="duplicateProgram(program)"
                    >
                      <Copy class="h-3.5 w-3.5" />
                    </button>
                    <button
                      v-if="program.status !== 'archived'"
                      type="button"
                      class="rounded-lg border border-black/10 p-2 text-red-600 transition hover:bg-red-50"
                      aria-label="Arsipkan program"
                      @click="archiveProgram(program)"
                    >
                      <Archive class="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between">
        <p>Menampilkan {{ rangeStart }}–{{ rangeEnd }} dari {{ total }} program</p>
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
      <div class="w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Program baru</h2>
            <p class="mt-1 text-sm text-forge-slate">
              Program dibuat sebagai draft. Tambahkan hari dan exercise sebelum publikasi.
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
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pr-name">
              Nama program
            </label>
            <input
              id="pr-name"
              v-model="form.name"
              required
              minlength="2"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="Upper Lower 4x"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pr-goal">
              Tujuan
            </label>
            <select
              id="pr-goal"
              v-model="form.goal"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Tidak diisi</option>
              <option v-for="option in goalOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pr-difficulty">
              Level
            </label>
            <select
              id="pr-difficulty"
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
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pr-weeks">
              Durasi (minggu)
            </label>
            <input
              id="pr-weeks"
              v-model="form.durationWeeks"
              type="number"
              min="1"
              max="104"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="4"
            />
          </div>

          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pr-desc">
              Deskripsi (opsional)
            </label>
            <textarea
              id="pr-desc"
              v-model="form.description"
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
              {{ saving ? 'Menyimpan...' : 'Simpan program' }}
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
