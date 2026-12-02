<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import {
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  UserCheck,
  UserX,
  X,
} from 'lucide-vue-next'
import { MemberGender, MemberStatus, Role } from '@forge/shared'
import type {
  ApiResponse,
  LinkableMemberUser,
  MemberSummary,
  Paginated,
  TrainerOption,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatDate, todayInput } from '@/services/format'
import { useAuthStore } from '@/stores/auth'

interface MemberForm {
  fullName: string
  email: string
  phone: string
  gender: MemberGender | ''
  birthDate: string
  address: string
  joinDate: string
  status: MemberStatus
  emergencyContact: string
  notes: string
  assignedTrainerId: string
  userId: string
}

const auth = useAuthStore()

const members = ref<MemberSummary[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const search = ref('')
const statusFilter = ref<MemberStatus | ''>('')

const trainers = ref<TrainerOption[]>([])
const linkableUsers = ref<LinkableMemberUser[]>([])

const loading = ref(false)
const saving = ref(false)
const error = ref('')
const notice = ref('')

const showForm = ref(false)
const editingId = ref<string | null>(null)
const form = ref<MemberForm>(emptyForm())

const isManager = computed(
  () => auth.role === Role.Owner || auth.role === Role.Admin,
)

const canExport = computed(() => auth.role !== Role.Member)

const statusOptions: Array<{ value: MemberStatus; label: string }> = [
  { value: MemberStatus.Active, label: 'Aktif' },
  { value: MemberStatus.Inactive, label: 'Nonaktif' },
  { value: MemberStatus.Suspended, label: 'Suspended' },
  { value: MemberStatus.Archived, label: 'Arsip' },
]

const genderOptions: Array<{ value: MemberGender; label: string }> = [
  { value: MemberGender.Male, label: 'Laki-laki' },
  { value: MemberGender.Female, label: 'Perempuan' },
  { value: MemberGender.Other, label: 'Lainnya' },
]

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
const rangeStart = computed(() =>
  total.value === 0 ? 0 : (page.value - 1) * pageSize.value + 1,
)
const rangeEnd = computed(() => Math.min(page.value * pageSize.value, total.value))

function emptyForm(): MemberForm {
  return {
    fullName: '',
    email: '',
    phone: '',
    gender: '',
    birthDate: '',
    address: '',
    joinDate: todayInput(),
    status: MemberStatus.Active,
    emergencyContact: '',
    notes: '',
    assignedTrainerId: '',
    userId: '',
  }
}

async function fetchMembers(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<Paginated<MemberSummary>>>('/members', {
      params: {
        page: page.value,
        pageSize: pageSize.value,
        search: search.value.trim() || undefined,
        status: statusFilter.value || undefined,
      },
    })
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat member.')
    }
    members.value = data.data.items
    total.value = data.data.total
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat member.')
  } finally {
    loading.value = false
  }
}

async function fetchFormOptions(): Promise<void> {
  if (!isManager.value) return
  try {
    const [trainerResponse, userResponse] = await Promise.all([
      api.get<ApiResponse<TrainerOption[]>>('/members/trainers'),
      api.get<ApiResponse<LinkableMemberUser[]>>('/members/linkable-users'),
    ])
    trainers.value = trainerResponse.data.data ?? []
    linkableUsers.value = userResponse.data.data ?? []
  } catch {
    // Options are non-critical; the member list still works without them.
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void fetchMembers()
  }, 350)
})

watch(statusFilter, () => {
  page.value = 1
  void fetchMembers()
})

onMounted(() => {
  void fetchMembers()
  void fetchFormOptions()
})

function goToPage(next: number): void {
  if (next < 1 || next > totalPages.value || next === page.value) return
  page.value = next
  void fetchMembers()
}

function openCreate(): void {
  error.value = ''
  notice.value = ''
  editingId.value = null
  form.value = emptyForm()
  showForm.value = true
}

function openEdit(member: MemberSummary): void {
  error.value = ''
  notice.value = ''
  editingId.value = member.id
  form.value = {
    fullName: member.fullName,
    email: member.email ?? '',
    phone: member.phone,
    gender: member.gender ?? '',
    birthDate: member.birthDate ? member.birthDate.slice(0, 10) : '',
    address: member.address ?? '',
    joinDate: member.joinDate.slice(0, 10),
    status: member.status,
    emergencyContact: member.emergencyContact ?? '',
    notes: member.notes ?? '',
    assignedTrainerId: member.assignedTrainer?.id ?? '',
    userId: '',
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
    fullName: form.value.fullName.trim(),
    phone: form.value.phone.trim(),
    status: form.value.status,
  }
  if (form.value.email.trim()) payload.email = form.value.email.trim()
  if (form.value.gender) payload.gender = form.value.gender
  if (form.value.birthDate) payload.birthDate = form.value.birthDate
  if (form.value.address.trim()) payload.address = form.value.address.trim()
  if (form.value.joinDate) payload.joinDate = form.value.joinDate
  if (form.value.emergencyContact.trim()) {
    payload.emergencyContact = form.value.emergencyContact.trim()
  }
  if (form.value.notes.trim()) payload.notes = form.value.notes.trim()
  if (form.value.assignedTrainerId) {
    payload.assignedTrainerId = form.value.assignedTrainerId
  }
  if (form.value.userId) payload.userId = form.value.userId

  try {
    if (editingId.value) {
      const { data } = await api.patch<ApiResponse<MemberSummary>>(
        `/members/${editingId.value}`,
        payload,
      )
      if (!data.success) throw new Error(data.error ?? 'Gagal memperbarui member.')
      notice.value = `Member ${data.data?.fullName ?? form.value.fullName} berhasil diperbarui.`
    } else {
      const { data } = await api.post<ApiResponse<MemberSummary>>('/members', payload)
      if (!data.success) throw new Error(data.error ?? 'Gagal membuat member.')
      notice.value = `Member ${data.data?.fullName ?? form.value.fullName} berhasil dibuat.`
    }
    showForm.value = false
    editingId.value = null
    form.value = emptyForm()
    await fetchMembers()
    await fetchFormOptions()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menyimpan member.')
  } finally {
    saving.value = false
  }
}

async function changeStatus(member: MemberSummary, event: Event): Promise<void> {
  const select = event.target as HTMLSelectElement
  const nextStatus = select.value as MemberStatus
  if (nextStatus === member.status) return

  if (
    nextStatus === MemberStatus.Archived &&
    !window.confirm(`Arsipkan ${member.fullName}? Riwayat tetap tersimpan.`)
  ) {
    select.value = member.status
    return
  }

  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<MemberSummary>>(
      `/members/${member.id}/status`,
      { status: nextStatus },
    )
    if (!data.success) throw new Error(data.error ?? 'Gagal mengubah status member.')
    notice.value = `Status ${member.fullName} berhasil diperbarui.`
    await fetchMembers()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengubah status member.')
    select.value = member.status
  }
}

async function archiveMember(member: MemberSummary): Promise<void> {
  if (!window.confirm(`Arsipkan ${member.fullName}? Riwayat tetap tersimpan.`)) return

  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<MemberSummary>>(
      `/members/${member.id}/status`,
      { status: MemberStatus.Archived },
    )
    if (!data.success) throw new Error(data.error ?? 'Gagal mengarsipkan member.')
    notice.value = `Member ${member.fullName} berhasil diarsipkan.`
    await fetchMembers()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengarsipkan member.')
  }
}

async function changeTrainer(member: MemberSummary, event: Event): Promise<void> {
  const select = event.target as HTMLSelectElement
  const trainerId = select.value || null
  if (trainerId === (member.assignedTrainer?.id ?? null)) return

  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<MemberSummary>>(
      `/members/${member.id}/trainer`,
      { trainerId },
    )
    if (!data.success) throw new Error(data.error ?? 'Gagal mengubah trainer.')
    notice.value = `Trainer ${member.fullName} berhasil diperbarui.`
    await fetchMembers()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengubah trainer.')
    select.value = member.assignedTrainer?.id ?? ''
  }
}

async function exportCsv(): Promise<void> {
  error.value = ''
  try {
    const response = await api.get('/members/export', { responseType: 'blob' })
    const url = URL.createObjectURL(response.data as Blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'forge-members.csv'
    link.click()
    URL.revokeObjectURL(url)
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengekspor data member.')
  }
}

function initials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?'
  )
}

function statusLabel(status: MemberStatus): string {
  return statusOptions.find((option) => option.value === status)?.label ?? status
}

function statusClass(status: MemberStatus): string {
  if (status === MemberStatus.Active) return 'bg-forge-success/10 text-forge-success'
  if (status === MemberStatus.Suspended) return 'bg-amber-100 text-amber-700'
  if (status === MemberStatus.Archived) return 'bg-black/5 text-forge-slate'
  return 'bg-red-50 text-red-600'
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
          Member Management
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          Kelola profil member, trainer, dan status operasional.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          v-if="canExport"
          type="button"
          class="inline-flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-semibold text-forge-slate transition hover:bg-black/5"
          @click="exportCsv"
        >
          <Download class="h-4 w-4" />
          Export CSV
        </button>
        <button
          v-if="isManager"
          type="button"
          class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
          @click="openCreate"
        >
          <Plus class="h-4 w-4" />
          Tambah member
        </button>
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

    <section class="rounded-2xl border border-black/5 bg-white shadow-sm">
      <div class="flex flex-col gap-3 border-b border-black/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative w-full sm:max-w-xs">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forge-slate" />
          <input
            v-model="search"
            type="search"
            placeholder="Cari nama, kode, email, telepon..."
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
        <table class="w-full min-w-[860px] text-left text-sm">
          <thead class="bg-forge-light/60 text-[11px] uppercase tracking-wide text-forge-slate">
            <tr>
              <th class="px-4 py-3 font-semibold">Member</th>
              <th class="px-4 py-3 font-semibold">Trainer</th>
              <th class="px-4 py-3 font-semibold">Membership</th>
              <th class="px-4 py-3 font-semibold">Status</th>
              <th class="px-4 py-3 text-right font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/5">
            <tr v-if="loading">
              <td colspan="5" class="px-4 py-10 text-center text-sm text-forge-slate">
                Memuat member...
              </td>
            </tr>
            <tr v-else-if="members.length === 0">
              <td colspan="5" class="px-4 py-10 text-center text-sm text-forge-slate">
                Belum ada member yang cocok dengan filter.
              </td>
            </tr>
            <template v-else>
              <tr v-for="member in members" :key="member.id" class="align-middle">
                <td class="px-4 py-3">
                  <div class="flex items-center gap-3">
                    <div
                      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forge-teal/10 text-xs font-bold text-forge-teal"
                    >
                      {{ initials(member.fullName) }}
                    </div>
                    <div class="min-w-0">
                      <p class="truncate font-semibold text-forge-black">
                        {{ member.fullName }}
                      </p>
                      <p class="truncate text-xs text-forge-slate">
                        {{ member.memberCode }} · {{ member.phone }}
                      </p>
                    </div>
                  </div>
                </td>
                <td class="px-4 py-3">
                  <select
                    :value="member.assignedTrainer?.id ?? ''"
                    :disabled="!isManager"
                    class="w-40 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs font-semibold text-forge-black outline-none focus:border-forge-teal disabled:cursor-not-allowed disabled:opacity-60"
                    @change="changeTrainer(member, $event)"
                  >
                    <option value="">Belum ada</option>
                    <option v-for="trainer in trainers" :key="trainer.id" :value="trainer.id">
                      {{ trainer.name }}
                    </option>
                  </select>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  <template v-if="member.activeMembership">
                    <p class="font-semibold text-forge-black">
                      {{ member.activeMembership.planName }}
                    </p>
                    <p>s/d {{ formatDate(member.activeMembership.endDate) }}</p>
                  </template>
                  <span v-else>Belum aktif</span>
                </td>
                <td class="px-4 py-3">
                  <select
                    :value="member.status"
                    :disabled="!isManager"
                    class="rounded-full px-2.5 py-1 text-[11px] font-semibold outline-none disabled:cursor-not-allowed"
                    :class="statusClass(member.status)"
                    @change="changeStatus(member, $event)"
                  >
                    <option v-for="option in statusOptions" :key="option.value" :value="option.value">
                      {{ option.label }}
                    </option>
                  </select>
                </td>
                <td class="px-4 py-3">
                  <div class="flex items-center justify-end gap-1.5">
                    <RouterLink
                      :to="{ name: 'member-detail', params: { id: member.id } }"
                      class="rounded-lg border border-black/10 p-2 text-forge-slate transition hover:bg-black/5"
                      aria-label="Lihat detail"
                    >
                      <Eye class="h-3.5 w-3.5" />
                    </RouterLink>
                    <button
                      v-if="isManager"
                      type="button"
                      class="rounded-lg border border-black/10 p-2 text-forge-slate transition hover:bg-black/5"
                      aria-label="Edit member"
                      @click="openEdit(member)"
                    >
                      <Pencil class="h-3.5 w-3.5" />
                    </button>
                    <button
                      v-if="isManager && member.status !== MemberStatus.Archived"
                      type="button"
                      class="rounded-lg border border-black/10 p-2 text-red-600 transition hover:bg-red-50"
                      aria-label="Arsipkan member"
                      @click="archiveMember(member)"
                    >
                      <UserX class="h-3.5 w-3.5" />
                    </button>
                    <span
                      v-if="isManager && member.status === MemberStatus.Archived"
                      class="rounded-lg border border-black/10 p-2 text-forge-slate"
                      aria-label="Member diarsipkan"
                    >
                      <UserCheck class="h-3.5 w-3.5" />
                    </span>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between">
        <p>Menampilkan {{ rangeStart }}–{{ rangeEnd }} dari {{ total }} member</p>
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

    <!-- Create / edit modal -->
    <div
      v-if="showForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="closeForm"
    >
      <div class="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">
              {{ editingId ? 'Edit member' : 'Member baru' }}
            </h2>
            <p class="mt-1 text-sm text-forge-slate">
              Profil member terpisah dari akun login pengguna.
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
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="full-name">
              Nama lengkap
            </label>
            <input
              id="full-name"
              v-model="form.fullName"
              required
              minlength="2"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="Nama member"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="phone">
              Nomor telepon
            </label>
            <input
              id="phone"
              v-model="form.phone"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="0812xxxxxxx"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="email">
              Email (opsional)
            </label>
            <input
              id="email"
              v-model="form.email"
              type="email"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="nama@email.com"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="gender">
              Gender
            </label>
            <select
              id="gender"
              v-model="form.gender"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Tidak diisi</option>
              <option v-for="option in genderOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="birth-date">
              Tanggal lahir
            </label>
            <input
              id="birth-date"
              v-model="form.birthDate"
              type="date"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="join-date">
              Tanggal bergabung
            </label>
            <input
              id="join-date"
              v-model="form.joinDate"
              type="date"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="member-status">
              Status member
            </label>
            <select
              id="member-status"
              v-model="form.status"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option v-for="option in statusOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="trainer">
              Trainer
            </label>
            <select
              id="trainer"
              v-model="form.assignedTrainerId"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Belum ada</option>
              <option v-for="trainer in trainers" :key="trainer.id" :value="trainer.id">
                {{ trainer.name }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="link-user">
              Akun login (opsional)
            </label>
            <select
              id="link-user"
              v-model="form.userId"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Tidak dihubungkan</option>
              <option v-for="user in linkableUsers" :key="user.id" :value="user.id">
                {{ user.name }} — {{ user.email }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="emergency">
              Kontak darurat
            </label>
            <input
              id="emergency"
              v-model="form.emergencyContact"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="Nama / nomor"
            />
          </div>

          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="address">
              Alamat
            </label>
            <textarea
              id="address"
              v-model="form.address"
              rows="2"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="notes">
              Catatan admin
            </label>
            <textarea
              id="notes"
              v-model="form.notes"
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
              {{ saving ? 'Menyimpan...' : 'Simpan member' }}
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
