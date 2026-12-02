import {
  AssignmentStatus as PrismaAssignmentStatus,
  Prisma,
  WorkoutSessionStatus as PrismaWorkoutSessionStatus,
} from '@prisma/client'
import { Role } from '@forge/shared'
import type {
  AuthUser,
  Paginated,
  PreviousPerformance,
  ProgramSnapshot,
  SetLogDetail,
  WorkoutExerciseLogDetail,
  WorkoutSessionDetail,
  WorkoutSessionStatus,
  WorkoutSessionSummary,
  WorkoutSessionSummaryStats,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { writeAudit } from '../../lib/audit'
import { AppError } from '../../utils/http-error'
import type {
  ListSessionsQuery,
  StartSessionInput,
  UpdateExerciseLogInput,
  UpdateSessionInput,
  UpsertSetLogInput,
} from './sessions.schema'

const sessionListInclude = {
  member: { select: { fullName: true, memberCode: true } },
  assignment: {
    select: {
      id: true,
      programVersion: {
        select: {
          versionNumber: true,
          program: { select: { id: true, name: true } },
        },
      },
    },
  },
  exerciseLogs: {
    select: {
      id: true,
      setLogs: { select: { completed: true, weight: true, reps: true } },
    },
  },
} satisfies Prisma.WorkoutSessionInclude

const sessionDetailInclude = {
  member: { select: { fullName: true, memberCode: true, assignedTrainerId: true } },
  assignment: {
    select: {
      id: true,
      trainerId: true,
      programVersion: {
        select: {
          id: true,
          versionNumber: true,
          program: { select: { id: true, name: true } },
        },
      },
    },
  },
  exerciseLogs: {
    orderBy: { order: 'asc' },
    include: {
      exercise: { select: { id: true, name: true, muscleGroup: true, equipment: true } },
      setLogs: { orderBy: { setNumber: 'asc' } },
    },
  },
} satisfies Prisma.WorkoutSessionInclude

type SessionListRow = Prisma.WorkoutSessionGetPayload<{ include: typeof sessionListInclude }>
type SessionDetailRow = Prisma.WorkoutSessionGetPayload<{ include: typeof sessionDetailInclude }>

interface SetLogLike {
  completed: boolean
  weight: Prisma.Decimal | null
  reps: number | null
}

function toPrismaSessionStatus(status: WorkoutSessionStatus): PrismaWorkoutSessionStatus {
  return status.toUpperCase() as PrismaWorkoutSessionStatus
}

function decimalToNumber(value: Prisma.Decimal | null): number {
  return value ? Number(value.toString()) : 0
}

function roundVolume(value: number): string {
  return value.toFixed(2)
}

function summarizeSets(setLogs: SetLogLike[]): {
  setCount: number
  completedSetCount: number
  totalReps: number
  totalVolume: number
} {
  let completedSetCount = 0
  let totalReps = 0
  let totalVolume = 0

  for (const set of setLogs) {
    if (!set.completed) continue
    completedSetCount += 1
    const reps = set.reps ?? 0
    totalReps += reps
    totalVolume += decimalToNumber(set.weight) * reps
  }

  return {
    setCount: setLogs.length,
    completedSetCount,
    totalReps,
    totalVolume,
  }
}

function durationSeconds(startedAt: Date, endedAt: Date | null): number {
  const end = endedAt ?? new Date()
  return Math.max(0, Math.floor((end.getTime() - startedAt.getTime()) / 1000))
}

function toSetLogDetail(row: {
  id: string
  setNumber: number
  weight: Prisma.Decimal | null
  reps: number | null
  rpe: Prisma.Decimal | null
  completed: boolean
  notes: string | null
  updatedAt: Date
}): SetLogDetail {
  return {
    id: row.id,
    setNumber: row.setNumber,
    weight: row.weight?.toString() ?? null,
    reps: row.reps,
    rpe: row.rpe?.toString() ?? null,
    completed: row.completed,
    notes: row.notes,
    updatedAt: row.updatedAt.toISOString(),
  }
}

function toWorkoutSessionSummary(row: SessionListRow): WorkoutSessionSummary {
  const withAllSets = row.exerciseLogs.flatMap((log) => log.setLogs)
  const summary = summarizeSets(withAllSets)
  const programVersion = row.assignment?.programVersion

  return {
    id: row.id,
    memberId: row.memberId,
    memberName: row.member.fullName,
    memberCode: row.member.memberCode,
    assignmentId: row.assignmentId,
    programId: programVersion?.program.id ?? null,
    programName: programVersion?.program.name ?? null,
    versionNumber: programVersion?.versionNumber ?? null,
    dayOrder: row.dayOrder,
    dayName: row.dayName,
    status: row.status.toLowerCase() as WorkoutSessionStatus,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    durationSeconds: durationSeconds(row.startedAt, row.endedAt),
    notes: row.notes,
    exerciseCount: row.exerciseLogs.length,
    setCount: summary.setCount,
    completedSetCount: summary.completedSetCount,
    totalVolume: roundVolume(summary.totalVolume),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function toDetailStats(row: SessionDetailRow): WorkoutSessionSummaryStats {
  const setLogs = row.exerciseLogs.flatMap((log) => log.setLogs)
  const summary = summarizeSets(setLogs)

  const muscleMap = new Map<string, { completedSetCount: number; volume: number }>()
  for (const log of row.exerciseLogs) {
    const muscleGroup = log.exercise.muscleGroup || 'Lainnya'
    const current = muscleMap.get(muscleGroup) ?? { completedSetCount: 0, volume: 0 }
    for (const set of log.setLogs) {
      if (!set.completed) continue
      current.completedSetCount += 1
      current.volume += decimalToNumber(set.weight) * (set.reps ?? 0)
    }
    muscleMap.set(muscleGroup, current)
  }

  return {
    durationSeconds: durationSeconds(row.startedAt, row.endedAt),
    exerciseCount: row.exerciseLogs.length,
    setCount: summary.setCount,
    completedSetCount: summary.completedSetCount,
    totalReps: summary.totalReps,
    totalVolume: roundVolume(summary.totalVolume),
    muscleGroups: Array.from(muscleMap.entries())
      .map(([muscleGroup, value]) => ({
        muscleGroup,
        completedSetCount: value.completedSetCount,
        volume: roundVolume(value.volume),
      }))
      .sort((a, b) => b.completedSetCount - a.completedSetCount),
  }
}

function toDetailBase(row: SessionDetailRow): WorkoutSessionSummary {
  const withAllSets = row.exerciseLogs.flatMap((log) => log.setLogs)
  const summary = summarizeSets(withAllSets)
  const programVersion = row.assignment?.programVersion

  return {
    id: row.id,
    memberId: row.memberId,
    memberName: row.member.fullName,
    memberCode: row.member.memberCode,
    assignmentId: row.assignmentId,
    programId: programVersion?.program.id ?? null,
    programName: programVersion?.program.name ?? null,
    versionNumber: programVersion?.versionNumber ?? null,
    dayOrder: row.dayOrder,
    dayName: row.dayName,
    status: row.status.toLowerCase() as WorkoutSessionStatus,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    durationSeconds: durationSeconds(row.startedAt, row.endedAt),
    notes: row.notes,
    exerciseCount: row.exerciseLogs.length,
    setCount: summary.setCount,
    completedSetCount: summary.completedSetCount,
    totalVolume: roundVolume(summary.totalVolume),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function sessionScope(user: AuthUser): Prisma.WorkoutSessionWhereInput {
  if (user.role === Role.Member) {
    return { member: { userId: user.id } }
  }
  if (user.role === Role.Trainer) {
    return {
      OR: [
        { member: { assignedTrainerId: user.id } },
        { assignment: { trainerId: user.id } },
      ],
    }
  }
  return {}
}

async function loadPreviousPerformances(
  memberId: string,
  sessionId: string,
  startedAt: Date,
  exerciseIds: string[],
): Promise<Map<string, PreviousPerformance>> {
  const result = new Map<string, PreviousPerformance>()
  const uniqueIds = Array.from(new Set(exerciseIds))
  if (uniqueIds.length === 0) return result

  const logs = await prisma.workoutExerciseLog.findMany({
    where: {
      exerciseId: { in: uniqueIds },
      session: {
        memberId,
        id: { not: sessionId },
        status: PrismaWorkoutSessionStatus.COMPLETED,
        startedAt: { lt: startedAt },
      },
    },
    select: {
      exerciseId: true,
      session: { select: { id: true, startedAt: true } },
      setLogs: {
        select: { setNumber: true, weight: true, reps: true, rpe: true },
        orderBy: { setNumber: 'asc' },
      },
    },
    orderBy: { session: { startedAt: 'desc' } },
  })

  for (const log of logs) {
    if (result.has(log.exerciseId)) continue
    result.set(log.exerciseId, {
      sessionId: log.session.id,
      performedAt: log.session.startedAt.toISOString(),
      sets: log.setLogs.map((set) => ({
        setNumber: set.setNumber,
        weight: set.weight?.toString() ?? null,
        reps: set.reps,
        rpe: set.rpe?.toString() ?? null,
      })),
    })
  }

  return result
}

export async function listSessions(
  user: AuthUser,
  query: ListSessionsQuery,
): Promise<Paginated<WorkoutSessionSummary>> {
  const where: Prisma.WorkoutSessionWhereInput = { ...sessionScope(user) }
  if (query.status) where.status = toPrismaSessionStatus(query.status)
  if (query.memberId) where.memberId = query.memberId
  if (query.assignmentId) where.assignmentId = query.assignmentId
  if (query.from || query.to) {
    where.startedAt = {
      ...(query.from ? { gte: query.from } : {}),
      ...(query.to ? { lte: query.to } : {}),
    }
  }
  if (query.search) {
    where.AND = [
      {
        OR: [
          { member: { fullName: { contains: query.search, mode: 'insensitive' } } },
          { member: { memberCode: { contains: query.search, mode: 'insensitive' } } },
          { dayName: { contains: query.search, mode: 'insensitive' } },
        ],
      },
    ]
  }

  const [total, sessions] = await prisma.$transaction([
    prisma.workoutSession.count({ where }),
    prisma.workoutSession.findMany({
      where,
      orderBy: { startedAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: sessionListInclude,
    }),
  ])

  return {
    items: sessions.map(toWorkoutSessionSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function getSession(
  user: AuthUser,
  id: string,
): Promise<WorkoutSessionDetail> {
  const session = await prisma.workoutSession.findFirst({
    where: { id, ...sessionScope(user) },
    include: sessionDetailInclude,
  })
  if (!session) {
    throw new AppError(404, 'Sesi latihan tidak ditemukan.')
  }

  const previous = await loadPreviousPerformances(
    session.memberId,
    session.id,
    session.startedAt,
    session.exerciseLogs.map((log) => log.exerciseId),
  )

  const exercises: WorkoutExerciseLogDetail[] = session.exerciseLogs.map((log) => ({
    id: log.id,
    exerciseId: log.exerciseId,
    exerciseName: log.exerciseName ?? log.exercise.name,
    muscleGroup: log.exercise.muscleGroup,
    equipment: log.exercise.equipment,
    order: log.order,
    notes: log.notes,
    targetSets: log.targetSets,
    targetRepsMin: log.targetRepsMin,
    targetRepsMax: log.targetRepsMax,
    targetWeight: log.targetWeight?.toString() ?? null,
    targetRpe: log.targetRpe?.toString() ?? null,
    restSeconds: log.restSeconds,
    substitutedFromExerciseId: log.substitutedFromExerciseId,
    substitutedFromName: log.substitutedFromName,
    sets: log.setLogs.map(toSetLogDetail),
    previous: previous.get(log.exerciseId) ?? null,
  }))

  return {
    ...toDetailBase(session),
    exercises,
    stats: toDetailStats(session),
  }
}

async function resolveMemberForWrite(
  actor: AuthUser,
  memberId: string | undefined,
): Promise<{
  id: string
  fullName: string
  status: string
  assignedTrainerId: string | null
}> {
  if (actor.role === Role.Member) {
    const member = await prisma.member.findFirst({
      where: { userId: actor.id, deletedAt: null },
      select: { id: true, fullName: true, status: true, assignedTrainerId: true },
    })
    if (!member) {
      throw new AppError(403, 'Profil member untuk akun ini tidak ditemukan.')
    }
    if (member.status === 'ARCHIVED') {
      throw new AppError(400, 'Member yang diarsipkan tidak dapat memulai latihan.')
    }
    return member
  }

  if (!memberId) {
    throw new AppError(400, 'Member wajib dipilih.')
  }
  const member = await prisma.member.findFirst({
    where: { id: memberId, deletedAt: null },
    select: { id: true, fullName: true, status: true, assignedTrainerId: true },
  })
  if (!member) {
    throw new AppError(404, 'Member tidak ditemukan.')
  }
  if (member.status === 'ARCHIVED') {
    throw new AppError(400, 'Member yang diarsipkan tidak dapat memulai latihan.')
  }
  if (actor.role === Role.Trainer && member.assignedTrainerId !== actor.id) {
    throw new AppError(403, 'Anda hanya dapat mencatat latihan member yang ditugaskan kepada Anda.')
  }
  return member
}

export async function startSession(
  actor: AuthUser,
  input: StartSessionInput,
): Promise<WorkoutSessionDetail> {
  const member = await resolveMemberForWrite(actor, input.memberId)

  const running = await prisma.workoutSession.findFirst({
    where: { memberId: member.id, status: PrismaWorkoutSessionStatus.IN_PROGRESS },
    select: { id: true },
  })
  if (running) {
    throw new AppError(
      409,
      'Masih ada sesi latihan yang berjalan. Lanjutkan atau batalkan sesi tersebut terlebih dahulu.',
    )
  }

  const assignment = await prisma.programAssignment.findFirst({
    where: {
      memberId: member.id,
      ...(input.assignmentId
        ? { id: input.assignmentId }
        : { status: PrismaAssignmentStatus.ACTIVE }),
    },
    orderBy: { createdAt: 'desc' },
    include: {
      programVersion: {
        select: {
          id: true,
          versionNumber: true,
          snapshot: true,
          program: { select: { id: true, name: true } },
        },
      },
    },
  })

  if (!assignment) {
    throw new AppError(
      400,
      'Member belum memiliki program. Tugaskan program terlebih dahulu sebelum memulai latihan.',
    )
  }
  if (assignment.status !== PrismaAssignmentStatus.ACTIVE) {
    throw new AppError(400, 'Assignment program tidak aktif.')
  }

  const snapshot = assignment.programVersion.snapshot as unknown as ProgramSnapshot
  const day = Array.isArray(snapshot?.days)
    ? snapshot.days.find((row) => row.order === input.dayOrder)
    : undefined
  if (!day) {
    throw new AppError(400, 'Hari latihan tidak ditemukan pada snapshot program.')
  }
  if (day.isRestDay) {
    throw new AppError(400, 'Hari yang dipilih adalah hari istirahat.')
  }

  const startedAt = new Date()
  const created = await prisma.$transaction(async (tx) => {
    const session = await tx.workoutSession.create({
      data: {
        memberId: member.id,
        assignmentId: assignment.id,
        programDayId: null,
        dayOrder: day.order,
        dayName: day.name,
        startedAt,
        status: PrismaWorkoutSessionStatus.IN_PROGRESS,
        notes: input.notes ?? null,
      },
    })

    if (day.exercises.length > 0) {
      await tx.workoutExerciseLog.createMany({
        data: day.exercises.map((row) => ({
          sessionId: session.id,
          exerciseId: row.exerciseId,
          order: row.order,
          exerciseName: row.exerciseName,
          targetSets: row.targetSets,
          targetRepsMin: row.targetRepsMin,
          targetRepsMax: row.targetRepsMax,
          targetWeight: row.targetWeight,
          targetRpe: row.targetRpe,
          restSeconds: row.restSeconds,
        })),
      })
    }

    return session
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'WorkoutSession',
    entityId: created.id,
    action: 'START',
    after: {
      memberId: member.id,
      assignmentId: assignment.id,
      dayOrder: day.order,
      dayName: day.name,
    },
  })

  return getSession(actor, created.id)
}

export async function updateSession(
  actor: AuthUser,
  id: string,
  input: UpdateSessionInput,
): Promise<WorkoutSessionDetail> {
  const session = await prisma.workoutSession.findFirst({
    where: { id, ...sessionScope(actor) },
    select: { id: true, status: true, notes: true, startedAt: true, endedAt: true },
  })
  if (!session) {
    throw new AppError(404, 'Sesi latihan tidak ditemukan.')
  }

  const data: Prisma.WorkoutSessionUpdateInput = {}
  if (input.notes !== undefined) data.notes = input.notes

  if (input.status !== undefined) {
    if (session.status !== PrismaWorkoutSessionStatus.IN_PROGRESS) {
      throw new AppError(400, 'Sesi yang sudah selesai tidak dapat diubah statusnya.')
    }
    data.status = toPrismaSessionStatus(input.status)
    data.endedAt = new Date()
  }

  if (Object.keys(data).length === 0) {
    throw new AppError(400, 'Tidak ada perubahan untuk disimpan.')
  }

  await prisma.workoutSession.update({ where: { id: session.id }, data })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'WorkoutSession',
    entityId: session.id,
    action: input.status ? 'FINISH' : 'UPDATE',
    before: { status: session.status, notes: session.notes, endedAt: session.endedAt },
    after: { status: data.status ?? session.status, notes: data.notes ?? session.notes },
  })

  return getSession(actor, session.id)
}

async function findExerciseLogForWrite(
  actor: AuthUser,
  sessionId: string,
  exerciseLogId: string,
): Promise<{
  session: { id: string; status: PrismaWorkoutSessionStatus; memberId: string }
  log: {
    id: string
    exerciseId: string
    exerciseName: string | null
    notes: string | null
    substitutedFromExerciseId: string | null
    substitutedFromName: string | null
  }
}> {
  const session = await prisma.workoutSession.findFirst({
    where: { id: sessionId, ...sessionScope(actor) },
    select: { id: true, status: true, memberId: true },
  })
  if (!session) {
    throw new AppError(404, 'Sesi latihan tidak ditemukan.')
  }
  if (session.status !== PrismaWorkoutSessionStatus.IN_PROGRESS) {
    throw new AppError(400, 'Sesi latihan sudah selesai dan tidak dapat diubah.')
  }

  const log = await prisma.workoutExerciseLog.findFirst({
    where: { id: exerciseLogId, sessionId: session.id },
    select: {
      id: true,
      exerciseId: true,
      exerciseName: true,
      notes: true,
      substitutedFromExerciseId: true,
      substitutedFromName: true,
    },
  })
  if (!log) {
    throw new AppError(404, 'Exercise pada sesi ini tidak ditemukan.')
  }

  return { session, log }
}

export async function upsertSetLog(
  actor: AuthUser,
  sessionId: string,
  exerciseLogId: string,
  setNumber: number,
  input: UpsertSetLogInput,
): Promise<SetLogDetail> {
  await findExerciseLogForWrite(actor, sessionId, exerciseLogId)

  const data: Prisma.SetLogUncheckedUpdateInput = {}
  if (input.weight !== undefined) data.weight = input.weight
  if (input.reps !== undefined) data.reps = input.reps
  if (input.rpe !== undefined) data.rpe = input.rpe
  if (input.completed !== undefined) data.completed = input.completed
  if (input.notes !== undefined) data.notes = input.notes

  if (Object.keys(data).length === 0) {
    throw new AppError(400, 'Tidak ada data set untuk disimpan.')
  }

  const row = await prisma.setLog.upsert({
    where: {
      exerciseLogId_setNumber: { exerciseLogId, setNumber },
    },
    create: {
      ...(data as Prisma.SetLogUncheckedCreateInput),
      exerciseLogId,
      setNumber,
    },
    update: data,
  })

  return toSetLogDetail(row)
}

export async function updateExerciseLog(
  actor: AuthUser,
  sessionId: string,
  exerciseLogId: string,
  input: UpdateExerciseLogInput,
): Promise<WorkoutSessionDetail> {
  const { session, log } = await findExerciseLogForWrite(actor, sessionId, exerciseLogId)

  const data: Prisma.WorkoutExerciseLogUncheckedUpdateInput = {}
  let substituting = false
  if (input.notes !== undefined) data.notes = input.notes

  if (input.exerciseId !== undefined && input.exerciseId !== log.exerciseId) {
    substituting = true
    const exercise = await prisma.exercise.findFirst({
      where: { id: input.exerciseId, deletedAt: null },
      select: { id: true, name: true },
    })
    if (!exercise) {
      throw new AppError(400, 'Exercise pengganti tidak ditemukan.')
    }
    data.exerciseId = exercise.id
    data.exerciseName = exercise.name
    if (!log.substitutedFromExerciseId) {
      data.substitutedFromExerciseId = log.exerciseId
      data.substitutedFromName = log.exerciseName
    }
  }

  if (Object.keys(data).length === 0) {
    throw new AppError(400, 'Tidak ada perubahan untuk disimpan.')
  }

  await prisma.workoutExerciseLog.update({ where: { id: log.id }, data })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'WorkoutExerciseLog',
    entityId: log.id,
    action: substituting ? 'SUBSTITUTE' : 'UPDATE',
    before: { exerciseId: log.exerciseId, notes: log.notes },
    after: { exerciseId: data.exerciseId ?? log.exerciseId, notes: input.notes ?? log.notes },
  })

  return getSession(actor, session.id)
}
