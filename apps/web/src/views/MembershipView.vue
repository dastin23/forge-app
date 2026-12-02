<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  CalendarClock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tag,
  X,
  XCircle,
} from 'lucide-vue-next'
import {
  DurationUnit,
  MembershipStatus,
  PlanStatus,
  Role,
} from '@forge/shared'
import type {
  ApiResponse,
  MemberSummary,
  MembershipPlanSummary,
  MembershipStatus as MembershipStatusType,
  MembershipSummary,
  Paginated,
  PlanStatus as PlanStatusType,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatCurrency, formatDate, formatDuration, todayInput } from '@/services/format'
import { useAuthStore } from '@/stores/auth'

interface MembershipForm {
  memberId: string
  planId: string
  startDate: string
  notes: string
}

interface PlanForm {
  name: string
  duration: string
  durationUnit: DurationUnit
  price: string
  description: string
  status: PlanStatus
  benefits: string
  sessionsLimit: string
  freezeEligible: boolean
}

const auth = useAuthStore()
const isManager = computed(
  () => auth.role === Role.Owner || auth.role === Role.Admin,
)

const activeTab = ref<'memberships' | 'plans'>('memberships')
const membershipLoading = ref(false)
const planLoading = ref(false)
const saving = ref(false)
const error = ref('')
const notice = ref('')

const memberships = ref<MembershipSummary[]>([])
const membershipTotal = ref(0)
const membershipPage = ref(1)
const membershipPageSize = ref(20)
const membershipSearch = ref('')
const membershipStatus = ref<MembershipStatusType | ''>('')

const plans = ref<MembershipPlanSummary[]>([])
const planTotal = ref(0)
const planPage = ref(1)
const planPageSize = ref(20)
const planSearch = ref('')
const planStatusFilter = ref<PlanStatusType | ''>('')

const memberOptions = ref<MemberSummary[]>([])
const activePlans = ref<MembershipPlanSummary[]>([])

const showMembershipForm = ref(false)
const membershipMode = ref<'create' | 'renew'>('create')
const renewingMembership = ref<MembershipSummary | null>(null)
const membershipForm = ref<MembershipForm>(emptyMembershipForm())

const showPlanForm = ref(false)
const editingPlanId = ref<string | null>(null)
const planForm = ref<PlanForm>(emptyPlanForm())

const membershipStatusOptions: Array<{ value: MembershipStatusType; label: string }> = [
  { value: MembershipStatus.Pending, label: 'Pending' },
  { value: MembershipStatus.Active, label: 'Aktif' },
  { value: MembershipStatus.Expired, label: 'Expired' },
  { value: MembershipStatus.Cancelled, label: 'Dibatalkan' },
  { value: MembershipStatus.Frozen, label: 'Frozen' },
]

const planStatusOptions: Array<{ value: PlanStatusType; label: string }> = [
  { value: PlanStatus.Active, label: 'Aktif' },
  { value: PlanStatus.Inactive, label: 'Nonaktif' },
]

const durationUnitOptions: Array<{ value: DurationUnit; label: string }> = [
  { value: DurationUnit.Days, label: 'Hari' },
  { value: DurationUnit.Weeks, label: 'Minggu' },
  { value: DurationUnit.Months, label: 'Bulan' },
]

const membershipTotalPages = computed(() =>
  Math.max(1, Math.ceil(membershipTotal.value / membershipPageSize.value)),
)
const planTotalPages = computed(() =>
  Math.max(1, Math.ceil(planTotal.value / planPageSize.value)),
)

const selectableMembers = computed(() =>
  memberOptions.value.filter((member) => member.status !== 'archived'),
)

const selectedPlan = computed(() =>
  activePlans.value.find((plan) => plan.id === membershipForm.value.planId),
)

function emptyMembershipForm(): MembershipForm {
  return { memberId: '', planId: '', startDate: todayInput(), notes: '' }
}

function emptyPlanForm(): PlanForm {
  return {
    name: '',
    duration: '1',
    durationUnit: DurationUnit.Months,
    price: '',
    description: '',
    status: PlanStatus.Active,
    benefits: '',
    sessionsLimit: '',
    freezeEligible: false,
  }
}

async function fetchMemberships(): Promise<void> {
  membershipLoading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<Paginated<MembershipSummary>>>(
      '/membership',
      {
        params: {
          page: membershipPage.value,
          pageSize: membershipPageSize.value,
          search: membershipSearch.value.trim() || undefined,
          status: membershipStatus.value || undefined,
        },
      },
    )
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat membership.')
    }
    memberships.value = data.data.items
    membershipTotal.value = data.data.total
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat membership.')
  } finally {
    membershipLoading.value = false
  }
}

async function fetchPlans(): Promise<void> {
  planLoading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<Paginated<MembershipPlanSummary>>>(
      '/membership/plans',
      {
        params: {
          page: planPage.value,
          pageSize: planPageSize.value,
          search: planSearch.value.trim() || undefined,
          status: planStatusFilter.value || undefined,
        },
      },
    )
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat paket.')
    }
    plans.value = data.data.items
    planTotal.value = data.data.total
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat paket.')
  } finally {
    planLoading.value = false
  }
}

async function fetchOptions(): Promise<void> {
  if (!isManager.value) return
  try {
    const [memberResponse, planResponse] = await Promise.all([
      api.get<ApiResponse<Paginated<MemberSummary>>>('/members', {
        params: { page: 1, pageSize: 100 },
      }),
      api.get<ApiResponse<Paginated<MembershipPlanSummary>>>('/membership/plans', {
        params: { page: 1, pageSize: 100, status: 'active' },
      }),
    ])
    memberOptions.value = memberResponse.data.data?.items ?? []
    activePlans.value = planResponse.data.data?.items ?? []
  } catch {
    // Non-critical; forms still render with empty options.
  }
}

let membershipSearchTimer: ReturnType<typeof setTimeout> | undefined
watch(membershipSearch, () => {
  if (membershipSearchTimer) clearTimeout(membershipSearchTimer)
  membershipSearchTimer = setTimeout(() => {
    membershipPage.value = 1
    void fetchMemberships()
  }, 350)
})

watch(membershipStatus, () => {
  membershipPage.value = 1
  void fetchMemberships()
})

let planSearchTimer: ReturnType<typeof setTimeout> | undefined
watch(planSearch, () => {
  if (planSearchTimer) clearTimeout(planSearchTimer)
  planSearchTimer = setTimeout(() => {
    planPage.value = 1
    void fetchPlans()
  }, 350)
})

watch(planStatusFilter, () => {
  planPage.value = 1
  void fetchPlans()
})

onMounted(() => {
  void fetchMemberships()
  void fetchPlans()
  void fetchOptions()
})

function refreshAll(): void {
  void fetchMemberships()
  void fetchPlans()
  void fetchOptions()
}

function goToMembershipPage(next: number): void {
  if (next < 1 || next > membershipTotalPages.value) return
  membershipPage.value = next
  void fetchMemberships()
}

function goToPlanPage(next: number): void {
  if (next < 1 || next > planTotalPages.value) return
  planPage.value = next
  void fetchPlans()
}

function openCreateMembership(): void {
  error.value = ''
  notice.value = ''
  membershipMode.value = 'create'
  renewingMembership.value = null
  membershipForm.value = emptyMembershipForm()
  showMembershipForm.value = true
}

function openRenew(membership: MembershipSummary): void {
  error.value = ''
  notice.value = ''
  membershipMode.value = 'renew'
  renewingMembership.value = membership
  membershipForm.value = {
    memberId: membership.memberId,
    planId: membership.planId,
    startDate: '',
    notes: '',
  }
  showMembershipForm.value = true
}

function closeMembershipForm(): void {
  showMembershipForm.value = false
  renewingMembership.value = null
}

async function submitMembership(): Promise<void> {
  if (saving.value) return
  if (!membershipForm.value.planId) {
    error.value = 'Paket membership wajib dipilih.'
    return
  }
  if (membershipMode.value === 'create' && !membershipForm.value.memberId) {
    error.value = 'Member wajib dipilih.'
    return
  }

  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    if (membershipMode.value === 'renew' && renewingMembership.value) {
      const payload: Record<string, unknown> = { planId: membershipForm.value.planId }
      if (membershipForm.value.startDate) payload.startDate = membershipForm.value.startDate
      const { data } = await api.post<ApiResponse<MembershipSummary>>(
        `/membership/${renewingMembership.value.id}/renew`,
        payload,
      )
      if (!data.success) throw new Error(data.error ?? 'Gagal memperpanjang membership.')
      notice.value = 'Membership berhasil diperpanjang sebagai record baru.'
    } else {
      const payload: Record<string, unknown> = {
        memberId: membershipForm.value.memberId,
        planId: membershipForm.value.planId,
        startDate: membershipForm.value.startDate || undefined,
      }
      if (membershipForm.value.notes.trim()) {
        payload.notes = membershipForm.value.notes.trim()
      }
      const { data } = await api.post<ApiResponse<MembershipSummary>>('/membership', payload)
      if (!data.success) throw new Error(data.error ?? 'Gagal membuat membership.')
      notice.value = 'Membership baru berhasil dibuat dengan status pending.'
    }
    showMembershipForm.value = false
    renewingMembership.value = null
    refreshAll()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menyimpan membership.')
  } finally {
    saving.value = false
  }
}

async function cancelMembership(membership: MembershipSummary): Promise<void> {
  const reason = window.prompt(
    `Alasan pembatalan membership ${membership.memberName}:`,
    'Dibatalkan oleh admin',
  )
  if (!reason || reason.trim().length < 3) return

  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<MembershipSummary>>(
      `/membership/${membership.id}/cancel`,
      { reason: reason.trim() },
    )
    if (!data.success) throw new Error(data.error ?? 'Gagal membatalkan membership.')
    notice.value = 'Membership berhasil dibatalkan.'
    await fetchMemberships()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal membatalkan membership.')
  }
}

function openCreatePlan(): void {
  error.value = ''
  notice.value = ''
  editingPlanId.value = null
  planForm.value = emptyPlanForm()
  showPlanForm.value = true
}

function openEditPlan(plan: MembershipPlanSummary): void {
  error.value = ''
  notice.value = ''
  editingPlanId.value = plan.id
  planForm.value = {
    name: plan.name,
    duration: String(plan.duration),
    durationUnit: plan.durationUnit,
    price: plan.price,
    description: plan.description ?? '',
    status: plan.status,
    benefits: plan.benefits ?? '',
    sessionsLimit: plan.sessionsLimit ? String(plan.sessionsLimit) : '',
    freezeEligible: plan.freezeEligible,
  }
  showPlanForm.value = true
}

function closePlanForm(): void {
  showPlanForm.value = false
}

async function submitPlan(): Promise<void> {
  if (saving.value) return
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const payload: Record<string, unknown> = {
      name: planForm.value.name.trim(),
      duration: Number(planForm.value.duration),
      durationUnit: planForm.value.durationUnit,
      price: Number(planForm.value.price),
      status: planForm.value.status,
      freezeEligible: planForm.value.freezeEligible,
    }
    if (planForm.value.description.trim()) {
      payload.description = planForm.value.description.trim()
    }
    if (planForm.value.benefits.trim()) payload.benefits = planForm.value.benefits.trim()
    if (planForm.value.sessionsLimit) {
      payload.sessionsLimit = Number(planForm.value.sessionsLimit)
    }

    if (editingPlanId.value) {
      const { data } = await api.patch<ApiResponse<MembershipPlanSummary>>(
        `/membership/plans/${editingPlanId.value}`,
        payload,
      )
      if (!data.success) throw new Error(data.error ?? 'Gagal memperbarui paket.')
      notice.value = 'Paket membership berhasil diperbarui.'
    } else {
      const { data } = await api.post<ApiResponse<MembershipPlanSummary>>(
        '/membership/plans',
        payload,
      )
      if (!data.success) throw new Error(data.error ?? 'Gagal membuat paket.')
      notice.value = 'Paket membership berhasil dibuat.'
    }
    showPlanForm.value = false
    editingPlanId.value = null
    refreshAll()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menyimpan paket.')
  } finally {
    saving.value = false
  }
}

async function togglePlanStatus(plan: MembershipPlanSummary): Promise<void> {
  const next =
    plan.status === PlanStatus.Active ? PlanStatus.Inactive : PlanStatus.Active
  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<MembershipPlanSummary>>(
      `/membership/plans/${plan.id}`,
      { status: next },
    )
    if (!data.success) throw new Error(data.error ?? 'Gagal mengubah status paket.')
    notice.value = `Paket ${plan.name} sekarang ${next === 'active' ? 'aktif' : 'nonaktif'}.`
    refreshAll()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengubah status paket.')
  }
}

function membershipStatusClass(status: MembershipStatusType): string {
  if (status === 'active') return 'bg-forge-success/10 text-forge-success'
  if (status === 'pending') return 'bg-amber-100 text-amber-700'
  if (status === 'cancelled') return 'bg-red-50 text-red-600'
  if (status === 'frozen') return 'bg-sky-100 text-sky-700'
  return 'bg-black/5 text-forge-slate'
}

function membershipStatusLabel(status: MembershipStatusType): string {
  return (
    membershipStatusOptions.find((option) => option.value === status)?.label ?? status
  )
}

function planStatusClass(status: PlanStatusType): string {
  return status === PlanStatus.Active
    ? 'bg-forge-success/10 text-forge-success'
    : 'bg-black/5 text-forge-slate'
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
          Membership
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          Paket, riwayat membership, perpanjangan, dan status siklus hidup.
        </p>
      </div>
      <div v-if="isManager" class="flex flex-wrap items-center gap-2">
        <button
          v-if="activeTab === 'memberships'"
          type="button"
          class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
          @click="openCreateMembership"
        >
          <Plus class="h-4 w-4" />
          Buat membership
        </button>
        <button
          v-else
          type="button"
          class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
          @click="openCreatePlan"
        >
          <Plus class="h-4 w-4" />
          Buat paket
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

    <div class="flex gap-2 rounded-xl border border-black/5 bg-white p-1 shadow-sm">
      <button
        type="button"
        class="flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition"
        :class="
          activeTab === 'memberships'
            ? 'bg-forge-steel text-white'
            : 'text-forge-slate hover:bg-black/5'
        "
        @click="activeTab = 'memberships'"
      >
        <span class="inline-flex items-center gap-2">
          <CalendarClock class="h-4 w-4" /> Membership
        </span>
      </button>
      <button
        type="button"
        class="flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition"
        :class="
          activeTab === 'plans'
            ? 'bg-forge-steel text-white'
            : 'text-forge-slate hover:bg-black/5'
        "
        @click="activeTab = 'plans'"
      >
        <span class="inline-flex items-center gap-2">
          <Tag class="h-4 w-4" /> Paket
        </span>
      </button>
    </div>

    <!-- Memberships tab -->
    <section
      v-if="activeTab === 'memberships'"
      class="rounded-2xl border border-black/5 bg-white shadow-sm"
    >
      <div class="flex flex-col gap-3 border-b border-black/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative w-full sm:max-w-xs">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forge-slate" />
          <input
            v-model="membershipSearch"
            type="search"
            placeholder="Cari nama atau kode member..."
            class="w-full rounded-xl border border-black/10 bg-white py-2.5 pl-9 pr-3.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
          />
        </div>
        <select
          v-model="membershipStatus"
          class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
        >
          <option value="">Semua status</option>
          <option
            v-for="option in membershipStatusOptions"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[900px] text-left text-sm">
          <thead class="bg-forge-light/60 text-[11px] uppercase tracking-wide text-forge-slate">
            <tr>
              <th class="px-4 py-3 font-semibold">Member</th>
              <th class="px-4 py-3 font-semibold">Paket</th>
              <th class="px-4 py-3 font-semibold">Periode</th>
              <th class="px-4 py-3 font-semibold">Status</th>
              <th class="px-4 py-3 text-right font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/5">
            <tr v-if="membershipLoading">
              <td colspan="5" class="px-4 py-10 text-center text-sm text-forge-slate">
                Memuat membership...
              </td>
            </tr>
            <tr v-else-if="memberships.length === 0">
              <td colspan="5" class="px-4 py-10 text-center text-sm text-forge-slate">
                Belum ada membership yang cocok dengan filter.
              </td>
            </tr>
            <template v-else>
              <tr v-for="item in memberships" :key="item.id" class="align-middle">
                <td class="px-4 py-3">
                  <p class="font-semibold text-forge-black">{{ item.memberName }}</p>
                  <p class="text-xs text-forge-slate">{{ item.memberCode }}</p>
                </td>
                <td class="px-4 py-3">
                  <p class="font-semibold text-forge-black">{{ item.planName }}</p>
                  <p class="text-xs text-forge-slate">{{ formatCurrency(item.planPrice) }}</p>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  <p>{{ formatDate(item.startDate) }}</p>
                  <p>s/d {{ formatDate(item.endDate) }}</p>
                </td>
                <td class="px-4 py-3">
                  <span
                    class="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    :class="membershipStatusClass(item.status)"
                  >
                    {{ membershipStatusLabel(item.status) }}
                  </span>
                </td>
                <td class="px-4 py-3">
                  <div class="flex items-center justify-end gap-1.5">
                    <button
                      v-if="isManager && item.status !== 'cancelled'"
                      type="button"
                      class="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-2.5 py-1.5 text-xs font-semibold text-forge-slate transition hover:bg-black/5"
                      @click="openRenew(item)"
                    >
                      <RefreshCw class="h-3.5 w-3.5" />
                      Perpanjang
                    </button>
                    <button
                      v-if="isManager && item.status !== 'cancelled'"
                      type="button"
                      class="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-2.5 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                      @click="cancelMembership(item)"
                    >
                      <XCircle class="h-3.5 w-3.5" />
                      Batalkan
                    </button>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between">
        <p>Menampilkan {{ memberships.length }} dari {{ membershipTotal }} membership</p>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="rounded-lg border border-black/10 px-3 py-1.5 font-semibold hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="membershipPage <= 1"
            @click="goToMembershipPage(membershipPage - 1)"
          >
            Sebelumnya
          </button>
          <span class="px-1 font-semibold text-forge-black">
            {{ membershipPage }} / {{ membershipTotalPages }}
          </span>
          <button
            type="button"
            class="rounded-lg border border-black/10 px-3 py-1.5 font-semibold hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="membershipPage >= membershipTotalPages"
            @click="goToMembershipPage(membershipPage + 1)"
          >
            Berikutnya
          </button>
        </div>
      </div>
    </section>

    <!-- Plans tab -->
    <section
      v-else
      class="rounded-2xl border border-black/5 bg-white shadow-sm"
    >
      <div class="flex flex-col gap-3 border-b border-black/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="relative w-full sm:max-w-xs">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forge-slate" />
          <input
            v-model="planSearch"
            type="search"
            placeholder="Cari paket..."
            class="w-full rounded-xl border border-black/10 bg-white py-2.5 pl-9 pr-3.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
          />
        </div>
        <select
          v-model="planStatusFilter"
          class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
        >
          <option value="">Semua status</option>
          <option v-for="option in planStatusOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[760px] text-left text-sm">
          <thead class="bg-forge-light/60 text-[11px] uppercase tracking-wide text-forge-slate">
            <tr>
              <th class="px-4 py-3 font-semibold">Paket</th>
              <th class="px-4 py-3 font-semibold">Durasi</th>
              <th class="px-4 py-3 font-semibold">Harga</th>
              <th class="px-4 py-3 font-semibold">Fasilitas</th>
              <th class="px-4 py-3 font-semibold">Status</th>
              <th class="px-4 py-3 text-right font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/5">
            <tr v-if="planLoading">
              <td colspan="6" class="px-4 py-10 text-center text-sm text-forge-slate">
                Memuat paket...
              </td>
            </tr>
            <template v-else-if="plans.length === 0">
              <tr>
                <td colspan="6" class="px-4 py-10 text-center text-sm text-forge-slate">
                  Belum ada paket yang cocok dengan filter.
                </td>
              </tr>
            </template>
            <template v-else>
              <tr v-for="plan in plans" :key="plan.id" class="align-middle">
                <td class="px-4 py-3">
                  <p class="font-semibold text-forge-black">{{ plan.name }}</p>
                  <p class="text-xs text-forge-slate">{{ plan.description ?? '—' }}</p>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ formatDuration(plan.duration, plan.durationUnit) }}
                </td>
                <td class="px-4 py-3 text-xs font-semibold text-forge-black">
                  {{ formatCurrency(plan.price) }}
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  <p v-if="plan.sessionsLimit">{{ plan.sessionsLimit }} sesi</p>
                  <p v-else>Tanpa batas sesi</p>
                  <p v-if="plan.freezeEligible">Bisa freeze</p>
                </td>
                <td class="px-4 py-3">
                  <span
                    class="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    :class="planStatusClass(plan.status)"
                  >
                    {{ plan.status === 'active' ? 'Aktif' : 'Nonaktif' }}
                  </span>
                </td>
                <td class="px-4 py-3">
                  <div v-if="isManager" class="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      class="rounded-lg border border-black/10 p-2 text-forge-slate transition hover:bg-black/5"
                      aria-label="Edit paket"
                      @click="openEditPlan(plan)"
                    >
                      <Pencil class="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      class="rounded-lg border border-black/10 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-black/5"
                      :class="plan.status === 'active' ? 'text-red-600' : 'text-forge-success'"
                      @click="togglePlanStatus(plan)"
                    >
                      {{ plan.status === 'active' ? 'Nonaktifkan' : 'Aktifkan' }}
                    </button>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between">
        <p>Menampilkan {{ plans.length }} dari {{ planTotal }} paket</p>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="rounded-lg border border-black/10 px-3 py-1.5 font-semibold hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="planPage <= 1"
            @click="goToPlanPage(planPage - 1)"
          >
            Sebelumnya
          </button>
          <span class="px-1 font-semibold text-forge-black">{{ planPage }} / {{ planTotalPages }}</span>
          <button
            type="button"
            class="rounded-lg border border-black/10 px-3 py-1.5 font-semibold hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="planPage >= planTotalPages"
            @click="goToPlanPage(planPage + 1)"
          >
            Berikutnya
          </button>
        </div>
      </div>
    </section>

    <!-- Membership modal -->
    <div
      v-if="showMembershipForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="closeMembershipForm"
    >
      <div class="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">
              {{ membershipMode === 'renew' ? 'Perpanjang membership' : 'Membership baru' }}
            </h2>
            <p class="mt-1 text-sm text-forge-slate">
              {{
                membershipMode === 'renew'
                  ? 'Perpanjangan membuat record baru; riwayat lama tetap tersimpan.'
                  : 'Membership baru dibuat dengan status pending sampai pembayaran dikonfirmasi.'
              }}
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup form"
            @click="closeMembershipForm"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="mt-5 space-y-4" @submit.prevent="submitMembership">
          <div v-if="membershipMode === 'create'">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ms-member">
              Member
            </label>
            <select
              id="ms-member"
              v-model="membershipForm.memberId"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Pilih member</option>
              <option v-for="member in selectableMembers" :key="member.id" :value="member.id">
                {{ member.fullName }} — {{ member.memberCode }}
              </option>
            </select>
          </div>
          <div v-else class="rounded-xl bg-forge-light px-3.5 py-2.5 text-sm text-forge-slate">
            Member: <span class="font-semibold text-forge-black">{{ renewingMembership?.memberName }}</span>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ms-plan">
              Paket
            </label>
            <select
              id="ms-plan"
              v-model="membershipForm.planId"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option value="">Pilih paket</option>
              <option v-for="plan in activePlans" :key="plan.id" :value="plan.id">
                {{ plan.name }} — {{ formatCurrency(plan.price) }} /
                {{ formatDuration(plan.duration, plan.durationUnit) }}
              </option>
            </select>
            <p v-if="selectedPlan" class="mt-1.5 text-xs text-forge-slate">
              Durasi {{ formatDuration(selectedPlan.duration, selectedPlan.durationUnit) }}.
              Tanggal selesai dihitung otomatis.
            </p>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ms-start">
              Tanggal mulai
            </label>
            <input
              id="ms-start"
              v-model="membershipForm.startDate"
              type="date"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
            <p v-if="membershipMode === 'renew'" class="mt-1.5 text-xs text-forge-slate">
              Kosongkan untuk otomatis mulai setelah membership saat ini berakhir.
            </p>
          </div>

          <div v-if="membershipMode === 'create'">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="ms-notes">
              Catatan (opsional)
            </label>
            <textarea
              id="ms-notes"
              v-model="membershipForm.notes"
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
              {{ saving ? 'Menyimpan...' : 'Simpan' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-forge-slate hover:bg-black/5"
              @click="closeMembershipForm"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Plan modal -->
    <div
      v-if="showPlanForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="closePlanForm"
    >
      <div class="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">
              {{ editingPlanId ? 'Edit paket' : 'Paket baru' }}
            </h2>
            <p class="mt-1 text-sm text-forge-slate">
              Perubahan paket tidak mengubah riwayat membership yang sudah ada.
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg p-2 text-forge-slate hover:bg-black/5"
            aria-label="Tutup form"
            @click="closePlanForm"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="mt-5 grid gap-4 sm:grid-cols-2" @submit.prevent="submitPlan">
          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="plan-name">
              Nama paket
            </label>
            <input
              id="plan-name"
              v-model="planForm.name"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="Monthly / Quarterly"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="plan-duration">
              Durasi
            </label>
            <input
              id="plan-duration"
              v-model="planForm.duration"
              type="number"
              min="1"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="plan-unit">
              Satuan durasi
            </label>
            <select
              id="plan-unit"
              v-model="planForm.durationUnit"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option v-for="option in durationUnitOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="plan-price">
              Harga (IDR)
            </label>
            <input
              id="plan-price"
              v-model="planForm.price"
              type="number"
              min="0"
              step="1000"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="300000"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="plan-status">
              Status
            </label>
            <select
              id="plan-status"
              v-model="planForm.status"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
            >
              <option v-for="option in planStatusOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="plan-sessions">
              Batas sesi (opsional)
            </label>
            <input
              id="plan-sessions"
              v-model="planForm.sessionsLimit"
              type="number"
              min="1"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="Kosongkan jika tanpa batas"
            />
          </div>

          <div class="flex items-center gap-2 sm:col-span-2">
            <input
              id="plan-freeze"
              v-model="planForm.freezeEligible"
              type="checkbox"
              class="h-4 w-4 rounded border-black/20 text-forge-teal focus:ring-forge-teal"
            />
            <label class="text-sm text-forge-black" for="plan-freeze">
              Paket dapat di-freeze
            </label>
          </div>

          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="plan-desc">
              Deskripsi
            </label>
            <textarea
              id="plan-desc"
              v-model="planForm.description"
              rows="2"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>

          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="plan-benefits">
              Benefit
            </label>
            <textarea
              id="plan-benefits"
              v-model="planForm.benefits"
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
              {{ saving ? 'Menyimpan...' : 'Simpan paket' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-forge-slate hover:bg-black/5"
              @click="closePlanForm"
            >
              Batal
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
