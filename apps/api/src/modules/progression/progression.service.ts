import { Prisma, WorkoutSessionStatus as PrismaWorkoutSessionStatus } from '@prisma/client'
import { Role } from '@forge/shared'
import type {
  AuthUser,
  ExerciseProgressSummary,
  ExerciseProgressionDetail,
  ExerciseProgressionHistoryPoint,
  MuscleGroupVolume,
  PerformanceTrend,
  PersonalRecordEntry,
  ProgressionState,
  ProgressionSummary,
  ProgressionSuggestion,
  ProgressionTotals,
  VolumeTrendPoint,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { AppError } from '../../utils/http-error'
import type {
  ExerciseProgressionQuery,
  ProgressionSummaryQuery,
} from './progression.schema'

const progressionLogInclude = {
  session: { select: { id: true, startedAt: true } },
  exercise: {
    select: {
      id: true,
      name: true,
      muscleGroup: true,
      secondaryMuscleGroup: true,
      equipment: true,
      weightIncrement: true,
      progressionMinSessions: true,
    },
  },
  setLogs: true,
} satisfies Prisma.WorkoutExerciseLogInclude

type ProgressionLog = Prisma.WorkoutExerciseLogGetPayload<{
  include: typeof progressionLogInclude
}>

const summarySessionInclude = {
  exerciseLogs: {
    include: {
      exercise: {
        select: {
          id: true,
          name: true,
          muscleGroup: true,
          equipment: true,
          weightIncrement: true,
          progressionMinSessions: true,
        },
      },
      setLogs: true,
    },
  },
} satisfies Prisma.WorkoutSessionInclude

type SummarySession = Prisma.WorkoutSessionGetPayload<{ include: typeof summarySessionInclude }>

type ExerciseMeta = {
  id: string
  name: string
  muscleGroup: string
  equipment: string
  weightIncrement: Prisma.Decimal
  progressionMinSessions: number
}

interface SetLike {
  setNumber: number
  weight: Prisma.Decimal | null
  reps: number | null
  completed: boolean
  notes: string | null
}

interface LogLike {
  session: { id: string; startedAt: Date }
  notes: string | null
  targetSets: number | null
  targetRepsMin: number | null
  targetRepsMax: number | null
  targetWeight: Prisma.Decimal | null
  targetRpe: Prisma.Decimal | null
  restSeconds: number | null
  setLogs: SetLike[]
}

interface Targets {
  targetSets: number | null
  targetRepsMin: number | null
  targetRepsMax: number | null
  targetWeight: string | null
  targetRpe: string | null
  restSeconds: number | null
}

interface LogMetrics {
  sessionId: string
  performedAt: Date
  notes: string | null
  topWeight: number | null
  topReps: number | null
  volume: number
  totalReps: number
  completedSetCount: number
  estimatedOneRm: number | null
  allSetsAtMax: boolean
}

interface MemberScope {
  id: string
  fullName: string
  memberCode: string
  assignedTrainerName: string | null
}

interface ExerciseProgressComputation {
  summary: ExerciseProgressSummary
  periodRecords: PersonalRecordEntry[]
}

const weekLabelFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

function decimalToNumber(value: Prisma.Decimal | null): number | null {
  return value === null ? null : Number(value.toString())
}

function roundWeight(value: number): number {
  return Math.round(value * 100) / 100
}

function formatWeight(value: number): string {
  const rounded = roundWeight(value)
  if (Number.isInteger(rounded)) return String(rounded)
  return rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

function startOfUtcWeek(date: Date): Date {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const day = start.getUTCDay()
  const diff = (day + 6) % 7
  start.setUTCDate(start.getUTCDate() - diff)
  return start
}

type SummaryLog = SummarySession['exerciseLogs'][number]

function completedSets(log: { setLogs: SetLike[] }): SetLike[] {
  return log.setLogs
    .filter((set) => set.completed && set.reps !== null)
    .sort((a, b) => a.setNumber - b.setNumber)
}

function metricsFromLog(
  log: LogLike,
  targetSets: number | null,
  targetRepsMax: number | null,
): LogMetrics {
  const sets = completedSets(log)
  let topWeight: number | null = null
  let topReps: number | null = null
  let volume = 0
  let totalReps = 0
  let estimatedOneRm: number | null = null

  for (const set of sets) {
    const weight = decimalToNumber(set.weight) ?? 0
    const reps = set.reps ?? 0
    volume += weight * reps
    totalReps += reps

    if (weight > 0 && reps > 0) {
      const oneRm = weight * (1 + reps / 30)
      if (estimatedOneRm === null || oneRm > estimatedOneRm) estimatedOneRm = oneRm
    }
  }

  for (const set of sets) {
    const weight = decimalToNumber(set.weight) ?? 0
    const reps = set.reps ?? 0
    if (weight <= 0) continue
    if (topWeight === null || weight > topWeight) {
      topWeight = weight
      topReps = reps
    } else if (weight === topWeight && reps > (topReps ?? 0)) {
      topReps = reps
    }
  }

  if (topWeight === null && sets.length > 0) {
    topReps = sets.reduce((best, set) => Math.max(best, set.reps ?? 0), 0)
  }

  const requiredSets = targetSets ?? 1
  const allSetsAtMax =
    targetRepsMax !== null &&
    sets.length > 0 &&
    sets.length >= requiredSets &&
    sets.every((set) => (set.reps ?? 0) >= targetRepsMax)

  return {
    sessionId: log.session.id,
    performedAt: log.session.startedAt,
    notes: log.notes,
    topWeight,
    topReps,
    volume,
    totalReps,
    completedSetCount: sets.length,
    estimatedOneRm,
    allSetsAtMax,
  }
}

function computeTrend(
  latest: LogMetrics | undefined,
  previous: LogMetrics | undefined,
): PerformanceTrend {
  if (!latest || !previous) return 'insufficient_data'

  if (latest.estimatedOneRm !== null && previous.estimatedOneRm !== null) {
    if (latest.estimatedOneRm > previous.estimatedOneRm + 0.01) return 'improving'
    if (latest.estimatedOneRm < previous.estimatedOneRm - 0.01) return 'declining'
    return 'maintaining'
  }

  if (latest.volume > previous.volume + 0.01) return 'improving'
  if (latest.volume < previous.volume - 0.01) return 'declining'
  return 'maintaining'
}

function resolveTargets(logsDesc: LogLike[]): Targets {
  const source = logsDesc.find(
    (log) =>
      log.targetSets !== null ||
      log.targetRepsMin !== null ||
      log.targetRepsMax !== null ||
      log.targetWeight !== null ||
      log.targetRpe !== null ||
      log.restSeconds !== null,
  )

  return {
    targetSets: source?.targetSets ?? null,
    targetRepsMin: source?.targetRepsMin ?? null,
    targetRepsMax: source?.targetRepsMax ?? null,
    targetWeight: source?.targetWeight?.toString() ?? null,
    targetRpe: source?.targetRpe?.toString() ?? null,
    restSeconds: source?.restSeconds ?? null,
  }
}

function reportsPain(...notes: Array<string | null | undefined>): boolean {
  return notes.some((note) => {
    if (!note) return false
    return note.split(/[.;\n!?]/).some((clause) => {
      const lower = clause.toLowerCase()
      if (!/(nyeri|sakit|cedera|pain|injur)/.test(lower)) return false
      return !/(tidak|tanpa|bebas|no|not)\b/.test(lower)
    })
  })
}

function computePersonalRecords(
  logsAsc: LogLike[],
  exercise: ExerciseMeta,
): PersonalRecordEntry[] {
  let maxWeight: number | null = null
  let maxWeightReps = 0
  let maxWeightSession: { id: string; at: Date } | null = null

  let bestRepsAtMaxWeight = 0
  let bestRepsSession: { id: string; at: Date } | null = null

  let bestOneRm: number | null = null
  let bestOneRmMeta: {
    weight: number
    reps: number
    sessionId: string
    at: Date
  } | null = null

  let bestVolume: number | null = null
  let bestVolumeSession: { id: string; at: Date } | null = null

  for (const log of logsAsc) {
    const sets = completedSets(log)
    if (sets.length === 0) continue

    let sessionMaxWeight: number | null = null
    let sessionTopReps = 0
    let sessionVolume = 0
    let sessionOneRm: number | null = null
    let sessionOneRmMeta: { weight: number; reps: number } | null = null

    for (const set of sets) {
      const weight = decimalToNumber(set.weight) ?? 0
      const reps = set.reps ?? 0
      sessionVolume += weight * reps

      if (weight <= 0) continue
      if (sessionMaxWeight === null || weight > sessionMaxWeight) {
        sessionMaxWeight = weight
        sessionTopReps = reps
      } else if (weight === sessionMaxWeight && reps > sessionTopReps) {
        sessionTopReps = reps
      }

      if (reps > 0) {
        const oneRm = weight * (1 + reps / 30)
        if (sessionOneRm === null || oneRm > sessionOneRm) {
          sessionOneRm = oneRm
          sessionOneRmMeta = { weight, reps }
        }
      }
    }

    if (sessionMaxWeight !== null) {
      if (maxWeight === null || sessionMaxWeight > maxWeight) {
        maxWeight = sessionMaxWeight
        maxWeightReps = sessionTopReps
        maxWeightSession = { id: log.session.id, at: log.session.startedAt }
        bestRepsAtMaxWeight = sessionTopReps
        bestRepsSession = { id: log.session.id, at: log.session.startedAt }
      } else if (sessionMaxWeight === maxWeight && sessionTopReps > bestRepsAtMaxWeight) {
        bestRepsAtMaxWeight = sessionTopReps
        bestRepsSession = { id: log.session.id, at: log.session.startedAt }
      }
    }

    if (sessionOneRm !== null && sessionOneRmMeta !== null) {
      if (bestOneRm === null || sessionOneRm > bestOneRm) {
        bestOneRm = sessionOneRm
        bestOneRmMeta = {
          weight: sessionOneRmMeta.weight,
          reps: sessionOneRmMeta.reps,
          sessionId: log.session.id,
          at: log.session.startedAt,
        }
      }
    }

    if (bestVolume === null || sessionVolume > bestVolume) {
      bestVolume = sessionVolume
      bestVolumeSession = { id: log.session.id, at: log.session.startedAt }
    }
  }

  const base = {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
  }
  const records: PersonalRecordEntry[] = []

  if (maxWeight !== null && maxWeightSession) {
    records.push({
      ...base,
      type: 'max_weight',
      value: formatWeight(maxWeight),
      weight: formatWeight(maxWeight),
      reps: maxWeightReps,
      achievedAt: maxWeightSession.at.toISOString(),
      sessionId: maxWeightSession.id,
    })
  }

  if (bestOneRm !== null && bestOneRmMeta) {
    records.push({
      ...base,
      type: 'best_estimated_one_rm',
      value: formatWeight(roundWeight(bestOneRm)),
      weight: formatWeight(bestOneRmMeta.weight),
      reps: bestOneRmMeta.reps,
      achievedAt: bestOneRmMeta.at.toISOString(),
      sessionId: bestOneRmMeta.sessionId,
    })
  }

  if (bestVolume !== null && bestVolumeSession) {
    records.push({
      ...base,
      type: 'best_volume',
      value: bestVolume.toFixed(2),
      weight: null,
      reps: null,
      achievedAt: bestVolumeSession.at.toISOString(),
      sessionId: bestVolumeSession.id,
    })
  }

  if (maxWeight !== null && bestRepsSession) {
    records.push({
      ...base,
      type: 'best_reps_at_weight',
      value: String(bestRepsAtMaxWeight),
      weight: formatWeight(maxWeight),
      reps: bestRepsAtMaxWeight,
      achievedAt: bestRepsSession.at.toISOString(),
      sessionId: bestRepsSession.id,
    })
  }

  return records
}

function buildSuggestion(
  logsDesc: LogLike[],
  exercise: ExerciseMeta,
  targets: Targets,
  prAchieved: boolean,
): ProgressionSuggestion {
  const metrics = logsDesc.map((log) =>
    metricsFromLog(log, targets.targetSets, targets.targetRepsMax),
  )
  const latest = metrics[0]
  const previous = metrics[1]
  const increment = Number(exercise.weightIncrement.toString())
  const currentWeight = latest?.topWeight ?? null
  const previousWeight = previous?.topWeight ?? null
  const currentReps = latest?.topReps ?? null
  const previousReps = previous?.topReps ?? null
  const trend = computeTrend(latest, previous)

  let state: ProgressionState = 'maintain'
  let rationale = 'Belum ada data latihan yang cukup untuk menyarankan progresi.'
  let suggestedWeight: number | null = null

  if (latest) {
    const latestLog = logsDesc[0]
    if (
      reportsPain(
        latestLog?.notes,
        ...(latestLog?.setLogs.filter((set) => set.completed).map((set) => set.notes) ?? []),
      )
    ) {
      state = 'review_required'
      rationale =
        'Catatan sesi terbaru menyebut nyeri/cedera. Tunda penambahan beban dan review dengan trainer.'
    } else if (targets.targetRepsMax === null) {
      state = 'maintain'
      rationale =
        'Batas atas repetisi belum diatur pada program. Lengkapi target latihan terlebih dahulu.'
    } else {
      const minSessions = Math.max(1, exercise.progressionMinSessions)
      const required = metrics.slice(0, minSessions)
      const consistent =
        required.length >= minSessions &&
        required.every(
          (metric) =>
            metric.allSetsAtMax &&
            (metric.topWeight ?? null) === (latest.topWeight ?? null),
        )
      const declining =
        previous !== undefined &&
        latest.estimatedOneRm !== null &&
        previous.estimatedOneRm !== null &&
        latest.estimatedOneRm < previous.estimatedOneRm &&
        latest.volume < previous.volume

      if (consistent) {
        state = 'increase_suggested'
        if (currentWeight !== null) {
          suggestedWeight = roundWeight(currentWeight + increment)
          rationale = `Semua ${latest.completedSetCount} set mencapai ${targets.targetRepsMax} rep pada ${formatWeight(currentWeight)} kg. Naikkan beban sekitar ${formatWeight(increment)} kg.`
        } else {
          rationale = `Semua ${latest.completedSetCount} set mencapai ${targets.targetRepsMax} rep. Tambahkan beban atau tingkatkan kesulitan.`
        }
      } else if (declining) {
        state = 'performance_declined'
        rationale =
          'Estimasi 1RM dan volume turun dibanding sesi sebelumnya. Pertahankan beban dan fokus pemulihan.'
      } else if (prAchieved) {
        state = 'pr_achieved'
        rationale =
          'PR baru tercatat. Pertahankan beban sampai seluruh set mencapai batas atas repetisi.'
      } else if (currentReps !== null && currentReps < targets.targetRepsMax) {
        state = 'reps_progression'
        rationale = `Masih dalam rentang ${targets.targetRepsMin ?? 0}–${targets.targetRepsMax} rep. Pertahankan beban dan tingkatkan repetisi.`
      } else {
        state = 'maintain'
        rationale = `Pertahankan beban dan lengkapi ${targets.targetSets ?? latest.completedSetCount} set pada batas atas repetisi.`
      }
    }
  }

  return {
    state,
    currentWeight: currentWeight !== null ? formatWeight(currentWeight) : null,
    previousWeight: previousWeight !== null ? formatWeight(previousWeight) : null,
    currentReps,
    previousReps,
    suggestedWeight: suggestedWeight !== null ? formatWeight(suggestedWeight) : null,
    weightIncrement: formatWeight(increment),
    targetSets: targets.targetSets,
    targetRepsMin: targets.targetRepsMin,
    targetRepsMax: targets.targetRepsMax,
    targetRpe: targets.targetRpe,
    restSeconds: targets.restSeconds,
    rationale,
    prAchieved,
    trend,
  }
}

async function resolveMember(
  actor: AuthUser,
  memberIdParam: string | undefined,
): Promise<MemberScope> {
  if (actor.role === Role.Member) {
    const member = await prisma.member.findFirst({
      where: { userId: actor.id, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        memberCode: true,
        assignedTrainer: { select: { name: true } },
      },
    })
    if (!member) {
      throw new AppError(403, 'Profil member untuk akun ini tidak ditemukan.')
    }
    return {
      id: member.id,
      fullName: member.fullName,
      memberCode: member.memberCode,
      assignedTrainerName: member.assignedTrainer?.name ?? null,
    }
  }

  if (!memberIdParam) {
    throw new AppError(400, 'Member wajib dipilih.')
  }

  const member = await prisma.member.findFirst({
    where: {
      id: memberIdParam,
      deletedAt: null,
      ...(actor.role === Role.Trainer ? { assignedTrainerId: actor.id } : {}),
    },
    select: {
      id: true,
      fullName: true,
      memberCode: true,
      assignedTrainer: { select: { name: true } },
    },
  })
  if (!member) {
    throw new AppError(404, 'Member tidak ditemukan.')
  }

  return {
    id: member.id,
    fullName: member.fullName,
    memberCode: member.memberCode,
    assignedTrainerName: member.assignedTrainer?.name ?? null,
  }
}

function buildExerciseProgress(
  periodLogs: Array<{ setLogs: SetLike[] }>,
  allLogsDesc: ProgressionLog[],
  exercise: ExerciseMeta,
  periodStart: Date,
): ExerciseProgressComputation {
  const targets = resolveTargets(allLogsDesc)
  const logsAsc = [...allLogsDesc].sort(
    (a, b) => a.session.startedAt.getTime() - b.session.startedAt.getTime(),
  )
  const records = computePersonalRecords(logsAsc, exercise)
  const latestLog = allLogsDesc[0]
  const latestMetrics = latestLog
    ? metricsFromLog(latestLog, targets.targetSets, targets.targetRepsMax)
    : null
  const latestSessionId = latestLog?.session.id ?? null
  const prAchieved =
    latestSessionId !== null && records.some((record) => record.sessionId === latestSessionId)
  const suggestion = buildSuggestion(allLogsDesc, exercise, targets, prAchieved)
  const bestOneRm =
    records.find((record) => record.type === 'best_estimated_one_rm')?.value ?? null
  const periodRecords = records.filter(
    (record) => new Date(record.achievedAt).getTime() >= periodStart.getTime(),
  )

  return {
    summary: {
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      muscleGroup: exercise.muscleGroup,
      equipment: exercise.equipment,
      sessionCount: periodLogs.length,
      lastPerformedAt:
        latestLog?.session.startedAt.toISOString() ?? new Date().toISOString(),
      latestTopWeight:
        latestMetrics?.topWeight != null ? formatWeight(latestMetrics.topWeight) : null,
      latestTopReps: latestMetrics?.topReps ?? null,
      latestVolume: (latestMetrics?.volume ?? 0).toFixed(2),
      estimatedOneRm:
        latestMetrics?.estimatedOneRm != null
          ? formatWeight(roundWeight(latestMetrics.estimatedOneRm))
          : null,
      bestEstimatedOneRm: bestOneRm,
      personalRecordCount: periodRecords.length,
      state: suggestion.state,
      trend: suggestion.trend,
      suggestedWeight: suggestion.suggestedWeight,
      targetSets: targets.targetSets,
      targetRepsMin: targets.targetRepsMin,
      targetRepsMax: targets.targetRepsMax,
      weightIncrement: formatWeight(Number(exercise.weightIncrement.toString())),
    },
    periodRecords,
  }
}

export async function getProgressionSummary(
  actor: AuthUser,
  query: ProgressionSummaryQuery,
): Promise<ProgressionSummary> {
  const member = await resolveMember(actor, query.memberId)
  const now = new Date()
  const periodStart = startOfUtcWeek(now)
  periodStart.setUTCDate(periodStart.getUTCDate() - (query.weeks - 1) * 7)

  const sessions = await prisma.workoutSession.findMany({
    where: {
      memberId: member.id,
      startedAt: { gte: periodStart, lte: now },
    },
    orderBy: { startedAt: 'asc' },
    include: summarySessionInclude,
  })

  const completedSessions = sessions.filter(
    (session) => session.status === PrismaWorkoutSessionStatus.COMPLETED,
  )
  const abandonedSessions = sessions.filter(
    (session) => session.status === PrismaWorkoutSessionStatus.ABANDONED,
  )
  const periodLogs = completedSessions.flatMap((session) => session.exerciseLogs)

  let totalVolume = 0
  let totalCompletedSets = 0
  let totalReps = 0

  for (const log of periodLogs) {
    for (const set of completedSets(log)) {
      const weight = decimalToNumber(set.weight) ?? 0
      const reps = set.reps ?? 0
      totalVolume += weight * reps
      totalReps += reps
      totalCompletedSets += 1
    }
  }

  const bucketMap = new Map<
    string,
    { sessionsCompleted: number; completedSetCount: number; volume: number }
  >()
  for (let index = 0; index < query.weeks; index += 1) {
    const bucketDate = new Date(periodStart)
    bucketDate.setUTCDate(bucketDate.getUTCDate() + index * 7)
    bucketMap.set(bucketDate.toISOString(), {
      sessionsCompleted: 0,
      completedSetCount: 0,
      volume: 0,
    })
  }

  for (const session of completedSessions) {
    const key = startOfUtcWeek(session.startedAt).toISOString()
    const bucket = bucketMap.get(key)
    if (!bucket) continue
    bucket.sessionsCompleted += 1
    for (const log of session.exerciseLogs) {
      for (const set of completedSets(log)) {
        bucket.completedSetCount += 1
        bucket.volume += (decimalToNumber(set.weight) ?? 0) * (set.reps ?? 0)
      }
    }
  }

  const volumeTrend: VolumeTrendPoint[] = Array.from(bucketMap.entries()).map(
    ([weekStart, value]) => ({
      weekStart,
      label: weekLabelFormatter.format(new Date(weekStart)),
      sessionsCompleted: value.sessionsCompleted,
      completedSetCount: value.completedSetCount,
      volume: value.volume.toFixed(2),
    }),
  )
  const activeWeeks = volumeTrend.filter((point) => point.sessionsCompleted > 0).length
  const completedCount = completedSessions.length
  const completionDenominator = completedCount + abandonedSessions.length
  const completionRate =
    completionDenominator > 0 ? completedCount / completionDenominator : 0

  const muscleMap = new Map<string, { completedSetCount: number; volume: number }>()
  for (const log of periodLogs) {
    const muscleGroup = log.exercise.muscleGroup || 'Lainnya'
    const current = muscleMap.get(muscleGroup) ?? { completedSetCount: 0, volume: 0 }
    for (const set of completedSets(log)) {
      current.completedSetCount += 1
      current.volume += (decimalToNumber(set.weight) ?? 0) * (set.reps ?? 0)
    }
    muscleMap.set(muscleGroup, current)
  }

  const muscleGroups: MuscleGroupVolume[] = Array.from(muscleMap.entries())
    .map(([muscleGroup, value]) => ({
      muscleGroup,
      completedSetCount: value.completedSetCount,
      volume: value.volume.toFixed(2),
      share: totalVolume > 0 ? value.volume / totalVolume : 0,
    }))
    .sort((a, b) => Number(b.volume) - Number(a.volume))

  const periodByExercise = new Map<string, SummaryLog[]>()
  for (const log of periodLogs) {
    const list = periodByExercise.get(log.exercise.id) ?? []
    list.push(log)
    periodByExercise.set(log.exercise.id, list)
  }

  const exerciseIds = Array.from(periodByExercise.keys())
  const allLogs =
    exerciseIds.length === 0
      ? []
      : await prisma.workoutExerciseLog.findMany({
          where: {
            exerciseId: { in: exerciseIds },
            session: {
              memberId: member.id,
              status: PrismaWorkoutSessionStatus.COMPLETED,
            },
          },
          orderBy: { session: { startedAt: 'desc' } },
          include: progressionLogInclude,
        })

  const allByExercise = new Map<string, ProgressionLog[]>()
  for (const log of allLogs) {
    const list = allByExercise.get(log.exerciseId) ?? []
    list.push(log)
    allByExercise.set(log.exerciseId, list)
  }

  const exerciseRows: ExerciseProgressSummary[] = []
  const recentPersonalRecords: PersonalRecordEntry[] = []

  for (const [exerciseId, groupPeriodLogs] of periodByExercise.entries()) {
    const groupAllLogs = allByExercise.get(exerciseId) ?? []
    if (groupAllLogs.length === 0) continue
    const computation = buildExerciseProgress(
      groupPeriodLogs,
      groupAllLogs,
      groupAllLogs[0]!.exercise,
      periodStart,
    )
    exerciseRows.push(computation.summary)
    recentPersonalRecords.push(...computation.periodRecords)
  }

  exerciseRows.sort(
    (a, b) => new Date(b.lastPerformedAt).getTime() - new Date(a.lastPerformedAt).getTime(),
  )
  recentPersonalRecords.sort(
    (a, b) => new Date(b.achievedAt).getTime() - new Date(a.achievedAt).getTime(),
  )

  const totals: ProgressionTotals = {
    sessionsStarted: sessions.length,
    sessionsCompleted: completedCount,
    sessionsAbandoned: abandonedSessions.length,
    completionRate: Math.round(completionRate * 1000) / 1000,
    activeWeeks,
    averageSessionsPerWeek: Math.round((completedCount / query.weeks) * 100) / 100,
    totalVolume: totalVolume.toFixed(2),
    averageSessionVolume:
      completedCount > 0 ? (totalVolume / completedCount).toFixed(2) : '0.00',
    totalCompletedSets,
    totalReps,
  }

  return {
    member: {
      id: member.id,
      fullName: member.fullName,
      memberCode: member.memberCode,
      assignedTrainerName: member.assignedTrainerName,
    },
    period: {
      weeks: query.weeks,
      from: periodStart.toISOString(),
      to: now.toISOString(),
    },
    totals,
    volumeTrend,
    muscleGroups,
    exercises: exerciseRows,
    recentPersonalRecords: recentPersonalRecords.slice(0, 10),
  }
}

function toHistoryPoint(log: LogLike): ExerciseProgressionHistoryPoint {
  const metrics = metricsFromLog(log, log.targetSets, log.targetRepsMax)
  return {
    sessionId: log.session.id,
    performedAt: log.session.startedAt.toISOString(),
    topWeight: metrics.topWeight !== null ? formatWeight(metrics.topWeight) : null,
    topReps: metrics.topReps,
    volume: metrics.volume.toFixed(2),
    totalReps: metrics.totalReps,
    completedSetCount: metrics.completedSetCount,
    targetSets: log.targetSets,
    targetRepsMin: log.targetRepsMin,
    targetRepsMax: log.targetRepsMax,
    estimatedOneRm:
      metrics.estimatedOneRm !== null
        ? formatWeight(roundWeight(metrics.estimatedOneRm))
        : null,
  }
}

export async function getExerciseProgression(
  actor: AuthUser,
  exerciseId: string,
  query: ExerciseProgressionQuery,
): Promise<ExerciseProgressionDetail> {
  const member = await resolveMember(actor, query.memberId)

  const exercise = await prisma.exercise.findFirst({
    where: { id: exerciseId, deletedAt: null },
    select: {
      id: true,
      name: true,
      muscleGroup: true,
      secondaryMuscleGroup: true,
      equipment: true,
      weightIncrement: true,
      progressionMinSessions: true,
    },
  })
  if (!exercise) {
    throw new AppError(404, 'Exercise tidak ditemukan.')
  }

  const logsAsc = await prisma.workoutExerciseLog.findMany({
    where: {
      exerciseId: exercise.id,
      session: {
        memberId: member.id,
        status: PrismaWorkoutSessionStatus.COMPLETED,
      },
    },
    orderBy: { session: { startedAt: 'asc' } },
    include: progressionLogInclude,
  })
  const logsDesc = [...logsAsc].reverse()

  const targets = resolveTargets(logsDesc)
  const personalRecords = computePersonalRecords(logsAsc, exercise)
  const latestSessionId = logsDesc[0]?.session.id ?? null
  const prAchieved =
    latestSessionId !== null &&
    personalRecords.some((record) => record.sessionId === latestSessionId)
  const suggestion = buildSuggestion(logsDesc, exercise, targets, prAchieved)

  let totalVolume = 0
  for (const log of logsAsc) {
    totalVolume += metricsFromLog(log, log.targetSets, log.targetRepsMax).volume
  }

  const history = logsAsc.slice(-query.limit).map(toHistoryPoint)

  return {
    member: {
      id: member.id,
      fullName: member.fullName,
      memberCode: member.memberCode,
    },
    exercise: {
      id: exercise.id,
      name: exercise.name,
      muscleGroup: exercise.muscleGroup,
      secondaryMuscleGroup: exercise.secondaryMuscleGroup,
      equipment: exercise.equipment,
    },
    config: {
      method: 'double_progression',
      weightIncrement: formatWeight(Number(exercise.weightIncrement.toString())),
      progressionMinSessions: exercise.progressionMinSessions,
      targetSets: targets.targetSets,
      targetRepsMin: targets.targetRepsMin,
      targetRepsMax: targets.targetRepsMax,
      targetWeight: targets.targetWeight,
      targetRpe: targets.targetRpe,
      restSeconds: targets.restSeconds,
    },
    suggestion,
    history,
    personalRecords,
    totalVolume: totalVolume.toFixed(2),
    sessionCount: logsAsc.length,
    historyLimit: query.limit,
  }
}
