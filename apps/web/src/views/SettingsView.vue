<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  AlertCircle,
  BellRing,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  QrCode,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-vue-next'
import type { ApiResponse, GymSettings, UpdateGymSettingsInput } from '@forge/shared'
import { api } from '@/services/api'
import { getApiErrorMessage } from '@/services/errors'
import { formatDate } from '@/services/format'

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Jakarta', label: 'Asia/Jakarta (WIB)' },
  { value: 'Asia/Makassar', label: 'Asia/Makassar (WITA)' },
  { value: 'Asia/Jayapura', label: 'Asia/Jayapura (WIT)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore' },
  { value: 'UTC', label: 'UTC' },
]

const REMINDER_PRESETS = [14, 7, 3, 2, 1, 0] as const

const ROLE_ROWS: Array<{
  feature: string
  owner: string
  admin: string
  trainer: string
  member: string
}> = [
  { feature: 'Dashboard', owner: 'Penuh', admin: 'Penuh', trainer: 'Terbatas', member: 'Pribadi' },
  { feature: 'Members', owner: 'Penuh', admin: 'Penuh', trainer: 'Ditugaskan', member: 'Sendiri' },
  { feature: 'Membership', owner: 'Penuh', admin: 'Penuh', trainer: 'Lihat', member: 'Lihat' },
  { feature: 'Payments', owner: 'Penuh', admin: 'Penuh', trainer: 'Tidak', member: 'Milik sendiri' },
  { feature: 'Workout & Progression', owner: 'Penuh', admin: 'Penuh', trainer: 'Ditugaskan', member: 'Milik sendiri' },
  { feature: 'Analytics', owner: 'Penuh', admin: 'Penuh', trainer: 'Ditugaskan', member: 'Pribadi' },
  { feature: 'User Management', owner: 'Penuh', admin: 'Terbatas', trainer: 'Tidak', member: 'Tidak' },
  { feature: 'Settings', owner: 'Penuh', admin: 'Terbatas', trainer: 'Tidak', member: 'Tidak' },
]

interface SettingsForm {
  gymName: string
  gymTagline: string
  gymAddress: string
  gymPhone: string
  gymEmail: string
  timezone: string
  reminderDaysInput: string
  attendanceQrTtlSeconds: number
}

function emptyForm(): SettingsForm {
  return {
    gymName: '',
    gymTagline: '',
    gymAddress: '',
    gymPhone: '',
    gymEmail: '',
    timezone: 'Asia/Jakarta',
    reminderDaysInput: '7,3,1,0',
    attendanceQrTtlSeconds: 300,
  }
}

function parseReminderInput(raw: string): number[] | null {
  const tokens = raw
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean)
  if (tokens.length === 0) return null
  const numbers = tokens.map(Number)
  if (numbers.some((value) => !Number.isInteger(value) || value < 0 || value > 90)) {
    return null
  }
  return Array.from(new Set(numbers)).sort((a, b) => b - a)
}

const form = ref<SettingsForm>(emptyForm())
const initial = ref<SettingsForm>(emptyForm())
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const notice = ref('')
const updatedAt = ref<string | null>(null)

const timezoneOptions = computed(() => {
  const options = [...TIMEZONE_OPTIONS]
  if (form.value.timezone && !options.some((option) => option.value === form.value.timezone)) {
    options.push({ value: form.value.timezone, label: form.value.timezone })
  }
  return options
})

const reminderPreview = computed(() => {
  const days = parseReminderInput(form.value.reminderDaysInput)
  if (!days) return 'Format tidak valid. Gunakan angka 0–90 dipisahkan koma.'
  return days.map((day) => (day === 0 ? 'saat berakhir' : `H-${day}`)).join(' · ')
})

const isDirty = computed(
  () => JSON.stringify(form.value) !== JSON.stringify(initial.value),
)

function isPresetActive(days: number): boolean {
  return (parseReminderInput(form.value.reminderDaysInput) ?? []).includes(days)
}

function togglePreset(days: number): void {
  const current = parseReminderInput(form.value.reminderDaysInput) ?? []
  const next = current.includes(days)
    ? current.filter((value) => value !== days)
    : [...current, days]
  form.value.reminderDaysInput = next.sort((a, b) => b - a).join(',')
}

function applySettings(settings: GymSettings): void {
  const next: SettingsForm = {
    gymName: settings.gymName,
    gymTagline: settings.gymTagline ?? '',
    gymAddress: settings.gymAddress ?? '',
    gymPhone: settings.gymPhone ?? '',
    gymEmail: settings.gymEmail ?? '',
    timezone: settings.timezone,
    reminderDaysInput: settings.membershipReminderDays.join(','),
    attendanceQrTtlSeconds: settings.attendanceQrTtlSeconds,
  }
  form.value = { ...next }
  initial.value = { ...next }
  updatedAt.value = settings.updatedAt
}

async function fetchSettings(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get<ApiResponse<GymSettings>>('/settings')
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal memuat pengaturan.')
    }
    applySettings(data.data)
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal memuat pengaturan.')
  } finally {
    loading.value = false
  }
}

async function save(): Promise<void> {
  notice.value = ''
  error.value = ''

  const gymName = form.value.gymName.trim()
  if (!gymName) {
    error.value = 'Nama gym wajib diisi.'
    return
  }
  const reminderDays = parseReminderInput(form.value.reminderDaysInput)
  if (!reminderDays) {
    error.value = 'Jadwal pengingat tidak valid. Gunakan angka 0–90 dipisahkan koma.'
    return
  }
  const ttl = Number(form.value.attendanceQrTtlSeconds)
  if (!Number.isInteger(ttl) || ttl < 60 || ttl > 3600) {
    error.value = 'Masa berlaku QR harus antara 60 dan 3600 detik.'
    return
  }

  const payload: UpdateGymSettingsInput = {
    gymName,
    gymTagline: form.value.gymTagline.trim() || null,
    gymAddress: form.value.gymAddress.trim() || null,
    gymPhone: form.value.gymPhone.trim() || null,
    gymEmail: form.value.gymEmail.trim() || null,
    timezone: form.value.timezone,
    membershipReminderDays: reminderDays,
    attendanceQrTtlSeconds: ttl,
  }

  saving.value = true
  try {
    const { data } = await api.patch<ApiResponse<GymSettings>>('/settings', payload)
    if (!data.success || !data.data) {
      throw new Error(data.error ?? 'Gagal menyimpan pengaturan.')
    }
    applySettings(data.data)
    notice.value = 'Pengaturan berhasil disimpan.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Gagal menyimpan pengaturan.')
  } finally {
    saving.value = false
  }
}

function reset(): void {
  form.value = { ...initial.value }
  error.value = ''
  notice.value = ''
}

onMounted(() => {
  void fetchSettings()
})
</script>

<template>
  <div class="mx-auto w-full max-w-5xl space-y-6">
    <header>
      <p class="text-[11px] font-semibold uppercase tracking-[0.25em] text-forge-slate">Settings</p>
      <h1 class="mt-1 font-heading text-2xl font-bold text-forge-black sm:text-3xl">
        Pengaturan Umum
      </h1>
      <p class="mt-1 text-sm text-forge-slate">
        Kelola identitas gym dan default operasional. Perubahan berlaku untuk seluruh aplikasi dan
        tercatat di audit log.
      </p>
    </header>

    <p
      v-if="error"
      class="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" />
      <span>{{ error }}</span>
    </p>
    <p
      v-if="notice"
      class="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
    >
      <CheckCircle2 class="h-4 w-4" />
      {{ notice }}
    </p>

    <div v-if="loading" class="flex items-center justify-center rounded-2xl border border-black/5 bg-white py-20">
      <Loader2 class="h-5 w-5 animate-spin text-forge-teal" />
      <span class="ml-2 text-sm text-forge-slate">Memuat pengaturan...</span>
    </div>

    <form v-else class="space-y-6" @submit.prevent="save">
      <section class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm sm:p-6">
        <div class="flex items-center gap-2">
          <Building2 class="h-4 w-4 text-forge-teal" />
          <h2 class="font-heading text-lg font-bold text-forge-black">Identitas Gym</h2>
        </div>
        <p class="mt-1 text-sm text-forge-slate">
          Informasi ini dapat ditampilkan pada dokumen dan komunikasi gym.
        </p>

        <div class="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label class="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-forge-slate">
              Nama gym <span class="text-red-500">*</span>
            </label>
            <input
              v-model="form.gymName"
              type="text"
              maxlength="120"
              required
              class="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-forge-slate">
              Tagline
            </label>
            <input
              v-model="form.gymTagline"
              type="text"
              maxlength="160"
              class="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>
          <div class="sm:col-span-2">
            <label class="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-forge-slate">
              Alamat
            </label>
            <textarea
              v-model="form.gymAddress"
              rows="2"
              maxlength="500"
              class="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-forge-slate">
              Telepon
            </label>
            <input
              v-model="form.gymPhone"
              type="text"
              maxlength="40"
              class="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-forge-slate">
              Email
            </label>
            <input
              v-model="form.gymEmail"
              type="email"
              maxlength="120"
              class="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
          </div>
        </div>
      </section>

      <section class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm sm:p-6">
        <div class="flex items-center gap-2">
          <Clock class="h-4 w-4 text-forge-teal" />
          <h2 class="font-heading text-lg font-bold text-forge-black">Operasional</h2>
        </div>
        <p class="mt-1 text-sm text-forge-slate">
          Menentukan tanggal kehadiran, jadwal pengingat, dan masa berlaku QR check-in.
        </p>

        <div class="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <label class="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-forge-slate">
              Zona waktu gym
            </label>
            <select
              v-model="form.timezone"
              class="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            >
              <option v-for="option in timezoneOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
            <p class="mt-1 text-xs text-forge-slate">
              Dipakai untuk menentukan tanggal attendance dan periode dashboard.
            </p>
          </div>

          <div>
            <label class="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-forge-slate">
              Masa berlaku QR check-in
            </label>
            <div class="flex items-center gap-2">
              <input
                v-model.number="form.attendanceQrTtlSeconds"
                type="number"
                min="60"
                max="3600"
                step="30"
                class="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
              />
              <span class="shrink-0 text-sm text-forge-slate">detik</span>
            </div>
            <p class="mt-1 text-xs text-forge-slate">
              Antara 60–3600 detik. Token diperbarui otomatis di halaman attendance.
            </p>
          </div>

          <div class="sm:col-span-2">
            <label class="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-forge-slate">
              <BellRing class="h-3.5 w-3.5" />
              Jadwal pengingat membership
            </label>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="preset in REMINDER_PRESETS"
                :key="preset"
                type="button"
                class="rounded-full border px-3 py-1.5 text-xs font-semibold transition"
                :class="
                  isPresetActive(preset)
                    ? 'border-forge-teal bg-forge-teal/10 text-forge-teal'
                    : 'border-black/10 text-forge-slate hover:bg-black/5'
                "
                @click="togglePreset(preset)"
              >
                {{ preset === 0 ? 'Saat berakhir' : `H-${preset}` }}
              </button>
            </div>
            <input
              v-model="form.reminderDaysInput"
              type="text"
              placeholder="Contoh: 7,3,1,0"
              class="mt-3 w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm text-forge-black outline-none transition focus:border-forge-teal focus:ring-2 focus:ring-forge-teal/20"
            />
            <p class="mt-1 text-xs text-forge-slate">
              Hari sebelum berakhir, dipisahkan koma. Pratinjau: {{ reminderPreview }}
            </p>
          </div>
        </div>
      </section>

      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          :disabled="!isDirty || saving"
          class="inline-flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-semibold text-forge-slate transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-50"
          @click="reset"
        >
          <RotateCcw class="h-4 w-4" />
          Reset
        </button>
        <button
          type="submit"
          :disabled="!isDirty || saving"
          class="inline-flex items-center justify-center gap-2 rounded-xl bg-forge-teal px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-forge-teal/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Loader2 v-if="saving" class="h-4 w-4 animate-spin" />
          <Save v-else class="h-4 w-4" />
          {{ saving ? 'Menyimpan...' : 'Simpan pengaturan' }}
        </button>
      </div>
    </form>

    <section class="rounded-2xl border border-black/5 bg-white p-5 shadow-sm sm:p-6">
      <div class="flex items-center gap-2">
        <ShieldCheck class="h-4 w-4 text-forge-teal" />
        <h2 class="font-heading text-lg font-bold text-forge-black">Referensi Role & Akses</h2>
      </div>
      <p class="mt-1 text-sm text-forge-slate">
        Ringkasan akses per role. Hak akses selalu ditegakkan di backend, bukan hanya dari tampilan
        menu.
      </p>

      <div class="mt-4 overflow-x-auto">
        <table class="min-w-full text-left text-sm">
          <thead>
            <tr class="border-b border-black/5 text-[11px] uppercase tracking-wide text-forge-slate">
              <th class="py-2 pr-4 font-semibold">Fitur</th>
              <th class="py-2 px-3 font-semibold">Owner</th>
              <th class="py-2 px-3 font-semibold">Admin</th>
              <th class="py-2 px-3 font-semibold">Trainer</th>
              <th class="py-2 pl-3 font-semibold">Member</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in ROLE_ROWS"
              :key="row.feature"
              class="border-b border-black/5 last:border-0"
            >
              <td class="py-2.5 pr-4 font-medium text-forge-black">{{ row.feature }}</td>
              <td class="py-2.5 px-3 text-forge-slate">{{ row.owner }}</td>
              <td class="py-2.5 px-3 text-forge-slate">{{ row.admin }}</td>
              <td class="py-2.5 px-3 text-forge-slate">{{ row.trainer }}</td>
              <td class="py-2.5 pl-3 text-forge-slate">{{ row.member }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p class="mt-4 flex items-center gap-2 rounded-xl bg-forge-light px-3 py-2 text-[11px] text-forge-slate">
        <QrCode class="h-3.5 w-3.5 shrink-0" />
        Settings dapat diakses Owner dan Admin. Perubahan pengaturan dicatat di audit log.
      </p>
    </section>

    <p v-if="updatedAt" class="text-center text-xs text-forge-slate">
      Terakhir diperbarui {{ formatDate(updatedAt, true) }}
    </p>
  </div>
</template>
