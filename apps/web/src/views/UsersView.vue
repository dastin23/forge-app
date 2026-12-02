<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Plus, Search, ShieldCheck, UserCheck, UserX, X } from 'lucide-vue-next'
import { Role, UserAccountStatus } from '@forge/shared'
import type { ApiResponse, Paginated, UserSummary } from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { useAuthStore } from '@/stores/auth'

interface CreateForm {
  name: string
  email: string
  password: string
  role: Role
}

const auth = useAuthStore()

const users = ref<UserSummary[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const search = ref('')
const roleFilter = ref<Role | ''>('')
const statusFilter = ref<UserAccountStatus | ''>('')

const loading = ref(false)
const error = ref('')
const notice = ref('')

const showCreate = ref(false)
const creating = ref(false)
const createForm = ref<CreateForm>({
  name: '',
  email: '',
  password: '',
  role: Role.Member,
})

const roleOptions: Array<{ value: Role; label: string }> = [
  { value: Role.Owner, label: 'Owner' },
  { value: Role.Admin, label: 'Admin' },
  { value: Role.Trainer, label: 'Trainer' },
  { value: Role.Member, label: 'Member' },
]

const assignableRoles = computed(() =>
  auth.role === Role.Owner
    ? roleOptions
    : roleOptions.filter(
        (option) => option.value === Role.Trainer || option.value === Role.Member,
      ),
)

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
const rangeStart = computed(() => (total.value === 0 ? 0 : (page.value - 1) * pageSize.value + 1))
const rangeEnd = computed(() => Math.min(page.value * pageSize.value, total.value))

async function fetchUsers(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<Paginated<UserSummary>>>('/users', {
      params: {
        page: page.value,
        pageSize: pageSize.value,
        search: search.value.trim() || undefined,
        role: roleFilter.value || undefined,
        status: statusFilter.value || undefined,
      },
    })
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat pengguna.')
    }
    users.value = data.data.items
    total.value = data.data.total
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat pengguna.')
  } finally {
    loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void fetchUsers()
  }, 350)
})

watch([roleFilter, statusFilter], () => {
  page.value = 1
  void fetchUsers()
})

onMounted(() => {
  void fetchUsers()
})

function goToPage(next: number): void {
  if (next < 1 || next > totalPages.value || next === page.value) return
  page.value = next
  void fetchUsers()
}

function openCreate(): void {
  error.value = ''
  notice.value = ''
  showCreate.value = true
}

function closeCreate(): void {
  showCreate.value = false
}

async function submitCreate(): Promise<void> {
  if (creating.value) return
  creating.value = true
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.post<ApiResponse<UserSummary>>('/users', createForm.value)
    if (!data.success) {
      throw new Error(data.error ?? 'Gagal membuat pengguna.')
    }
    notice.value = `Pengguna ${data.data?.name ?? createForm.value.name} berhasil dibuat.`
    showCreate.value = false
    createForm.value = { name: '', email: '', password: '', role: Role.Member }
    page.value = 1
    await fetchUsers()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal membuat pengguna.')
  } finally {
    creating.value = false
  }
}

function canManage(user: UserSummary): boolean {
  if (user.id === auth.user?.id) return false
  if (auth.role === Role.Owner) return true
  return user.role === Role.Trainer || user.role === Role.Member
}

async function toggleStatus(user: UserSummary): Promise<void> {
  const nextStatus =
    user.status === UserAccountStatus.Active
      ? UserAccountStatus.Inactive
      : UserAccountStatus.Active
  const action = nextStatus === UserAccountStatus.Active ? 'mengaktifkan' : 'menonaktifkan'

  if (!window.confirm(`Yakin ${action} ${user.name}?`)) return

  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<UserSummary>>(
      `/users/${user.id}/status`,
      { status: nextStatus },
    )
    if (!data.success) {
      throw new Error(data.error ?? 'Gagal mengubah status pengguna.')
    }
    notice.value = `Status ${user.name} berhasil diperbarui.`
    await fetchUsers()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengubah status pengguna.')
  }
}

async function changeRole(user: UserSummary, event: Event): Promise<void> {
  const select = event.target as HTMLSelectElement
  const nextRole = select.value as Role
  if (nextRole === user.role) return

  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<UserSummary>>(`/users/${user.id}`, {
      role: nextRole,
    })
    if (!data.success) {
      throw new Error(data.error ?? 'Gagal mengubah role pengguna.')
    }
    notice.value = `Role ${user.name} berhasil diperbarui.`
    await fetchUsers()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengubah role pengguna.')
    await fetchUsers()
  }
}

function roleLabel(role: Role): string {
  return roleOptions.find((option) => option.value === role)?.label ?? role
}

function statusLabel(status: UserAccountStatus): string {
  return status === UserAccountStatus.Active ? 'Aktif' : 'Nonaktif'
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

function formatDate(value: string | null): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">
          Settings
        </p>
        <h1 class="mt-1 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
          User Management
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          Kelola akun, role, dan status akses pengguna FORGE.
        </p>
      </div>
      <button
        type="button"
        class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
        @click="openCreate"
      >
        <Plus class="h-4 w-4" />
        Tambah pengguna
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

    <section
      v-if="showCreate"
      class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm sm:p-6"
    >
      <div class="flex items-start justify-between">
        <div>
          <h2 class="font-heading text-lg font-bold text-forge-black">Pengguna baru</h2>
          <p class="mt-1 text-sm text-forge-slate">
            Akun dibuat oleh Owner/Admin; pengguna tidak mendaftar sendiri.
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
        <div>
          <label class="mb-1.5 block text-sm font-medium text-forge-black" for="new-name">
            Nama lengkap
          </label>
          <input
            id="new-name"
            v-model="createForm.name"
            required
            minlength="2"
            class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            placeholder="Nama pengguna"
          />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-forge-black" for="new-email">
            Email
          </label>
          <input
            id="new-email"
            v-model="createForm.email"
            type="email"
            required
            class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            placeholder="nama@email.com"
          />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-forge-black" for="new-password">
            Password awal
          </label>
          <input
            id="new-password"
            v-model="createForm.password"
            type="password"
            required
            minlength="8"
            autocomplete="new-password"
            class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            placeholder="Minimal 8 karakter"
          />
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-forge-black" for="new-role">
            Role
          </label>
          <select
            id="new-role"
            v-model="createForm.role"
            class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
          >
            <option v-for="option in assignableRoles" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </div>

        <div class="flex items-center gap-3 sm:col-span-2">
          <button
            type="submit"
            :disabled="creating"
            class="inline-flex items-center justify-center rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {{ creating ? 'Menyimpan...' : 'Simpan pengguna' }}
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
    </section>

    <section class="rounded-2xl border border-black/5 bg-white shadow-sm">
      <div class="flex flex-col gap-3 border-b border-black/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative w-full sm:max-w-xs">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forge-slate" />
          <input
            v-model="search"
            type="search"
            placeholder="Cari nama atau email..."
            class="w-full rounded-xl border border-black/10 bg-white py-2.5 pl-9 pr-3.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
          />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <select
            v-model="roleFilter"
            class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
          >
            <option value="">Semua role</option>
            <option v-for="option in roleOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
          <select
            v-model="statusFilter"
            class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
          >
            <option value="">Semua status</option>
            <option :value="UserAccountStatus.Active">Aktif</option>
            <option :value="UserAccountStatus.Inactive">Nonaktif</option>
          </select>
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[760px] text-left text-sm">
          <thead class="bg-forge-light/60 text-[11px] uppercase tracking-wide text-forge-slate">
            <tr>
              <th class="px-4 py-3 font-semibold">Pengguna</th>
              <th class="px-4 py-3 font-semibold">Role</th>
              <th class="px-4 py-3 font-semibold">Status</th>
              <th class="px-4 py-3 font-semibold">Login terakhir</th>
              <th class="px-4 py-3 text-right font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/5">
            <tr v-if="loading">
              <td colspan="5" class="px-4 py-10 text-center text-sm text-forge-slate">
                Memuat pengguna...
              </td>
            </tr>
            <tr v-else-if="users.length === 0">
              <td colspan="5" class="px-4 py-10 text-center text-sm text-forge-slate">
                Tidak ada pengguna yang cocok dengan filter.
              </td>
            </tr>
            <template v-else>
              <tr v-for="user in users" :key="user.id" class="align-middle">
                <td class="px-4 py-3">
                  <div class="flex items-center gap-3">
                    <div
                      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forge-teal/10 text-xs font-bold text-forge-teal"
                    >
                      {{ initials(user.name) }}
                    </div>
                    <div class="min-w-0">
                      <p class="truncate font-semibold text-forge-black">
                        {{ user.name }}
                        <span
                          v-if="user.id === auth.user?.id"
                          class="ml-1 rounded-full bg-forge-light px-2 py-0.5 text-[10px] font-semibold uppercase text-forge-slate"
                        >
                          Anda
                        </span>
                      </p>
                      <p class="truncate text-xs text-forge-slate">{{ user.email }}</p>
                    </div>
                  </div>
                </td>
                <td class="px-4 py-3">
                  <select
                    :value="user.role"
                    :disabled="!canManage(user)"
                    class="rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs font-semibold text-forge-black outline-none focus:border-forge-teal disabled:cursor-not-allowed disabled:opacity-60"
                    @change="changeRole(user, $event)"
                  >
                    <option v-for="option in roleOptions" :key="option.value" :value="option.value">
                      {{ option.label }}
                    </option>
                  </select>
                </td>
                <td class="px-4 py-3">
                  <span
                    class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    :class="
                      user.status === UserAccountStatus.Active
                        ? 'bg-forge-success/10 text-forge-success'
                        : 'bg-black/5 text-forge-slate'
                    "
                  >
                    <span
                      class="h-1.5 w-1.5 rounded-full"
                      :class="
                        user.status === UserAccountStatus.Active
                          ? 'bg-forge-success'
                          : 'bg-forge-slate'
                      "
                    />
                    {{ statusLabel(user.status) }}
                  </span>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ formatDate(user.lastLoginAt) }}
                </td>
                <td class="px-4 py-3 text-right">
                  <button
                    type="button"
                    :disabled="!canManage(user)"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
                    :class="
                      user.status === UserAccountStatus.Active
                        ? 'text-red-600'
                        : 'text-forge-success'
                    "
                    @click="toggleStatus(user)"
                  >
                    <component
                      :is="user.status === UserAccountStatus.Active ? UserX : UserCheck"
                      class="h-3.5 w-3.5"
                    />
                    {{
                      user.status === UserAccountStatus.Active ? 'Nonaktifkan' : 'Aktifkan'
                    }}
                  </button>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between">
        <p>
          Menampilkan {{ rangeStart }}–{{ rangeEnd }} dari {{ total }} pengguna
        </p>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="rounded-lg border border-black/10 px-3 py-1.5 font-semibold hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="page <= 1"
            @click="goToPage(page - 1)"
          >
            Sebelumnya
          </button>
          <span class="px-1 font-semibold text-forge-black">
            {{ page }} / {{ totalPages }}
          </span>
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

    <p class="flex items-center gap-2 text-xs text-forge-slate">
      <ShieldCheck class="h-4 w-4 text-forge-teal" />
      Admin hanya dapat mengelola akun Trainer dan Member. Owner memiliki akses penuh.
    </p>
  </div>
</template>
