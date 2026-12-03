<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  Pencil,
  Plus,
  Ruler,
  Scale,
  X,
} from 'lucide-vue-next'
import { Role } from '@forge/shared'
import type {
  ApiResponse,
  BodyMetricListResult,
  BodyMetricSummary,
  BodyMetricTrendResult,
  MemberSummary,
  Paginated,
  UpdateBodyMetricInput,
} from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatDate, todayInput } from '@/services/format'
import { useAuthStore } from '@/stores/auth'

interface BodyMetricForm {
  measuredAt: string
  weightKg: string
  heightCm: string
  waistCm: string
  chestCm: string
  armsCm: string
  thighCm: string
  bodyFatPercent: string
  notes: string
}

const auth = useAuthStore()
const route = useRoute()
const isMember = computed(() => auth.role === Role.Member)
const canWrite = computed(
  () => auth.role === Role.Owner || auth.role === Role.Admin || auth.role === Role.Trainer,
)

const members = ref<MemberSummary[]>([])
const selectedMemberId = ref('')
const result = ref<BodyMetricListResult | null>(null)
const trend = ref<BodyMetricTrendResult | null>(null)
const page = ref(1)
const pageSize = ref(20)
const loading = ref(false)
const error = ref('')
const notice = ref('')

const showForm = ref(false)
const editingId = ref('')
const saving = ref(false)
const formError = ref('')
const form = ref<BodyMetricForm>(emptyForm())

const totalPages = computed(() => Math.max(1, Math.ceil((result.value?.total ?? 0) / pageSize.value)))
const rangeStart = computed(() =>
  result.value?.total ? (page.value - 1) * pageSize.value + 1 : 0,
)
const rangeEnd = computed(() =>
  Math.min(page.value * pageSize.value, result.value?.total ?? 0),
)

const latest = computed(() => trend.value?.latest ?? null)
const previous = computed(() => trend.value?.previous ?? null)

const weightChange = computed<number | null>(() => {
  if (!latest.value || !previous.value) return null
  return round(Number(latest.value.weightKg) - Number(previous.value.weightKg))
})

const bodyFatChange = computed<number | null>(() => {
  if (!latest.value?.bodyFatPercent || !previous.value?.bodyFatPercent) return null
  return round(Number(latest.value.bodyFatPercent) - Number(previous.value.bodyFatPercent))
})

const chartPoints = computed(() => {
  const points = trend.value?.points ?? []
  if (points.length < 2) return null

  const values = points.map((point) => Number(point.weightKg))
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1
  const chartWidth = 300
  const chartHeight = 90
  const paddingX = 10
  const paddingY = 12

  const coordinates = values.map((value, index) => {
    const x = paddingX + (index / (values.length - 1)) * (chartWidth - paddingX * 2)
    const y =
      chartHeight -
      paddingY -
      ((value - min) / range) * (chartHeight - paddingY * 2)
    return { x, y, value, measuredAt: points[index]!.measuredAt }
  })

  return {
    polyline: coordinates.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' '),
    coordinates,
    min,
    max,
    first: points[0]!,
    last: points[points.length - 1]!,
  }
})

function round(value: number, digits = 1): number {
  if (!Number.isFinite(value)) return 0
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function formatMeasure(value: string | null | undefined, unit: string): string {
  if (value === null || value === undefined || value === '') return '—'
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return '—'
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(numeric)} ${unit}`
}

function changeLabel(value: number | null, unit: string): string {
  if (value === null) return 'Belum ada pembanding'
  const sign = value > 0 ? '+' : ''
  return `${sign}${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value)} ${unit}`
}

function changeIcon(value: number | null) {
  if (value === null || value === 0) return Minus
  return value > 0 ? ArrowUpRight : ArrowDownRight
}

function changeClass(value: number | null): string {
  if (value === null || value === 0) return 'text-forge-slate'
  return value > 0 ? 'text-amber-600' : 'text-sky-600'
}

function emptyForm(): BodyMetricForm {
  return {
    measuredAt: todayInput(),
    weightKg: '',
    heightCm: '',
    waistCm: '',
    chestCm: '',
    armsCm: '',
    thighCm: '',
    bodyFatPercent: '',
    notes: '',
  }
}

function parseOptional(value: string): number | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const numeric = Number(trimmed)
  return Number.isFinite(numeric) ? numeric : undefined
}

async function fetchMembers(): Promise<void> {
  if (isMember.value) return
  try {
    const { data } = await api.get<ApiResponse<Paginated<MemberSummary>>>('/members', {
      params: { page: 1, pageSize: 100 },
    })
    members.value = data.data?.items ?? []
    const queryMemberId = typeof route.query.memberId === 'string' ? route.query.memberId : ''
    if (queryMemberId && members.value.some((member) => member.id === queryMemberId)) {
      selectedMemberId.value = queryMemberId
    } else if (!selectedMemberId.value && members.value.length > 0) {
      selectedMemberId.value = members.value[0]!.id
    }
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat daftar member.')
  }
}

async function fetchData(): Promise<void> {
  if (!isMember.value && !selectedMemberId.value) return
  loading.value = true
  error.value = ''
  try {
    const memberParam = isMember.value ? undefined : selectedMemberId.value
    const [listResponse, trendResponse] = await Promise.all([
      api.get<ApiResponse<BodyMetricListResult>>('/body-metrics', {
        params: {
          page: page.value,
          pageSize: pageSize.value,
          memberId: memberParam,
        },
      }),
      api.get<ApiResponse<BodyMetricTrendResult>>('/body-metrics/trend', {
        params: { memberId: memberParam, limit: 24 },
      }),
    ])

    if (!listResponse.data.success || !listResponse.data.data) {
      throw new Error(listResponse.data.error ?? 'Gagal memuat body metrics.')
    }
    if (!trendResponse.data.success || !trendResponse.data.data) {
      throw new Error(trendResponse.data.error ?? 'Gagal memuat tren body metrics.')
    }

    result.value = listResponse.data.data
    trend.value = trendResponse.data.data
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat body metrics.')
  } finally {
    loading.value = false
  }
}

function goToPage(next: number): void {
  if (next < 1 || next > totalPages.value || next === page.value) return
  page.value = next
  void fetchData()
}

function openCreate(): void {
  error.value = ''
  notice.value = ''
  formError.value = ''
  editingId.value = ''
  form.value = {
    ...emptyForm(),
    heightCm: latest.value?.heightCm ?? '',
  }
  showForm.value = true
}

function openEdit(metric: BodyMetricSummary): void {
  error.value = ''
  notice.value = ''
  formError.value = ''
  editingId.value = metric.id
  form.value = {
    measuredAt: metric.measuredAt,
    weightKg: metric.weightKg,
    heightCm: metric.heightCm,
    waistCm: metric.waistCm ?? '',
    chestCm: metric.chestCm ?? '',
    armsCm: metric.armsCm ?? '',
    thighCm: metric.thighCm ?? '',
    bodyFatPercent: metric.bodyFatPercent ?? '',
    notes: metric.notes ?? '',
  }
  showForm.value = true
}

function closeForm(): void {
  showForm.value = false
}

function validateForm(): { weightKg: number; heightCm: number } | null {
  if (!form.value.measuredAt) {
    formError.value = 'Tanggal pengukuran wajib diisi.'
    return null
  }
  const weightKg = Number(form.value.weightKg)
  const heightCm = Number(form.value.heightCm)
  if (!Number.isFinite(weightKg) || weightKg < 1 || weightKg > 500) {
    formError.value = 'Berat badan harus antara 1–500 kg.'
    return null
  }
  if (!Number.isFinite(heightCm) || heightCm < 30 || heightCm > 300) {
    formError.value = 'Tinggi badan harus antara 30–300 cm.'
    return null
  }
  return { weightKg, heightCm }
}

async function submitForm(): Promise<void> {
  if (saving.value) return
  formError.value = ''
  const base = validateForm()
  if (!base) return

  const waistCm = parseOptional(form.value.waistCm)
  const chestCm = parseOptional(form.value.chestCm)
  const armsCm = parseOptional(form.value.armsCm)
  const thighCm = parseOptional(form.value.thighCm)
  const bodyFatPercent = parseOptional(form.value.bodyFatPercent)

  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    if (editingId.value) {
      const payload: UpdateBodyMetricInput = {
        measuredAt: form.value.measuredAt,
        weightKg: base.weightKg,
        heightCm: base.heightCm,
        waistCm: waistCm ?? null,
        chestCm: chestCm ?? null,
        armsCm: armsCm ?? null,
        thighCm: thighCm ?? null,
        bodyFatPercent: bodyFatPercent ?? null,
        notes: form.value.notes.trim(),
      }
      const { data } = await api.patch<ApiResponse<BodyMetricSummary>>(
        `/body-metrics/${editingId.value}`,
        payload,
      )
      if (!data.success) throw new Error(data.error ?? 'Gagal memperbarui body metric.')
      notice.value = 'Body metric berhasil diperbarui.'
    } else {
      if (!selectedMemberId.value) {
        formError.value = 'Pilih member terlebih dahulu.'
        return
      }
      const payload: Record<string, unknown> = {
        memberId: selectedMemberId.value,
        measuredAt: form.value.measuredAt,
        weightKg: base.weightKg,
        heightCm: base.heightCm,
      }
      if (waistCm !== undefined) payload.waistCm = waistCm
      if (chestCm !== undefined) payload.chestCm = chestCm
      if (armsCm !== undefined) payload.armsCm = armsCm
      if (thighCm !== undefined) payload.thighCm = thighCm
      if (bodyFatPercent !== undefined) payload.bodyFatPercent = bodyFatPercent
      if (form.value.notes.trim()) payload.notes = form.value.notes.trim()

      const { data } = await api.post<ApiResponse<BodyMetricSummary>>('/body-metrics', payload)
      if (!data.success) throw new Error(data.error ?? 'Gagal menyimpan body metric.')
      notice.value = 'Body metric berhasil dicatat.'
      page.value = 1
    }

    showForm.value = false
    await fetchData()
  } catch (caught) {
    formError.value = getApiErrorMessage(caught, 'Gagal menyimpan body metric.')
  } finally {
    saving.value = false
  }
}

watch(selectedMemberId, () => {
  page.value = 1
  void fetchData()
})

onMounted(async () => {
  if (isMember.value) {
    await fetchData()
  } else {
    await fetchMembers()
  }
})
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">
          Body Metrics
        </p>
        <h1 class="mt-1 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
          {{ isMember ? 'Metrik Tubuh Saya' : 'Metrik Tubuh Member' }}
        </h1>
        <p class="mt-1 text-sm text-forge-slate">
          Catat berat, tinggi, lingkar tubuh, dan body fat. Data hanya untuk pemantauan tren,
          bukan diagnosis kesehatan.
        </p>
      </div>

      <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
        <select
          v-if="!isMember"
          v-model="selectedMemberId"
          class="rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none focus:border-forge-teal"
        >
          <option value="">Pilih member</option>
          <option v-for="member in members" :key="member.id" :value="member.id">
            {{ member.fullName }} — {{ member.memberCode }}
          </option>
        </select>
        <button
          v-if="canWrite"
          type="button"
          :disabled="!selectedMemberId"
          class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-40"
          @click="openCreate"
        >
          <Plus class="h-4 w-4" />
          Catat pengukuran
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

    <div
      v-if="!isMember && members.length === 0"
      class="rounded-2xl border border-black/5 bg-white px-4 py-12 text-center text-sm text-forge-slate shadow-sm"
    >
      Belum ada member yang dapat dilihat.
    </div>

    <div
      v-else-if="!isMember && !selectedMemberId"
      class="rounded-2xl border border-black/5 bg-white px-4 py-12 text-center text-sm text-forge-slate shadow-sm"
    >
      Pilih member untuk melihat metrik tubuh.
    </div>

    <div
      v-else-if="loading && !result"
      class="rounded-2xl border border-black/5 bg-white px-4 py-12 text-center text-sm text-forge-slate shadow-sm"
    >
      Memuat body metrics...
    </div>

    <template v-else-if="result">
      <div
        class="flex flex-col gap-2 rounded-2xl border border-black/5 bg-white px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between"
      >
        <div class="flex items-center gap-2 text-sm text-forge-black">
          <Ruler class="h-4 w-4 text-forge-slate" />
          <span class="font-semibold">{{ result.member.fullName }}</span>
          <span class="text-forge-slate">· {{ result.member.memberCode }}</span>
        </div>
        <p class="text-xs text-forge-slate">
          {{ result.total }} pengukuran tercatat
          <span v-if="loading"> · memuat...</span>
        </p>
      </div>

      <section class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">
              Berat terakhir
            </p>
            <Scale class="h-4 w-4 text-forge-teal" />
          </div>
          <p class="mt-2 font-heading text-2xl font-bold text-forge-black">
            {{ formatMeasure(latest?.weightKg, 'kg') }}
          </p>
          <p class="mt-1 text-xs text-forge-slate">
            {{ latest ? formatDate(latest.measuredAt) : 'Belum ada data' }}
          </p>
        </div>

        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">
              Perubahan berat
            </p>
            <component :is="changeIcon(weightChange)" class="h-4 w-4" :class="changeClass(weightChange)" />
          </div>
          <p class="mt-2 font-heading text-2xl font-bold" :class="changeClass(weightChange)">
            {{ changeLabel(weightChange, 'kg') }}
          </p>
          <p class="mt-1 text-xs text-forge-slate">Dibanding pengukuran sebelumnya</p>
        </div>

        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">
              Body fat
            </p>
            <component :is="changeIcon(bodyFatChange)" class="h-4 w-4" :class="changeClass(bodyFatChange)" />
          </div>
          <p class="mt-2 font-heading text-2xl font-bold text-forge-black">
            {{ formatMeasure(latest?.bodyFatPercent, '%') }}
          </p>
          <p class="mt-1 text-xs text-forge-slate">
            {{ bodyFatChange === null ? 'Belum ada pembanding' : changeLabel(bodyFatChange, '%') }}
          </p>
        </div>

        <div class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-xs font-semibold uppercase tracking-wide text-forge-slate">
              Tinggi badan
            </p>
            <Ruler class="h-4 w-4 text-forge-slate" />
          </div>
          <p class="mt-2 font-heading text-2xl font-bold text-forge-black">
            {{ formatMeasure(latest?.heightCm, 'cm') }}
          </p>
          <p class="mt-1 text-xs text-forge-slate">Dari pengukuran terakhir</p>
        </div>
      </section>

      <section class="rounded-2xl border border-black/5 bg-white p-4 shadow-sm sm:p-5">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Tren berat badan</h2>
            <p class="mt-1 text-xs text-forge-slate">
              Hingga 24 pengukuran terakhir. Bukan penilaian kesehatan otomatis.
            </p>
          </div>
          <span v-if="chartPoints" class="text-xs text-forge-slate">
            {{ formatMeasure(String(chartPoints.min), 'kg') }} – {{ formatMeasure(String(chartPoints.max), 'kg') }}
          </span>
        </div>

        <p v-if="!chartPoints" class="mt-4 rounded-xl bg-forge-light p-4 text-sm text-forge-slate">
          Butuh minimal 2 pengukuran untuk menampilkan tren.
        </p>
        <template v-else>
          <svg viewBox="0 0 300 90" class="mt-4 h-40 w-full text-forge-teal" preserveAspectRatio="none">
            <polyline
              :points="chartPoints.polyline"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <circle
              v-for="point in chartPoints.coordinates"
              :key="point.measuredAt"
              :cx="point.x"
              :cy="point.y"
              r="2.5"
              fill="currentColor"
            />
          </svg>
          <div class="mt-1 flex items-center justify-between text-[11px] text-forge-slate">
            <span>{{ formatDate(chartPoints.first.measuredAt) }}</span>
            <span>{{ formatDate(chartPoints.last.measuredAt) }}</span>
          </div>
        </template>
      </section>

      <section class="rounded-2xl border border-black/5 bg-white shadow-sm">
        <div class="flex items-center justify-between border-b border-black/5 p-4 sm:p-5">
          <div>
            <h2 class="font-heading text-lg font-bold text-forge-black">Riwayat pengukuran</h2>
            <p class="mt-1 text-sm text-forge-slate">
              Satu pengukuran per tanggal. Data lama tetap tersimpan saat diperbarui.
            </p>
          </div>
          <span class="hidden text-xs text-forge-slate sm:block">{{ result.total }} data</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full min-w-[980px] text-left text-sm">
            <thead class="bg-forge-light/60 text-[11px] uppercase tracking-wide text-forge-slate">
              <tr>
                <th class="px-4 py-3 font-semibold">Tanggal</th>
                <th class="px-4 py-3 font-semibold">Berat</th>
                <th class="px-4 py-3 font-semibold">Tinggi</th>
                <th class="px-4 py-3 font-semibold">Pinggang</th>
                <th class="px-4 py-3 font-semibold">Dada</th>
                <th class="px-4 py-3 font-semibold">Lengan</th>
                <th class="px-4 py-3 font-semibold">Paha</th>
                <th class="px-4 py-3 font-semibold">Body fat</th>
                <th class="px-4 py-3 font-semibold">Dicatat oleh</th>
                <th v-if="canWrite" class="px-4 py-3 font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-black/5">
              <tr v-if="loading">
                <td :colspan="canWrite ? 10 : 9" class="px-4 py-10 text-center text-sm text-forge-slate">
                  Memuat pengukuran...
                </td>
              </tr>
              <tr v-else-if="result.items.length === 0">
                <td :colspan="canWrite ? 10 : 9" class="px-4 py-10 text-center text-sm text-forge-slate">
                  Belum ada pengukuran. Catat pengukuran pertama untuk mulai melihat tren.
                </td>
              </tr>
              <template v-else>
                <tr v-for="metric in result.items" :key="metric.id" class="align-middle">
                  <td class="px-4 py-3 text-xs font-semibold text-forge-black">
                    {{ formatDate(metric.measuredAt) }}
                    <p v-if="metric.notes" class="mt-0.5 max-w-[14rem] truncate font-normal text-forge-slate">
                      {{ metric.notes }}
                    </p>
                  </td>
                  <td class="px-4 py-3 text-xs font-semibold text-forge-black">
                    {{ formatMeasure(metric.weightKg, 'kg') }}
                  </td>
                  <td class="px-4 py-3 text-xs text-forge-slate">
                    {{ formatMeasure(metric.heightCm, 'cm') }}
                  </td>
                  <td class="px-4 py-3 text-xs text-forge-slate">
                    {{ formatMeasure(metric.waistCm, 'cm') }}
                  </td>
                  <td class="px-4 py-3 text-xs text-forge-slate">
                    {{ formatMeasure(metric.chestCm, 'cm') }}
                  </td>
                  <td class="px-4 py-3 text-xs text-forge-slate">
                    {{ formatMeasure(metric.armsCm, 'cm') }}
                  </td>
                  <td class="px-4 py-3 text-xs text-forge-slate">
                    {{ formatMeasure(metric.thighCm, 'cm') }}
                  </td>
                  <td class="px-4 py-3 text-xs text-forge-slate">
                    {{ formatMeasure(metric.bodyFatPercent, '%') }}
                  </td>
                  <td class="px-4 py-3 text-xs text-forge-slate">
                    {{ metric.recordedBy?.name ?? '—' }}
                  </td>
                  <td v-if="canWrite" class="px-4 py-3">
                    <button
                      type="button"
                      class="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-2.5 py-1.5 text-xs font-semibold text-forge-slate hover:bg-black/5"
                      @click="openEdit(metric)"
                    >
                      <Pencil class="h-3.5 w-3.5" />
                      Edit
                    </button>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>

        <div
          class="flex flex-col gap-3 border-t border-black/5 px-4 py-3 text-xs text-forge-slate sm:flex-row sm:items-center sm:justify-between"
        >
          <p>Menampilkan {{ rangeStart }}–{{ rangeEnd }} dari {{ result.total }} pengukuran</p>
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
    </template>

    <!-- Create / edit body metric modal -->
    <div
      v-if="showForm"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      @click.self="closeForm"
    >
      <div class="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl sm:p-6">
        <div class="flex items-start justify-between">
          <div>
            <h2 class="flex items-center gap-2 font-heading text-lg font-bold text-forge-black">
              <Ruler class="h-4 w-4 text-forge-teal" />
              {{ editingId ? 'Edit pengukuran' : 'Catat pengukuran' }}
            </h2>
            <p class="mt-1 text-sm text-forge-slate">
              Berat dan tinggi wajib. Lingkar tubuh dan body fat opsional.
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

        <form class="mt-5 space-y-4" @submit.prevent="submitForm">
          <div class="grid gap-4 sm:grid-cols-3">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="bm-date">
                Tanggal
              </label>
              <input
                id="bm-date"
                v-model="form.measuredAt"
                type="date"
                required
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="bm-weight">
                Berat (kg)
              </label>
              <input
                id="bm-weight"
                v-model="form.weightKg"
                type="number"
                min="1"
                max="500"
                step="0.1"
                required
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="bm-height">
                Tinggi (cm)
              </label>
              <input
                id="bm-height"
                v-model="form.heightCm"
                type="number"
                min="30"
                max="300"
                step="0.1"
                required
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
          </div>

          <div class="grid gap-4 sm:grid-cols-3">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="bm-waist">
                Pinggang (cm)
              </label>
              <input
                id="bm-waist"
                v-model="form.waistCm"
                type="number"
                min="1"
                max="300"
                step="0.1"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="bm-chest">
                Dada (cm)
              </label>
              <input
                id="bm-chest"
                v-model="form.chestCm"
                type="number"
                min="1"
                max="300"
                step="0.1"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="bm-arms">
                Lengan (cm)
              </label>
              <input
                id="bm-arms"
                v-model="form.armsCm"
                type="number"
                min="1"
                max="300"
                step="0.1"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="bm-thigh">
                Paha (cm)
              </label>
              <input
                id="bm-thigh"
                v-model="form.thighCm"
                type="number"
                min="1"
                max="300"
                step="0.1"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
            <div>
              <label class="mb-1.5 block text-sm font-medium text-forge-black" for="bm-fat">
                Body fat (%)
              </label>
              <input
                id="bm-fat"
                v-model="form.bodyFatPercent"
                type="number"
                min="1"
                max="75"
                step="0.1"
                class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-forge-black" for="bm-notes">
              Catatan (opsional)
            </label>
            <textarea
              id="bm-notes"
              v-model="form.notes"
              rows="2"
              maxlength="500"
              class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              placeholder="Misal: pengukuran pagi, sebelum makan"
            />
          </div>

          <p
            v-if="formError"
            class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {{ formError }}
          </p>

          <div class="flex items-center gap-3">
            <button
              type="submit"
              :disabled="saving"
              class="inline-flex items-center justify-center rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ saving ? 'Menyimpan...' : editingId ? 'Simpan perubahan' : 'Simpan pengukuran' }}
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
