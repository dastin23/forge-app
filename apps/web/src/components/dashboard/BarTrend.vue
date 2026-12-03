<script setup lang="ts">
import { computed } from 'vue'
import type { DashboardSeriesPoint } from '@forge/shared'

const props = withDefaults(
  defineProps<{
    points: DashboardSeriesPoint[]
    format?: 'currency' | 'number'
    tone?: 'teal' | 'amber' | 'sky' | 'rose'
    height?: number
  }>(),
  {
    format: 'number',
    tone: 'teal',
    height: 152,
  },
)

const TONE_CLASSES: Record<string, string> = {
  teal: 'bg-forge-teal/80 group-hover:bg-forge-teal',
  amber: 'bg-amber-400/80 group-hover:bg-amber-500',
  sky: 'bg-sky-400/80 group-hover:bg-sky-500',
  rose: 'bg-rose-400/80 group-hover:bg-rose-500',
}

const maxValue = computed(() => Math.max(1, ...props.points.map((point) => point.value)))
const hasData = computed(() => props.points.some((point) => point.value > 0))
const step = computed(() => Math.max(1, Math.ceil(props.points.length / 6)))

function formatValue(value: number): string {
  if (props.format === 'currency') {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
      notation: value >= 1_000_000 ? 'compact' : 'standard',
    }).format(value)
  }
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(value)
}

function barHeight(value: number): string {
  if (value <= 0) return '2px'
  return `${Math.max(6, Math.round((value / maxValue.value) * props.height))}px`
}

function showLabel(index: number): boolean {
  return index % step.value === 0 || index === props.points.length - 1
}
</script>

<template>
  <div class="relative">
    <div class="flex items-end gap-1" :style="{ height: `${height}px` }">
      <div
        v-for="point in points"
        :key="point.date"
        class="group relative flex h-full flex-1 flex-col items-center justify-end"
      >
        <span
          class="pointer-events-none absolute -top-1 z-10 whitespace-nowrap rounded-md bg-forge-steel px-1.5 py-0.5 text-[10px] font-semibold text-white opacity-0 shadow-sm transition group-hover:opacity-100"
        >
          {{ formatValue(point.value) }}
        </span>
        <div
          class="w-full rounded-t transition-colors"
          :class="TONE_CLASSES[tone] ?? TONE_CLASSES.teal"
          :style="{ height: barHeight(point.value) }"
          :title="`${point.label}: ${formatValue(point.value)}`"
        />
      </div>
    </div>
    <div class="mt-2 flex gap-1 text-[10px] text-forge-slate">
      <span
        v-for="(point, index) in points"
        :key="`label-${point.date}`"
        class="flex-1 text-center"
      >
        {{ showLabel(index) ? point.label : '' }}
      </span>
    </div>
    <p v-if="!hasData" class="absolute inset-0 flex items-center justify-center text-xs text-forge-slate">
      Belum ada data pada periode ini
    </p>
  </div>
</template>
