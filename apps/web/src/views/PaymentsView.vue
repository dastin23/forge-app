<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Plus, Search, Wallet, X } from 'lucide-vue-next'
import { PaymentMethod, PaymentStatus, Role } from '@forge/shared'
import type {
  ApiResponse,
  MembershipSummary,
  Paginated,
  PaymentStatus as PaymentStatusType,
  PaymentSummary,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatCurrency, formatDate, todayInput } from '@/services/format'
import { useAuthStore } from '@/stores/auth'

interface PaymentForm {
  membershipId: string
  amount: string
  method: PaymentMethod
  status: PaymentStatus
  paidAt: string
  referenceNumber: string
  notes: string
}

const auth = useAuthStore()
const isManager = computed(
  () => auth.role === Role.Owner || auth.role === Role.Admin,
)

const payments = ref<PaymentSummary[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const search = ref('')
const statusFilter = ref<PaymentStatusType | ''>('')
const methodFilter = ref<PaymentMethod | ''>('')
const fromDate = ref('')
const toDate = ref('')

const loading = ref(false)
const saving = ref(false)
const error = ref('')
const notice = ref('')

const membershipOptions = ref<MembershipSummary[]>([])
const showForm = ref(false)
const form = ref<PaymentForm>(emptyForm())

const statusOptions: Array<{ value: PaymentStatusType; label: string }> = [
  { value: PaymentStatus.Paid, label: 'Lunas' },
  { value: PaymentStatus.Pending, label: 'Pending' },
  { value: PaymentStatus.Failed, label: 'Gagal' },
  { value: PaymentStatus.Refunded, label: 'Refund' },
]

const methodOptions: Array<{ value: PaymentMethod; label: string }> = [
  { value: PaymentMethod.Cash, label: 'Cash' },
  { value: PaymentMethod.Transfer, label: 'Transfer' },
  { value: PaymentMethod.Gateway, label: 'Gateway' },
  { value: PaymentMethod.Other, label: 'Lainnya' },
]

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
const rangeStart = computed(() => (total.value === 0 ? 0 : (page.value - 1) * pageSize.value + 1))
const rangeEnd = computed(() => Math.min(page.value * pageSize.value, total.value))

const selectedMembership = computed(() =>
  membershipOptions.value.find((item) => item.id === form.value.membershipId),
)

function emptyForm(): PaymentForm {
  return {
    membershipId: '',
    amount: '',
    method: PaymentMethod.Cash,
    status: PaymentStatus.Paid,
    paidAt: todayInput(),
    referenceNumber: '',
    notes: '',
  }
}

async function fetchPayments(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<Paginated<PaymentSummary>>>('/payments', {
      params: {
        page: page.value,
        pageSize: pageSize.value,
        search: search.value.trim() || undefined,
        status: statusFilter.value || undefined,
        method: methodFilter.value || undefined,
        from: fromDate.value || undefined,
        to: toDate.value || undefined,
      },
    })
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat pembayaran.')
    }
    payments.value = data.data.items
    total.value = data.data.total
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat pembayaran.')
  } finally {
    loading.value = false
  }
}

async function fetchMembershipOptions(): Promise<void> {
  if (!isManager.value) return
  try {
    const { data } = await api.get<ApiResponse<Paginated<MembershipSummary>>>('/membership', {
      params: { page: 1, pageSize: 100 },
    })
    membershipOptions.value = (data.data?.items ?? []).filter(
      (item) => item.status === 'pending' || item.status === 'active',
    )
  } catch {
    membershipOptions.value = []
  }
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void fetchPayments()
  }, 350)
})

watch([statusFilter, methodFilter, fromDate, toDate], () => {
  page.value = 1
  void fetchPayments()
})

onMounted(() => {
  void fetchPayments()
  void fetchMembershipOptions()
})

function goToPage(next: number): void {
  if (next < 1 || next > totalPages.value || next === page.value) return
  page.value = next
  void fetchPayments()
}

function openForm(): void {
  error.value = ''
  notice.value = ''
  form.value = emptyForm()
  showForm.value = true
  void fetchMembershipOptions()
}

function closeForm(): void {
  showForm.value = false
}

function onMembershipChange(): void {
  const membership = selectedMembership.value
  if (membership) {
    form.value.amount = membership.planPrice
  }
}

async function submitPayment(): Promise<void> {
  if (saving.value) return
  if (!form.value.membershipId) {
    error.value = 'Membership wajib dipilih.'
    return
  }

  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const payload: Record<string, unknown> = {
      membershipId: form.value.membershipId,
      amount: Number(form.value.amount),
      method: form.value.method,
      status: form.value.status,
    }
    if (form.value.paidAt) payload.paidAt = form.value.paidAt
    if (form.value.referenceNumber.trim()) {
      payload.referenceNumber = form.value.referenceNumber.trim()
    }
    if (form.value.notes.trim()) payload.notes = form.value.notes.trim()

    const { data } = await api.post<ApiResponse<PaymentSummary>>('/payments', payload)
    if (!data.success) throw new Error(data.error ?? 'Gagal mencatat pembayaran.')
    notice.value = `Pembayaran ${data.data?.invoiceNumber ?? ''} berhasil dicatat.`
    showForm.value = false
    form.value = emptyForm()
    await fetchPayments()
    await fetchMembershipOptions()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mencatat pembayaran.')
  } finally {
    saving.value = false
  }
}

async function changeStatus(payment: PaymentSummary, event: Event): Promise<void> {
  const select = event.target as HTMLSelectElement
  const nextStatus = select.value as PaymentStatusType
  if (nextStatus === payment.status) return

  if (
    nextStatus === PaymentStatus.Refunded &&
    !window.confirm(`Tandai ${payment.invoiceNumber} sebagai refund?`)
  ) {
    select.value = payment.status
    return
  }

  error.value = ''
  notice.value = ''
  try {
    const { data } = await api.patch<ApiResponse<PaymentSummary>>(
      `/payments/${payment.id}/status`,
      { status: nextStatus },
    )
    if (!data.success) throw new Error(data.error ?? 'Gagal mengubah status pembayaran.')
    notice.value = `Status ${payment.invoiceNumber} berhasil diperbarui.`
    await fetchPayments()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal mengubah status pembayaran.')
    select.value = payment.status
  }
}

function statusLabel(status: PaymentStatusType): string {
  return statusOptions.find((option) => option.value === status)?.label ?? status
}

function statusClass(status: PaymentStatusType): string {
  if (status === PaymentStatus.Paid) return 'bg-forge-success/10 text-forge-success'
  if (status === PaymentStatus.Pending) return 'bg-amber-100 text-amber-700'
  if (status === PaymentStatus.Refunded) return 'bg-sky-100 text-sky-700'
  return 'bg-red-50 text-red-600'
}

function methodLabel(method: PaymentMethod): string {
  return methodOptions.find((option) => option.value === method)?.label ?? method
}
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">
          Keuangan
        </p>
        <h1 class="mt-1 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
          Payments
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          Catat transaksi, konfirmasi pembayaran, dan pantau riwayat.
        </p>
      </div>
      <button
        v-if="isManager"
        type="button"
        class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90"
        @click="openForm"
      >
        <Plus class="h-4 w-4" />
        Catat pembayaran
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
      <div class="grid gap-3 border-b border-black/5 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div class="relative sm:col-span-2 lg:col-span-2">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forge-slate" />
          <input
            v-model="search"
            type="search"
            placeholder="Cari invoice, referensi, member..."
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
        <select
          v-model="methodFilter"
          class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
        >
          <option value="">Semua metode</option>
          <option v-for="option in methodOptions" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
        <div class="flex min-w-0 items-center gap-2 sm:col-span-2 lg:col-span-2">
          <input
            v-model="fromDate"
            type="date"
            class="min-w-0 flex-1 rounded-xl border border-black/10 bg-white px-2 py-2.5 text-xs text-forge-black outline-none focus:border-forge-teal"
            aria-label="Dari tanggal"
          />
          <input
            v-model="toDate"
            type="date"
            class="min-w-0 flex-1 rounded-xl border border-black/10 bg-white px-2 py-2.5 text-xs text-forge-black outline-none focus:border-forge-teal"
            aria-label="Sampai tanggal"
          />
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[980px] text-left text-sm">
          <thead class="bg-forge-light/60 text-[11px] uppercase tracking-wide text-forge-slate">
            <tr>
              <th class="px-4 py-3 font-semibold">Invoice</th>
              <th class="px-4 py-3 font-semibold">Member</th>
              <th class="px-4 py-3 font-semibold">Paket</th>
              <th class="px-4 py-3 font-semibold">Nominal</th>
              <th class="px-4 py-3 font-semibold">Metode</th>
              <th class="px-4 py-3 font-semibold">Status</th>
              <th class="px-4 py-3 font-semibold">Tanggal</th>
              <th class="px-4 py-3 font-semibold">Dicatat oleh</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/5">
            <tr v-if="loading">
              <td colspan="8" class="px-4 py-10 text-center text-sm text-forge-slate">
                Memuat pembayaran...
              </td>
            </tr>
            <tr v-else-if="payments.length === 0">
              <td colspan="8" class="px-4 py-10 text-center text-sm text-forge-slate">
                Belum ada pembayaran yang cocok dengan filter.
              </td>
            </tr>
            <template v-else>
              <tr v-for="payment in payments" :key="payment.id" class="align-middle">
                <td class="px-4 py-3 text-xs font-semibold text-forge-black">
                  {{ payment.invoiceNumber }}
                  <p v-if="payment.referenceNumber" class="font-normal text-forge-slate">
                    {{ payment.referenceNumber }}
                  </p>
                </td>
                <td class="px-4 py-3">
                  <p class="font-semibold text-forge-black">{{ payment.memberName }}</p>
                  <p class="text-xs text-forge-slate">{{ payment.memberCode }}</p>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">{{ payment.planName }}</td>
                <td class="px-4 py-3 text-xs font-semibold text-forge-black">
                  {{ formatCurrency(payment.amount) }}
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ methodLabel(payment.method) }}
                </td>
                <td class="px-4 py-3">
                  <select
                    v-if="isManager"
                    :value="payment.status"
                    class="rounded-full px-2.5 py-1 text-[11px] font-semibold outline-none disabled:cursor-not-allowed"
                    :class="statusClass(payment.status)"
                    @change="changeStatus(payment, $event)"
                  >
                    <option v-for="option in statusOptions" :key="option.value" :value="option.value">
                      {{ option.label }}
                    </option>
                  </select>
                  <span
                    v-else
                    class="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    :class="statusClass(payment.status)"
                  >
                    {{ statusLabel(payment.status) }}
                  </span>
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ formatDate(payment.paidAt ?? payment.createdAt) }}
                </td>
                <td class="px-4 py-3 text-xs text-forge-slate">
                  {{ payment.recordedBy?.name ?? '—' }}
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between">
        <p>Menampilkan {{ rangeStart }}–{{ rangeEnd }} dari {{ total }} transaksi</p>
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

    <!-- Record payment modal -->
    <div
      v-if="showForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="closeForm"
    >
      <div class="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="flex items-center gap-2 font-heading text-lg font-bold text-forge-black">
              <Wallet class="h-4 w-4 text-forge-teal" />
              Catat pembayaran
            </h2>
            <p class="mt-1 text-sm text-forge-slate">
              Pembayaran lunas akan mengaktifkan membership yang masih pending.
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

        <form class="mt-5 space-y-4" @submit.prevent="submitPayment">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pay-membership">
              Membership
            </label>
            <select
              id="pay-membership"
              v-model="form.membershipId"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
              @change="onMembershipChange"
            >
              <option value="">Pilih membership</option>
              <option
                v-for="membership in membershipOptions"
                :key="membership.id"
                :value="membership.id"
              >
                {{ membership.memberName }} — {{ membership.planName }} ({{ membership.status }})
              </option>
            </select>
            <p v-if="selectedMembership" class="mt-1.5 text-xs text-forge-slate">
              Periode: {{ formatDate(selectedMembership.startDate) }} —
              {{ formatDate(selectedMembership.endDate) }}
            </p>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pay-amount">
                Nominal (IDR)
              </label>
              <input
                id="pay-amount"
                v-model="form.amount"
                type="number"
                min="1"
                step="1000"
                required
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>

            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pay-method">
                Metode
              </label>
              <select
                id="pay-method"
                v-model="form.method"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
              >
                <option v-for="option in methodOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </div>

            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pay-status">
                Status
              </label>
              <select
                id="pay-status"
                v-model="form.status"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
              >
                <option v-for="option in statusOptions" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </div>

            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pay-date">
                Tanggal bayar
              </label>
              <input
                id="pay-date"
                v-model="form.paidAt"
                type="date"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pay-ref">
              Nomor referensi (opsional)
            </label>
            <input
              id="pay-ref"
              v-model="form.referenceNumber"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="No. transfer / gateway"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="pay-notes">
              Catatan (opsional)
            </label>
            <textarea
              id="pay-notes"
              v-model="form.notes"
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
              {{ saving ? 'Menyimpan...' : 'Simpan pembayaran' }}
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
