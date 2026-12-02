<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Eye, ListChecks, Plus, Search, X } from 'lucide-vue-next'
import { AssignmentStatus, Role } from '@forge/shared'
import type {
  ApiResponse,
  AssignmentStatus as AssignmentStatusType,
  MemberSummary,
  Paginated,
  ProgramAssignmentDetail,
  ProgramAssignmentSummary,
  ProgramVersionSummary,
  TrainerOption,
  WorkoutProgramDetail,
  WorkoutProgramSummary,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatDate, todayInput } from '@/services/format'
import { useAuthStore } from '@/stores/auth'

interface CreateForm {
  memberId: string
  programId: string
  programVersionId: string
  trainerId: string
  startDate: string
  endDate: string
  notes: string
}

interface StatusForm {
  status: AssignmentStatusType
  endDate: string
  notes: string
}

const auth = useAuthStore()

const isManager = computed(() => auth.role !== Role.Member)
const canAssignTrainer = computed(
  () => auth.role === Role.Owner || auth.role === Role.Admin,
)
const showMemberColumn = computed(() => auth.role !== Role.Member)
const columnCount = computed(() => (showMemberColumn.value ? 6 : 5))

const assignments = ref<ProgramAssignmentSummary[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const search = ref('')
const statusFilter = ref<AssignmentStatusType | ''>('')

const loading = ref(false)
const saving = ref(false)
const error = ref('')
const notice = ref('')

const showCreateForm = ref(false)
const createForm = ref<CreateForm>(emptyCreateForm())
const memberOptions = ref<MemberSummary[]>([])
const programOptions = ref<WorkoutProgramSummary[]>([])
const trainerOptions = ref<TrainerOption[]>([])
const versionOptions = ref<ProgramVersionSummary[]>([])
const loadingVersions = ref(false)

const showDetail = ref(false)
const detailLoading = ref(false)
const detail = ref<ProgramAssignmentDetail | null>(null)

const showStatusForm = ref(false)
const statusTarget = ref<ProgramAssignmentSummary | null>(null)
const statusForm = ref<StatusForm>({ status: AssignmentStatus.Active, endDate: '', notes: '' })

const statusOptions: Array<{ value: AssignmentStatusType; label: string }> = [
  { value: AssignmentStatus.Active, label: 'Aktif' },
  { value: AssignmentStatus.Completed, label: 'Completed' },
  { value: AssignmentStatus.Cancelled, label: 'Cancelled' },
]

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
const rangeStart = computed(() => (total.value === 0 ? 0 : (page.value - 1) * pageSize.value + 1))
const rangeEnd = computed(() => Math.min(page.value * pageSize.value, total.value))

function emptyCreateForm(): CreateForm {
  return {
    memberId: '',
    programId: '',
    programVersionId: '',
    trainerId: '',
    startDate: todayInput(),
    endDate: '',
    notes: '',
  }
}

function statusLabel(value: AssignmentStatusType): string {
  return statusOptions.find((option) => option.value === value)?.label ?? value
}

function statusClass(value: AssignmentStatusType): string {
  if (value === AssignmentStatus.Active) return 'bg-forge-success/10 text-forge-success'
  if (value === AssignmentStatus.Completed) return 'bg-sky-100 text-sky-700'
  return 'bg-black/5 text-forge-slate'
}

async function fetchAssignments(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<Paginated<ProgramAssignmentSummary>>>(
      '/assignments',
      {
        params: {
          page: page.value,
          pageSize: pageSize.value,
          search: search.value.trim() || undefined,
          status: statusFilter.value || undefined,
        },
      },
    )
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat assignment.')
    }
    assignments.value = data.data.items
    total.value = data.data.total
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat assignment.')
  } finally {
    loading.value = false
  }
}

async function fetchOptions(): Promise<void> {
  if (!isManager.value) return
  try {
    const [memberResponse, programResponse] = await Promise.all([
      api.get<ApiResponse<Paginated<MemberSummary>>>('/members', {
        params: { page: 1, pageSize: 100 },
      }),
      api.get<ApiResponse<Paginated<WorkoutProgramSummary>>>('/programs', {
        params: { page: 1, pageSize: 100, status: 'active' },
      }),
    ])
    memberOptions.value = (memberResponse.data.data?.items ?? []).filter(
      (member) => member.status !== 'archived',
    )
    programOptions.value = programResponse.data.data?.items ?? []
  } catch {
    // Non-critical; create form still renders.
  }

  if (canAssignTrainer.value) {
    try {
      const { data } = await api.get<ApiResponse<TrainerOption[]>>('/members/trainers')
      trainerOptions.value = data.data ?? []
    } catch {
      // Trainer options are optional.
    }
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void fetchAssignments()
  }, 350)
})

watch(statusFilter, () => {
  page.value = 1
  void fetchAssignments()
})

onMounted(() => {
  void fetchAssignments()
  void fetchOptions()
})

function goToPage(next: number): void {
  if (next < 1 || next > totalPages.value || next === page.value) return
  page.value = next
  void fetchAssignments()
}

function openCreate(): void {
  error.value = ''
  notice.value = ''
  createForm.value = emptyCreateForm()
  versionOptions.value = []
  showCreateForm.value = true
}

function closeCreate(): void {
  showCreateForm.value = false
  versionOptions.value = []
}

async function handleProgramChange(): Promise<void> {
  createForm.value.programVersionId = ''
  versionOptions.value = []
  if (!createForm.value.programId) return
  loadingVersions.value = true
  try {
    const { data } = await api.get<ApiResponse<WorkoutProgramDetail>>(
      `/programs/${createForm.value.programId}`,
    )
    const versions = data.data?.versions ?? []
    versionOptions.value = versions
    createForm.value.programVersionId = versions[0]?.id ?? ''
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat versi program.')
  } finally {
    loadingVersions.value = false
  }
}

async function submitCreate(): Promise<void> {
  if (saving.value) return
  if (!createForm.value.memberId) {
    error.value = 'Member wajib dipilih.'
    return
  }
  if (!createForm.value.programId) {
    error.value = 'Program wajib dipilih.'
    return
  }
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const payload: Record<string, unknown> = {
      memberId: createForm.value.memberId,
      programId: createForm.value.programId,
    }
    if (createForm.value.programVersionId) {
      payload.programVersionId = createForm.value.programVersionId
    }
    if (createForm.value.trainerId) payload.trainerId = createForm.value.trainerId
    if (createForm.value.startDate) payload.startDate = createForm.value.startDate
    if (createForm.value.endDate) payload.endDate = createForm.value.endDate
    if (createForm.value.notes.trim()) payload.notes = createForm.value.notes.trim()

    const { data } = await api.post<ApiResponse<ProgramAssignmentDetail>>('/assignments', payload)
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal membuat assignment.')
    notice.value = `Program ${data.data.programName} v${data.data.versionNumber} berhasil ditugaskan.`
    showCreateForm.value = false
    createForm.value = emptyCreateForm()
    versionOptions.value = []
    await fetchAssignments()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal membuat assignment.')
  } finally {
    saving.value = false
  }
}

async function openDetail(assignment: ProgramAssignmentSummary): Promise<void> {
  showDetail.value = true
  detailLoading.value = true
  detail.value = null
  try {
    const { data } = await api.get<ApiResponse<ProgramAssignmentDetail>>(
      `/assignments/${assignment.id}`,
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal memuat detail assignment.')
    detail.value = data.data
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat detail assignment.')
    showDetail.value = false
  } finally {
    detailLoading.value = false
  }
}

function openStatus(assignment: ProgramAssignmentSummary): void {
  error.value = ''
  notice.value = ''
  statusTarget.value = assignment
  statusForm.value = {
    status: assignment.status,
    endDate: assignment.endDate ? assignment.endDate.slice(0, 10) : '',
    notes: assignment.notes ?? '',
  }
  showStatusForm.value = true
}

async function submitStatus(): Promise<void> {
  if (saving.value || !statusTarget.value) return
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const payload: Record<string, unknown> = { status: statusForm.value.status }
    if (statusForm.value.endDate) payload.endDate = statusForm.value.endDate
    payload.notes = statusForm.value.notes.trim()
    const { data } = await api.patch<ApiResponse<ProgramAssignmentDetail>>(
      `/assignments/${statusTarget.value.id}`,
      payload,
    )
    if (!data.success || !data.data) throw new Error(data.error ?? 'Gagal memperbarui status.')
    notice.value = `Status assignment diperbarui menjadi ${statusLabel(data.data.status)}.`
    showStatusForm.value = false
    statusTarget.value = null
    await fetchAssignments()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memperbarui status.')
  } finally {
    saving.value = false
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
          {{ isManager ? 'Program Assignments' : 'Program Saya' }}
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          {{
            isManager
              ? 'Tugaskan snapshot program ke member dan pantau statusnya.'
              : 'Program yang ditugaskan kepada Anda, lengkap dengan snapshot latihannya.'
          }}
        </p>
      </div>
      <button
        v-if="isManager"
        type="button"
        class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
        @click="openCreate"
      >
        <Plus class="h-4 w-4" />
        Tugaskan program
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
            placeholder="Cari member atau kode..."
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
        <table class="w-full min-w-[880px] text-left text-sm">
          <thead class="bg-forge-light/60 text-[11px] uppercase tracking-wide text-forge-slate">
            <tr>
              <th v-if="showMemberColumn" class="px-4 py-3 font-semibold">Member</th>
              <th class="px-4 py-3 font-semibold">Program</th>
              <th class="px-4 py-3 font-semibold">Trainer</th>
              <th class="px-4 py-3 font-semibold">Periode</th>
              <th class="px-4 py-3 font-semibold">Status</th>
              <th class="px-4 py-3 text-right font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/5">
            <tr v-if="loading">
              <td :colspan="columnCount" class="px-4 py-10 text-center text-sm text-forge-slate">
                Memuat assignment...
              </td>
            </tr>
            <tr v-else-if="assignments.length === 0">
              <td :colspan="columnCount" class="px-4 py-10 text-center text-sm text-forge-slate">
                {{
                  isManager
                    ? 'Belum ada assignment yang cocok dengan filter.'
                    : 'Belum ada program yang ditugaskan kepada Anda.'
                }}
              </td>
            </tr>
            <template v-else>
              <tr v-for="assignment in assignments" :key="assignment.id" class="align-middle">
                <td v-if="showMemberColumn" class="px-4 py-3">
                  <p class="font-semibold text-forge-black">{{ assignment.memberName }}</p>
                  <p class="text-xs text-forge-slate">{{ assignment.memberCode }}</p>
                </td>
                <td class="px-4 py-3">
                  <p class="font-semibold text-forge-black">{{ assignment.programName }}</p>
                  <p class="text-xs text-forge-slate">Snapshot v{{ assignment.versionNumber }}</p>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ assignment.trainer?.name ?? '—' }}
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  <p>{{ formatDate(assignment.startDate) }}</p>
                  <p>s/d {{ assignment.endDate ? formatDate(assignment.endDate) : 'sekarang' }}</p>
                </td>
                <td class="px-4 py-3">
                  <span
                    class="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    :class="statusClass(assignment.status)"
                  >
                    {{ statusLabel(assignment.status) }}
                  </span>
                </td>
                <td class="px-4 py-3">
                  <div class="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      class="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-2.5 py-1.5 text-xs font-semibold text-forge-slate transition hover:bg-black/5"
                      @click="openDetail(assignment)"
                    >
                      <Eye class="h-3.5 w-3.5" />
                      Detail
                    </button>
                    <button
                      v-if="isManager"
                      type="button"
                      class="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-2.5 py-1.5 text-xs font-semibold text-forge-slate transition hover:bg-black/5"
                      @click="openStatus(assignment)"
                    >
                      <ListChecks class="h-3.5 w-3.5" />
                      Status
                    </button>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between">
        <p>Menampilkan {{ rangeStart }}–{{ rangeEnd }} dari {{ total }} assignment</p>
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

    <!-- Create assignment modal -->
    <div
      v-if="showCreateForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="closeCreate"
    >
      <div class="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Tugaskan program</h2>
            <p class="mt-1 text-sm text-forge-slate">
              Assignment memakai snapshot versi. Assignment aktif sebelumnya akan dibatalkan
              secara otomatis dengan riwayat tetap tersimpan.
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup form"
            @click="closeCreate"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="mt-5 grid gap-4 sm:grid-cols-2" @submit.prevent="submitCreate">
          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="as-member">
              Member
            </label>
            <select
              id="as-member"
              v-model="createForm.memberId"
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
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="as-program">
              Program
            </label>
            <select
              id="as-program"
              v-model="createForm.programId"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
              @change="handleProgramChange"
            >
              <option value="">Pilih program</option>
              <option v-for="program in programOptions" :key="program.id" :value="program.id">
                {{ program.name }}
                {{ program.latestVersionNumber ? `(v${program.latestVersionNumber})` : '' }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="as-version">
              Versi snapshot
            </label>
            <select
              id="as-version"
              v-model="createForm.programVersionId"
              :disabled="loadingVersions || versionOptions.length === 0"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal disabled:bg-black/5 disabled:text-forge-slate"
            >
              <option value="">
                {{ loadingVersions ? 'Memuat versi...' : 'Versi terbaru' }}
              </option>
              <option v-for="version in versionOptions" :key="version.id" :value="version.id">
                v{{ version.versionNumber }} — {{ version.dayCount }} hari /
                {{ version.exerciseCount }} exercise
              </option>
            </select>
            <p class="mt-1.5 text-xs text-forge-slate">
              Kosongkan untuk memakai versi terbaru program.
            </p>
          </div>

          <div v-if="canAssignTrainer">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="as-trainer">
              Trainer (opsional)
            </label>
            <select
              id="as-trainer"
              v-model="createForm.trainerId"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Ikuti trainer member</option>
              <option v-for="trainer in trainerOptions" :key="trainer.id" :value="trainer.id">
                {{ trainer.name }}
              </option>
            </select>
          </div>

          <div :class="canAssignTrainer ? '' : 'sm:col-span-2'">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="as-start">
              Tanggal mulai
            </label>
            <input
              id="as-start"
              v-model="createForm.startDate"
              type="date"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="as-end">
              Tanggal selesai (opsional)
            </label>
            <input
              id="as-end"
              v-model="createForm.endDate"
              type="date"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="as-notes">
              Catatan (opsional)
            </label>
            <textarea
              id="as-notes"
              v-model="createForm.notes"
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
              {{ saving ? 'Menyimpan...' : 'Tugaskan program' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-forge-slate hover:bg-black/5"
              @click="closeCreate"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Status modal -->
    <div
      v-if="showStatusForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="showStatusForm = false"
    >
      <div class="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Perbarui status</h2>
            <p class="mt-1 text-sm text-forge-slate">
              {{ statusTarget?.memberName }} — {{ statusTarget?.programName }}
              (v{{ statusTarget?.versionNumber }})
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup form"
            @click="showStatusForm = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
        <form class="mt-5 space-y-4" @submit.prevent="submitStatus">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="st-status">
              Status
            </label>
            <select
              id="st-status"
              v-model="statusForm.status"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option v-for="option in statusOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="st-end">
              Tanggal selesai (opsional)
            </label>
            <input
              id="st-end"
              v-model="statusForm.endDate"
              type="date"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
            <p class="mt-1.5 text-xs text-forge-slate">
              Kosongkan agar tanggal selesai diisi otomatis saat completed/cancelled.
            </p>
          </div>
          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="st-notes">
              Catatan (opsional)
            </label>
            <textarea
              id="st-notes"
              v-model="statusForm.notes"
              rows="2"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>
          <div class="flex items-center gap-3">
            <button
              type="submit"
              :disabled="saving"
              class="inline-flex items-center justify-center rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ saving ? 'Menyimpan...' : 'Simpan status' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-forge-slate hover:bg-black/5"
              @click="showStatusForm = false"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Detail / snapshot modal -->
    <div
      v-if="showDetail"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="showDetail = false"
    >
      <div class="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Detail assignment</h2>
            <p v-if="detail" class="mt-1 text-sm text-forge-slate">
              {{ detail.memberName }} · {{ detail.programName }} v{{ detail.versionNumber }}
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup detail"
            @click="showDetail = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div v-if="detailLoading" class="py-10 text-center text-sm text-forge-slate">
          Memuat detail...
        </div>

        <div v-else-if="detail" class="mt-5 max-h-[65vh] space-y-4 overflow-y-auto pr-1">
          <dl class="grid gap-3 rounded-xl bg-forge-light px-4 py-3 text-sm sm:grid-cols-3">
            <div>
              <dt class="text-xs text-forge-slate">Status</dt>
              <dd>
                <span
                  class="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  :class="statusClass(detail.status)"
                >
                  {{ statusLabel(detail.status) }}
                </span>
              </dd>
            </div>
            <div>
              <dt class="text-xs text-forge-slate">Trainer</dt>
              <dd class="font-medium text-forge-black">{{ detail.trainer?.name ?? '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-forge-slate">Periode</dt>
              <dd class="font-medium text-forge-black">
                {{ formatDate(detail.startDate) }} –
                {{ detail.endDate ? formatDate(detail.endDate) : 'sekarang' }}
              </dd>
            </div>
            <div v-if="detail.notes" class="sm:col-span-3">
              <dt class="text-xs text-forge-slate">Catatan</dt>
              <dd class="text-forge-black">{{ detail.notes }}</dd>
            </div>
          </dl>

          <div
            v-for="day in detail.snapshot.days"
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
                  <p v-if="row.notes" class="text-xs text-forge-slate/80">{{ row.notes }}</p>
                </div>
                <p class="text-xs text-forge-slate">
                  {{ row.targetSets }} x {{ row.targetRepsMin ?? '—' }}{{ row.targetRepsMax ? `–${row.targetRepsMax}` : '' }}
                  <span v-if="row.targetWeight"> · {{ row.targetWeight }} kg</span>
                  <span v-if="row.targetRpe"> · RPE {{ row.targetRpe }}</span>
                  <span v-if="row.restSeconds !== null"> · {{ row.restSeconds }}s</span>
                </p>
              </li>
              <li v-if="day.exercises.length === 0" class="px-3 py-3 text-xs text-forge-slate">
                Tidak ada exercise.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
