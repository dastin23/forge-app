<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ArrowLeft, CreditCard, Dumbbell, Mail, Phone, UserCog } from 'lucide-vue-next'
import { MemberStatus, PaymentStatus, Role } from '@forge/shared'
import type {
  ApiResponse,
  MemberSummary,
  MembershipStatus,
  MembershipSummary,
  Paginated,
  PaymentSummary,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatCurrency, formatDate } from '@/services/format'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const route = useRoute()

const memberId = computed(() => String(route.params.id ?? ''))
const member = ref<MemberSummary | null>(null)
const memberships = ref<MembershipSummary[]>([])
const payments = ref<PaymentSummary[]>([])
const loading = ref(true)
const error = ref('')

const activeMembership = computed(() => {
  const active = memberships.value.find((item) => item.status === 'active')
  return active ?? member.value?.activeMembership ?? null
})

async function fetchMember(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<MemberSummary>>(`/members/${memberId.value}`)
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Member tidak ditemukan.')
    }
    member.value = data.data
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat detail member.')
    loading.value = false
    return
  }

  try {
    const { data } = await api.get<ApiResponse<Paginated<MembershipSummary>>>(
      '/membership',
      { params: { memberId: memberId.value, pageSize: 100 } },
    )
    memberships.value = data.data?.items ?? []
  } catch {
    memberships.value = []
  }

  if (auth.role !== Role.Trainer) {
    try {
      const { data } = await api.get<ApiResponse<Paginated<PaymentSummary>>>('/payments', {
        params: { memberId: memberId.value, pageSize: 100 },
      })
      payments.value = data.data?.items ?? []
    } catch {
      payments.value = []
    }
  }

  loading.value = false
}

onMounted(() => {
  void fetchMember()
})

function memberStatusClass(status: MemberStatus): string {
  if (status === MemberStatus.Active) return 'bg-forge-success/10 text-forge-success'
  if (status === MemberStatus.Suspended) return 'bg-amber-100 text-amber-700'
  if (status === MemberStatus.Archived) return 'bg-black/5 text-forge-slate'
  return 'bg-red-50 text-red-600'
}

function membershipStatusClass(status: MembershipStatus): string {
  if (status === 'active') return 'bg-forge-success/10 text-forge-success'
  if (status === 'pending') return 'bg-amber-100 text-amber-700'
  if (status === 'cancelled') return 'bg-red-50 text-red-600'
  if (status === 'frozen') return 'bg-sky-100 text-sky-700'
  return 'bg-black/5 text-forge-slate'
}

function paymentStatusClass(status: PaymentStatus): string {
  if (status === PaymentStatus.Paid) return 'bg-forge-success/10 text-forge-success'
  if (status === PaymentStatus.Pending) return 'bg-amber-100 text-amber-700'
  if (status === PaymentStatus.Refunded) return 'bg-sky-100 text-sky-700'
  return 'bg-red-50 text-red-600'
}

const paymentLabel: Record<string, string> = {
  paid: 'Lunas',
  pending: 'Pending',
  failed: 'Gagal',
  refunded: 'Refund',
}

const methodLabel: Record<string, string> = {
  cash: 'Cash',
  transfer: 'Transfer',
  gateway: 'Gateway',
  other: 'Lainnya',
}
</script>

<template>
  <div class="mx-auto w-full max-w-5xl space-y-6">
    <RouterLink
      :to="{ name: 'members' }"
      class="inline-flex items-center gap-2 text-sm font-semibold text-forge-slate hover:text-forge-black"
    >
      <ArrowLeft class="h-4 w-4" />
      Kembali ke daftar member
    </RouterLink>

    <p
      v-if="error"
      class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {{ error }}
    </p>

    <div v-if="loading" class="rounded-2xl border border-black/5 bg-white p-10 text-center text-sm text-forge-slate shadow-sm">
      Memuat detail member...
    </div>

    <template v-else-if="member">
      <section class="overflow-hidden rounded-2xl bg-forge-steel p-6 text-white sm:p-8">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div class="flex items-center gap-4">
            <div class="flex h-14 w-14 items-center justify-center rounded-2xl bg-forge-teal text-lg font-bold">
              {{ member.fullName.slice(0, 2).toUpperCase() }}
            </div>
            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-teal">
                {{ member.memberCode }}
              </p>
              <h1 class="mt-1 font-heading text-2xl font-bold sm:text-3xl">
                {{ member.fullName }}
              </h1>
              <p class="mt-1 text-sm text-white/60">
                Bergabung {{ formatDate(member.joinDate) }}
              </p>
            </div>
          </div>
          <span
            class="inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
            :class="memberStatusClass(member.status)"
          >
            {{ member.status }}
          </span>
        </div>

        <div class="mt-6 grid gap-3 sm:grid-cols-3">
          <div class="rounded-xl bg-white/5 p-3">
            <p class="text-[11px] uppercase tracking-wide text-white/50">Membership aktif</p>
            <p class="mt-1 text-sm font-semibold">
              {{ activeMembership?.planName ?? 'Belum ada' }}
            </p>
            <p v-if="activeMembership" class="text-xs text-white/50">
              s/d {{ formatDate(activeMembership.endDate) }}
            </p>
          </div>
          <div class="rounded-xl bg-white/5 p-3">
            <p class="text-[11px] uppercase tracking-wide text-white/50">Trainer</p>
            <p class="mt-1 text-sm font-semibold">
              {{ member.assignedTrainer?.name ?? 'Belum ditugaskan' }}
            </p>
          </div>
          <div class="rounded-xl bg-white/5 p-3">
            <p class="text-[11px] uppercase tracking-wide text-white/50">Total pembayaran</p>
            <p class="mt-1 text-sm font-semibold">
              {{ payments.length }} transaksi
            </p>
          </div>
        </div>
      </section>

      <section class="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm sm:p-6">
          <h2 class="flex items-center gap-2 font-heading text-lg font-bold text-forge-black">
            <UserCog class="h-4 w-4 text-forge-teal" />
            Profil member
          </h2>
          <dl class="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt class="text-xs uppercase tracking-wide text-forge-slate">Email</dt>
              <dd class="mt-0.5 flex items-center gap-1.5 text-forge-black">
                <Mail class="h-3.5 w-3.5 text-forge-slate" />
                {{ member.email ?? '—' }}
              </dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wide text-forge-slate">Telepon</dt>
              <dd class="mt-0.5 flex items-center gap-1.5 text-forge-black">
                <Phone class="h-3.5 w-3.5 text-forge-slate" />
                {{ member.phone }}
              </dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wide text-forge-slate">Gender</dt>
              <dd class="mt-0.5 text-forge-black">{{ member.gender ?? '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wide text-forge-slate">Tanggal lahir</dt>
              <dd class="mt-0.5 text-forge-black">{{ formatDate(member.birthDate) }}</dd>
            </div>
            <div class="sm:col-span-2">
              <dt class="text-xs uppercase tracking-wide text-forge-slate">Alamat</dt>
              <dd class="mt-0.5 text-forge-black">{{ member.address ?? '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wide text-forge-slate">Kontak darurat</dt>
              <dd class="mt-0.5 text-forge-black">{{ member.emergencyContact ?? '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wide text-forge-slate">Catatan</dt>
              <dd class="mt-0.5 text-forge-black">{{ member.notes ?? '—' }}</dd>
            </div>
          </dl>
        </div>

        <div class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm sm:p-6">
          <h2 class="flex items-center gap-2 font-heading text-lg font-bold text-forge-black">
            <CreditCard class="h-4 w-4 text-forge-teal" />
            Membership
          </h2>
          <div v-if="memberships.length === 0" class="mt-4 rounded-xl bg-forge-light p-4 text-sm text-forge-slate">
            Belum ada riwayat membership.
          </div>
          <ul v-else class="mt-4 space-y-3">
            <li
              v-for="item in memberships"
              :key="item.id"
              class="rounded-xl border border-black/5 p-3"
            >
              <div class="flex items-center justify-between gap-2">
                <p class="text-sm font-semibold text-forge-black">{{ item.planName }}</p>
                <span
                  class="rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase"
                  :class="membershipStatusClass(item.status)"
                >
                  {{ item.status }}
                </span>
              </div>
              <p class="mt-1 text-xs text-forge-slate">
                {{ formatDate(item.startDate) }} — {{ formatDate(item.endDate) }}
              </p>
              <p class="mt-1 text-xs text-forge-slate">
                {{ formatCurrency(item.planPrice) }}
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section
        v-if="auth.role !== Role.Trainer"
        class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm sm:p-6"
      >
        <h2 class="flex items-center gap-2 font-heading text-lg font-bold text-forge-black">
          <Dumbbell class="h-4 w-4 text-forge-teal" />
          Riwayat pembayaran
        </h2>
        <div v-if="payments.length === 0" class="mt-4 rounded-xl bg-forge-light p-4 text-sm text-forge-slate">
          Belum ada pembayaran tercatat.
        </div>
        <div v-else class="mt-4 overflow-x-auto">
          <table class="w-full min-w-[620px] text-left text-sm">
            <thead class="text-[11px] uppercase tracking-wide text-forge-slate">
              <tr>
                <th class="pb-2 font-semibold">Invoice</th>
                <th class="pb-2 font-semibold">Paket</th>
                <th class="pb-2 font-semibold">Nominal</th>
                <th class="pb-2 font-semibold">Metode</th>
                <th class="pb-2 font-semibold">Status</th>
                <th class="pb-2 font-semibold">Tanggal</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-black/5">
              <tr v-for="payment in payments" :key="payment.id">
                <td class="py-2 text-xs font-semibold text-forge-black">
                  {{ payment.invoiceNumber }}
                </td>
                <td class="py-2 text-xs text-forge-slate">{{ payment.planName }}</td>
                <td class="py-2 text-xs font-semibold text-forge-black">
                  {{ formatCurrency(payment.amount) }}
                </td>
                <td class="py-2 text-xs text-forge-slate">
                  {{ methodLabel[payment.method] ?? payment.method }}
                </td>
                <td class="py-2">
                  <span
                    class="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    :class="paymentStatusClass(payment.status)"
                  >
                    {{ paymentLabel[payment.status] ?? payment.status }}
                  </span>
                </td>
                <td class="py-2 text-xs text-forge-slate">
                  {{ formatDate(payment.paidAt ?? payment.createdAt) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
