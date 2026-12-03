import {
  AssignmentStatus as PrismaAssignmentStatus,
  Prisma,
  ProgramDifficulty as PrismaProgramDifficulty,
  ProgramGoal as PrismaProgramGoal,
  ProgramStatus as PrismaProgramStatus,
  Role as PrismaRole,
  UserStatus as PrismaUserStatus,
} from '@prisma/client'
import { Role } from '@forge/shared'
import type {
  AssignmentStatus,
  AuthUser,
  Paginated,
  ProgramAssignmentDetail,
  ProgramAssignmentSummary,
  ProgramDayDetail,
  ProgramDifficulty,
  ProgramExerciseDetail,
  ProgramGoal,
  ProgramSnapshot,
  ProgramStatus,
  ProgramVersionDetail,
  ProgramVersionSummary,
  WorkoutProgramDetail,
  WorkoutProgramSummary,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { writeAudit } from '../../lib/audit'
import { notifyAssignmentCreated } from '../../lib/notifications'
import { AppError } from '../../utils/http-error'
import type {
  CreateAssignmentInput,
  CreateProgramDayInput,
  CreateProgramExerciseInput,
  CreateProgramInput,
  ListAssignmentsQuery,
  ListProgramsQuery,
  PublishVersionInput,
  ReorderInput,
  UpdateAssignmentInput,
  UpdateProgramDayInput,
  UpdateProgramExerciseInput,
  UpdateProgramInput,
} from './programs.schema'

const programListInclude = {
  creator: { select: { id: true, name: true } },
  days: { select: { id: true, exercises: { select: { id: true } } } },
  versions: {
    select: { id: true, versionNumber: true, createdAt: true },
    orderBy: { versionNumber: 'desc' },
  },
} satisfies Prisma.WorkoutProgramInclude

const programDetailInclude = {
  creator: { select: { id: true, name: true } },
  days: {
    orderBy: { order: 'asc' },
    include: {
      exercises: {
        orderBy: { order: 'asc' },
        include: {
          exercise: {
            select: { id: true, name: true, muscleGroup: true, equipment: true },
          },
        },
      },
    },
  },
  versions: {
    orderBy: { versionNumber: 'desc' },
    include: { createdBy: { select: { id: true, name: true } } },
  },
} satisfies Prisma.WorkoutProgramInclude

const assignmentInclude = {
  member: { select: { fullName: true, memberCode: true } },
  trainer: { select: { id: true, name: true } },
  programVersion: {
    select: {
      id: true,
      versionNumber: true,
      program: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.ProgramAssignmentInclude

type ProgramListRow = Prisma.WorkoutProgramGetPayload<{ include: typeof programListInclude }>
type ProgramDetailRow = Prisma.WorkoutProgramGetPayload<{ include: typeof programDetailInclude }>
type AssignmentRow = Prisma.ProgramAssignmentGetPayload<{ include: typeof assignmentInclude }>

function toPrismaGoal(goal: ProgramGoal): PrismaProgramGoal {
  return goal.toUpperCase() as PrismaProgramGoal
}

function toPrismaDifficulty(difficulty: ProgramDifficulty): PrismaProgramDifficulty {
  return difficulty.toUpperCase() as PrismaProgramDifficulty
}

function toPrismaStatus(status: ProgramStatus): PrismaProgramStatus {
  return status.toUpperCase() as PrismaProgramStatus
}

function toPrismaAssignmentStatus(status: AssignmentStatus): PrismaAssignmentStatus {
  return status.toUpperCase() as PrismaAssignmentStatus
}

function snapshotCounts(snapshot: Prisma.JsonValue | null): {
  dayCount: number
  exerciseCount: number
} {
  const value = snapshot as unknown as ProgramSnapshot | null
  const days = Array.isArray(value?.days) ? value.days : []
  return {
    dayCount: days.length,
    exerciseCount: days.reduce(
      (sum, day) => sum + (Array.isArray(day.exercises) ? day.exercises.length : 0),
      0,
    ),
  }
}

function toProgramVersionSummary(
  version: Prisma.WorkoutProgramVersionGetPayload<{
    include: { createdBy: { select: { id: true; name: true } } }
  }>,
): ProgramVersionSummary {
  const counts = snapshotCounts(version.snapshot)
  return {
    id: version.id,
    versionNumber: version.versionNumber,
    notes: version.notes,
    createdBy: version.createdBy
      ? { id: version.createdBy.id, name: version.createdBy.name }
      : null,
    dayCount: counts.dayCount,
    exerciseCount: counts.exerciseCount,
    createdAt: version.createdAt.toISOString(),
  }
}

function toProgramSummary(program: ProgramListRow): WorkoutProgramSummary {
  return {
    id: program.id,
    name: program.name,
    description: program.description,
    goal: (program.goal?.toLowerCase() as ProgramGoal | undefined) ?? null,
    difficulty:
      (program.difficulty?.toLowerCase() as ProgramDifficulty | undefined) ?? null,
    durationWeeks: program.durationWeeks,
    status: program.status.toLowerCase() as ProgramStatus,
    creator: program.creator
      ? { id: program.creator.id, name: program.creator.name }
      : null,
    dayCount: program.days.length,
    exerciseCount: program.days.reduce(
      (sum, day) => sum + day.exercises.length,
      0,
    ),
    versionCount: program.versions.length,
    latestVersionNumber: program.versions[0]?.versionNumber ?? null,
    createdAt: program.createdAt.toISOString(),
    updatedAt: program.updatedAt.toISOString(),
  }
}

function toProgramExerciseDetail(
  row: ProgramDetailRow['days'][number]['exercises'][number],
): ProgramExerciseDetail {
  return {
    id: row.id,
    exerciseId: row.exerciseId,
    exerciseName: row.exercise.name,
    muscleGroup: row.exercise.muscleGroup,
    equipment: row.exercise.equipment,
    order: row.order,
    targetSets: row.targetSets,
    targetRepsMin: row.targetRepsMin,
    targetRepsMax: row.targetRepsMax,
    targetWeight: row.targetWeight?.toString() ?? null,
    targetRpe: row.targetRpe?.toString() ?? null,
    restSeconds: row.restSeconds,
    tempo: row.tempo,
    notes: row.notes,
  }
}

function toProgramDayDetail(day: ProgramDetailRow['days'][number]): ProgramDayDetail {
  return {
    id: day.id,
    order: day.order,
    name: day.name,
    isRestDay: day.isRestDay,
    exercises: day.exercises.map(toProgramExerciseDetail),
  }
}

function toProgramDetail(program: ProgramDetailRow): WorkoutProgramDetail {
  const versions = program.versions.map(toProgramVersionSummary)
  return {
    id: program.id,
    name: program.name,
    description: program.description,
    goal: (program.goal?.toLowerCase() as ProgramGoal | undefined) ?? null,
    difficulty:
      (program.difficulty?.toLowerCase() as ProgramDifficulty | undefined) ?? null,
    durationWeeks: program.durationWeeks,
    status: program.status.toLowerCase() as ProgramStatus,
    creator: program.creator
      ? { id: program.creator.id, name: program.creator.name }
      : null,
    dayCount: program.days.length,
    exerciseCount: program.days.reduce(
      (sum, day) => sum + day.exercises.length,
      0,
    ),
    versionCount: versions.length,
    latestVersionNumber: versions[0]?.versionNumber ?? null,
    createdAt: program.createdAt.toISOString(),
    updatedAt: program.updatedAt.toISOString(),
    days: program.days.map(toProgramDayDetail),
    versions,
  }
}

function toAssignmentSummary(row: AssignmentRow): ProgramAssignmentSummary {
  return {
    id: row.id,
    memberId: row.memberId,
    memberName: row.member.fullName,
    memberCode: row.member.memberCode,
    programId: row.programVersion.program.id,
    programName: row.programVersion.program.name,
    programVersionId: row.programVersionId,
    versionNumber: row.programVersion.versionNumber,
    trainer: row.trainer ? { id: row.trainer.id, name: row.trainer.name } : null,
    startDate: row.startDate.toISOString(),
    endDate: row.endDate?.toISOString() ?? null,
    status: row.status.toLowerCase() as AssignmentStatus,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

async function findProgramDetailOrThrow(id: string): Promise<ProgramDetailRow> {
  const program = await prisma.workoutProgram.findFirst({
    where: { id, deletedAt: null },
    include: programDetailInclude,
  })
  if (!program) {
    throw new AppError(404, 'Program tidak ditemukan.')
  }
  return program
}

async function findProgramBaseOrThrow(id: string): Promise<{
  id: string
  status: PrismaProgramStatus
}> {
  const program = await prisma.workoutProgram.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, status: true },
  })
  if (!program) {
    throw new AppError(404, 'Program tidak ditemukan.')
  }
  return program
}

function ensureEditable(status: PrismaProgramStatus): void {
  if (status === PrismaProgramStatus.ARCHIVED) {
    throw new AppError(400, 'Program yang diarsipkan tidak dapat diubah.')
  }
}

async function ensureExerciseExists(exerciseId: string): Promise<void> {
  const exercise = await prisma.exercise.findFirst({
    where: { id: exerciseId, deletedAt: null },
    select: { id: true },
  })
  if (!exercise) {
    throw new AppError(400, 'Exercise tidak ditemukan.')
  }
}

export async function listPrograms(
  query: ListProgramsQuery,
): Promise<Paginated<WorkoutProgramSummary>> {
  const where: Prisma.WorkoutProgramWhereInput = { deletedAt: null }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
    ]
  }
  if (query.status) where.status = toPrismaStatus(query.status)
  if (query.goal) where.goal = toPrismaGoal(query.goal)

  const [total, programs] = await prisma.$transaction([
    prisma.workoutProgram.count({ where }),
    prisma.workoutProgram.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: programListInclude,
    }),
  ])

  return {
    items: programs.map(toProgramSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function getProgram(id: string): Promise<WorkoutProgramDetail> {
  return toProgramDetail(await findProgramDetailOrThrow(id))
}

export async function createProgram(
  actor: AuthUser,
  input: CreateProgramInput,
): Promise<WorkoutProgramSummary> {
  const program = await prisma.workoutProgram.create({
    data: {
      name: input.name,
      description: input.description ?? null,
      goal: input.goal ? toPrismaGoal(input.goal) : null,
      difficulty: input.difficulty ? toPrismaDifficulty(input.difficulty) : null,
      durationWeeks: input.durationWeeks ?? null,
      status: PrismaProgramStatus.DRAFT,
      creatorId: actor.id,
    },
    include: programListInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'WorkoutProgram',
    entityId: program.id,
    action: 'CREATE',
    after: { name: program.name, status: program.status },
  })

  return toProgramSummary(program)
}

export async function updateProgram(
  actor: AuthUser,
  id: string,
  input: UpdateProgramInput,
): Promise<WorkoutProgramDetail> {
  const existing = await findProgramBaseOrThrow(id)

  if (input.status === 'active') {
    const versionCount = await prisma.workoutProgramVersion.count({
      where: { programId: existing.id },
    })
    if (versionCount === 0) {
      throw new AppError(400, 'Program harus memiliki versi sebelum diaktifkan.')
    }
  }

  const data: Prisma.WorkoutProgramUpdateInput = {}
  if (input.name !== undefined) data.name = input.name
  if (input.description !== undefined) data.description = input.description
  if (input.goal !== undefined) data.goal = toPrismaGoal(input.goal)
  if (input.difficulty !== undefined) {
    data.difficulty = toPrismaDifficulty(input.difficulty)
  }
  if (input.durationWeeks !== undefined) data.durationWeeks = input.durationWeeks
  if (input.status !== undefined) data.status = toPrismaStatus(input.status)

  await prisma.workoutProgram.update({ where: { id: existing.id }, data })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'WorkoutProgram',
    entityId: existing.id,
    action: 'UPDATE',
    before: { status: existing.status },
    after: { status: input.status ? toPrismaStatus(input.status) : existing.status },
  })

  return toProgramDetail(await findProgramDetailOrThrow(existing.id))
}

export async function duplicateProgram(
  actor: AuthUser,
  id: string,
): Promise<WorkoutProgramSummary> {
  const source = await findProgramDetailOrThrow(id)

  const copy = await prisma.workoutProgram.create({
    data: {
      name: `${source.name} (Copy)`,
      description: source.description,
      goal: source.goal,
      difficulty: source.difficulty,
      durationWeeks: source.durationWeeks,
      status: PrismaProgramStatus.DRAFT,
      creatorId: actor.id,
      days: {
        create: source.days.map((day) => ({
          order: day.order,
          name: day.name,
          isRestDay: day.isRestDay,
          exercises: {
            create: day.exercises.map((row) => ({
              exerciseId: row.exerciseId,
              order: row.order,
              targetSets: row.targetSets,
              targetRepsMin: row.targetRepsMin,
              targetRepsMax: row.targetRepsMax,
              targetWeight: row.targetWeight,
              targetRpe: row.targetRpe,
              restSeconds: row.restSeconds,
              tempo: row.tempo,
              notes: row.notes,
            })),
          },
        })),
      },
    },
    include: programListInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'WorkoutProgram',
    entityId: copy.id,
    action: 'DUPLICATE',
    after: { sourceId: source.id, name: copy.name },
  })

  return toProgramSummary(copy)
}

async function nextDayOrder(programId: string): Promise<number> {
  const aggregate = await prisma.workoutProgramDay.aggregate({
    where: { programId },
    _max: { order: true },
  })
  return (aggregate._max.order ?? 0) + 1
}

async function nextExerciseOrder(programDayId: string): Promise<number> {
  const aggregate = await prisma.programExercise.aggregate({
    where: { programDayId },
    _max: { order: true },
  })
  return (aggregate._max.order ?? 0) + 1
}

async function findDayOrThrow(programId: string, dayId: string) {
  const day = await prisma.workoutProgramDay.findFirst({
    where: { id: dayId, programId },
    select: { id: true, name: true, order: true },
  })
  if (!day) {
    throw new AppError(404, 'Hari latihan tidak ditemukan.')
  }
  return day
}

export async function createProgramDay(
  actor: AuthUser,
  programId: string,
  input: CreateProgramDayInput,
): Promise<WorkoutProgramDetail> {
  const program = await findProgramBaseOrThrow(programId)
  ensureEditable(program.status)

  const day = await prisma.workoutProgramDay.create({
    data: {
      programId: program.id,
      order: await nextDayOrder(program.id),
      name: input.name,
      isRestDay: input.isRestDay ?? false,
    },
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'WorkoutProgramDay',
    entityId: day.id,
    action: 'CREATE',
    after: { programId: program.id, name: day.name, order: day.order },
  })

  return toProgramDetail(await findProgramDetailOrThrow(program.id))
}

export async function updateProgramDay(
  actor: AuthUser,
  programId: string,
  dayId: string,
  input: UpdateProgramDayInput,
): Promise<WorkoutProgramDetail> {
  const program = await findProgramBaseOrThrow(programId)
  ensureEditable(program.status)
  const existing = await findDayOrThrow(program.id, dayId)

  const data: Prisma.WorkoutProgramDayUpdateInput = {}
  if (input.name !== undefined) data.name = input.name
  if (input.isRestDay !== undefined) data.isRestDay = input.isRestDay

  await prisma.workoutProgramDay.update({ where: { id: existing.id }, data })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'WorkoutProgramDay',
    entityId: existing.id,
    action: 'UPDATE',
    before: { name: existing.name },
    after: { name: input.name ?? existing.name },
  })

  return toProgramDetail(await findProgramDetailOrThrow(program.id))
}

export async function deleteProgramDay(
  actor: AuthUser,
  programId: string,
  dayId: string,
): Promise<WorkoutProgramDetail> {
  const program = await findProgramBaseOrThrow(programId)
  ensureEditable(program.status)
  const existing = await findDayOrThrow(program.id, dayId)

  await prisma.workoutProgramDay.delete({ where: { id: existing.id } })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'WorkoutProgramDay',
    entityId: existing.id,
    action: 'DELETE',
    before: { programId: program.id, name: existing.name, order: existing.order },
  })

  return toProgramDetail(await findProgramDetailOrThrow(program.id))
}

export async function reorderProgramDays(
  actor: AuthUser,
  programId: string,
  input: ReorderInput,
): Promise<WorkoutProgramDetail> {
  const program = await findProgramBaseOrThrow(programId)
  ensureEditable(program.status)

  const days = await prisma.workoutProgramDay.findMany({
    where: { programId: program.id },
    select: { id: true },
  })
  const existingIds = new Set(days.map((day) => day.id))
  if (
    input.ids.length !== existingIds.size ||
    input.ids.some((id) => !existingIds.has(id)) ||
    new Set(input.ids).size !== input.ids.length
  ) {
    throw new AppError(400, 'Daftar urutan hari tidak valid.')
  }

  await prisma.$transaction([
    ...input.ids.map((dayId, index) =>
      prisma.workoutProgramDay.update({
        where: { id: dayId },
        data: { order: -(index + 1) },
      }),
    ),
    ...input.ids.map((dayId, index) =>
      prisma.workoutProgramDay.update({
        where: { id: dayId },
        data: { order: index + 1 },
      }),
    ),
  ])

  await writeAudit({
    actorUserId: actor.id,
    entity: 'WorkoutProgramDay',
    entityId: program.id,
    action: 'REORDER',
    after: { ids: input.ids },
  })

  return toProgramDetail(await findProgramDetailOrThrow(program.id))
}

export async function addProgramExercise(
  actor: AuthUser,
  programId: string,
  dayId: string,
  input: CreateProgramExerciseInput,
): Promise<WorkoutProgramDetail> {
  const program = await findProgramBaseOrThrow(programId)
  ensureEditable(program.status)
  const day = await findDayOrThrow(program.id, dayId)
  await ensureExerciseExists(input.exerciseId)

  const row = await prisma.programExercise.create({
    data: {
      programDayId: day.id,
      exerciseId: input.exerciseId,
      order: await nextExerciseOrder(day.id),
      targetSets: input.targetSets,
      targetRepsMin: input.targetRepsMin ?? null,
      targetRepsMax: input.targetRepsMax ?? null,
      targetWeight: input.targetWeight ?? null,
      targetRpe: input.targetRpe ?? null,
      restSeconds: input.restSeconds ?? null,
      tempo: input.tempo ?? null,
      notes: input.notes ?? null,
    },
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'ProgramExercise',
    entityId: row.id,
    action: 'CREATE',
    after: { programId: program.id, dayId: day.id, exerciseId: row.exerciseId },
  })

  return toProgramDetail(await findProgramDetailOrThrow(program.id))
}

async function findProgramExerciseOrThrow(
  programId: string,
  dayId: string,
  rowId: string,
) {
  const row = await prisma.programExercise.findFirst({
    where: {
      id: rowId,
      programDayId: dayId,
      programDay: { programId },
    },
    select: { id: true, exerciseId: true, targetSets: true },
  })
  if (!row) {
    throw new AppError(404, 'Exercise program tidak ditemukan.')
  }
  return row
}

export async function updateProgramExercise(
  actor: AuthUser,
  programId: string,
  dayId: string,
  rowId: string,
  input: UpdateProgramExerciseInput,
): Promise<WorkoutProgramDetail> {
  const program = await findProgramBaseOrThrow(programId)
  ensureEditable(program.status)
  const existing = await findProgramExerciseOrThrow(program.id, dayId, rowId)
  if (input.exerciseId) {
    await ensureExerciseExists(input.exerciseId)
  }

  const data: Prisma.ProgramExerciseUncheckedUpdateInput = {}
  if (input.exerciseId !== undefined) data.exerciseId = input.exerciseId
  if (input.targetSets !== undefined) data.targetSets = input.targetSets
  if (input.targetRepsMin !== undefined) data.targetRepsMin = input.targetRepsMin
  if (input.targetRepsMax !== undefined) data.targetRepsMax = input.targetRepsMax
  if (input.targetWeight !== undefined) data.targetWeight = input.targetWeight
  if (input.targetRpe !== undefined) data.targetRpe = input.targetRpe
  if (input.restSeconds !== undefined) data.restSeconds = input.restSeconds
  if (input.tempo !== undefined) data.tempo = input.tempo
  if (input.notes !== undefined) data.notes = input.notes

  await prisma.programExercise.update({ where: { id: existing.id }, data })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'ProgramExercise',
    entityId: existing.id,
    action: 'UPDATE',
    before: { exerciseId: existing.exerciseId, targetSets: existing.targetSets },
    after: {
      exerciseId: input.exerciseId ?? existing.exerciseId,
      targetSets: input.targetSets ?? existing.targetSets,
    },
  })

  return toProgramDetail(await findProgramDetailOrThrow(program.id))
}

export async function deleteProgramExercise(
  actor: AuthUser,
  programId: string,
  dayId: string,
  rowId: string,
): Promise<WorkoutProgramDetail> {
  const program = await findProgramBaseOrThrow(programId)
  ensureEditable(program.status)
  const existing = await findProgramExerciseOrThrow(program.id, dayId, rowId)

  await prisma.programExercise.delete({ where: { id: existing.id } })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'ProgramExercise',
    entityId: existing.id,
    action: 'DELETE',
    before: {
      programId: program.id,
      dayId,
      exerciseId: existing.exerciseId,
    },
  })

  return toProgramDetail(await findProgramDetailOrThrow(program.id))
}

export async function reorderProgramExercises(
  actor: AuthUser,
  programId: string,
  dayId: string,
  input: ReorderInput,
): Promise<WorkoutProgramDetail> {
  const program = await findProgramBaseOrThrow(programId)
  ensureEditable(program.status)
  await findDayOrThrow(program.id, dayId)

  const rows = await prisma.programExercise.findMany({
    where: { programDayId: dayId },
    select: { id: true },
  })
  const existingIds = new Set(rows.map((row) => row.id))
  if (
    input.ids.length !== existingIds.size ||
    input.ids.some((id) => !existingIds.has(id)) ||
    new Set(input.ids).size !== input.ids.length
  ) {
    throw new AppError(400, 'Daftar urutan exercise tidak valid.')
  }

  await prisma.$transaction([
    ...input.ids.map((rowId, index) =>
      prisma.programExercise.update({
        where: { id: rowId },
        data: { order: -(index + 1) },
      }),
    ),
    ...input.ids.map((rowId, index) =>
      prisma.programExercise.update({
        where: { id: rowId },
        data: { order: index + 1 },
      }),
    ),
  ])

  await writeAudit({
    actorUserId: actor.id,
    entity: 'ProgramExercise',
    entityId: dayId,
    action: 'REORDER',
    after: { ids: input.ids },
  })

  return toProgramDetail(await findProgramDetailOrThrow(program.id))
}

function buildSnapshot(program: ProgramDetailRow): ProgramSnapshot {
  return {
    program: {
      id: program.id,
      name: program.name,
      description: program.description,
      goal: (program.goal?.toLowerCase() as ProgramGoal | undefined) ?? null,
      difficulty:
        (program.difficulty?.toLowerCase() as ProgramDifficulty | undefined) ?? null,
      durationWeeks: program.durationWeeks,
    },
    snapshottedAt: new Date().toISOString(),
    days: program.days.map((day) => ({
      order: day.order,
      name: day.name,
      isRestDay: day.isRestDay,
      exercises: day.exercises.map((row) => ({
        order: row.order,
        exerciseId: row.exerciseId,
        exerciseName: row.exercise.name,
        muscleGroup: row.exercise.muscleGroup,
        equipment: row.exercise.equipment,
        targetSets: row.targetSets,
        targetRepsMin: row.targetRepsMin,
        targetRepsMax: row.targetRepsMax,
        targetWeight: row.targetWeight?.toString() ?? null,
        targetRpe: row.targetRpe?.toString() ?? null,
        restSeconds: row.restSeconds,
        tempo: row.tempo,
        notes: row.notes,
      })),
    })),
  }
}

export async function publishProgramVersion(
  actor: AuthUser,
  programId: string,
  input: PublishVersionInput,
): Promise<ProgramVersionDetail> {
  const program = await findProgramDetailOrThrow(programId)
  if (program.status === PrismaProgramStatus.ARCHIVED) {
    throw new AppError(400, 'Program yang diarsipkan tidak dapat dipublikasikan.')
  }
  const totalExercises = program.days.reduce(
    (sum, day) => sum + day.exercises.length,
    0,
  )
  if (totalExercises === 0) {
    throw new AppError(400, 'Tambahkan minimal satu exercise sebelum publikasi.')
  }

  const nextVersion = (program.versions[0]?.versionNumber ?? 0) + 1
  const snapshot = buildSnapshot(program)

  const version = await prisma.$transaction(async (tx) => {
    const created = await tx.workoutProgramVersion.create({
      data: {
        programId: program.id,
        versionNumber: nextVersion,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
        notes: input.notes ?? null,
        createdById: actor.id,
      },
      include: { createdBy: { select: { id: true, name: true } } },
    })

    if (program.status === PrismaProgramStatus.DRAFT) {
      await tx.workoutProgram.update({
        where: { id: program.id },
        data: { status: PrismaProgramStatus.ACTIVE },
      })
    }

    return created
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'WorkoutProgramVersion',
    entityId: version.id,
    action: 'PUBLISH',
    after: { programId: program.id, versionNumber: version.versionNumber },
  })

  return {
    id: version.id,
    programId: version.programId,
    versionNumber: version.versionNumber,
    notes: version.notes,
    createdBy: version.createdBy
      ? { id: version.createdBy.id, name: version.createdBy.name }
      : null,
    createdAt: version.createdAt.toISOString(),
    snapshot: version.snapshot as unknown as ProgramSnapshot,
  }
}

export async function getProgramVersion(
  programId: string,
  versionId: string,
): Promise<ProgramVersionDetail> {
  const version = await prisma.workoutProgramVersion.findFirst({
    where: { id: versionId, programId },
    include: { createdBy: { select: { id: true, name: true } } },
  })
  if (!version) {
    throw new AppError(404, 'Versi program tidak ditemukan.')
  }
  return {
    id: version.id,
    programId: version.programId,
    versionNumber: version.versionNumber,
    notes: version.notes,
    createdBy: version.createdBy
      ? { id: version.createdBy.id, name: version.createdBy.name }
      : null,
    createdAt: version.createdAt.toISOString(),
    snapshot: version.snapshot as unknown as ProgramSnapshot,
  }
}

// ---------------------------------------------------------------------------
// Program assignments
// ---------------------------------------------------------------------------

function assignmentScope(user: AuthUser): Prisma.ProgramAssignmentWhereInput {
  if (user.role === Role.Trainer) {
    return {
      OR: [{ trainerId: user.id }, { member: { assignedTrainerId: user.id } }],
    }
  }
  if (user.role === Role.Member) {
    return { member: { userId: user.id } }
  }
  return {}
}

export async function listAssignments(
  user: AuthUser,
  query: ListAssignmentsQuery,
): Promise<Paginated<ProgramAssignmentSummary>> {
  const where: Prisma.ProgramAssignmentWhereInput = { ...assignmentScope(user) }
  if (query.status) where.status = toPrismaAssignmentStatus(query.status)
  if (query.memberId) where.memberId = query.memberId
  if (query.trainerId) where.trainerId = query.trainerId
  if (query.programId) where.programVersion = { programId: query.programId }
  if (query.search) {
    where.AND = [
      {
        member: {
          OR: [
            { fullName: { contains: query.search, mode: 'insensitive' } },
            { memberCode: { contains: query.search, mode: 'insensitive' } },
          ],
        },
      },
    ]
  }

  const [total, assignments] = await prisma.$transaction([
    prisma.programAssignment.count({ where }),
    prisma.programAssignment.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: assignmentInclude,
    }),
  ])

  return {
    items: assignments.map(toAssignmentSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function getAssignment(
  user: AuthUser,
  id: string,
): Promise<ProgramAssignmentDetail> {
  const assignment = await prisma.programAssignment.findFirst({
    where: { id, ...assignmentScope(user) },
    include: {
      member: { select: { fullName: true, memberCode: true } },
      trainer: { select: { id: true, name: true } },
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
    throw new AppError(404, 'Assignment program tidak ditemukan.')
  }

  return {
    id: assignment.id,
    memberId: assignment.memberId,
    memberName: assignment.member.fullName,
    memberCode: assignment.member.memberCode,
    programId: assignment.programVersion.program.id,
    programName: assignment.programVersion.program.name,
    programVersionId: assignment.programVersionId,
    versionNumber: assignment.programVersion.versionNumber,
    trainer: assignment.trainer
      ? { id: assignment.trainer.id, name: assignment.trainer.name }
      : null,
    startDate: assignment.startDate.toISOString(),
    endDate: assignment.endDate?.toISOString() ?? null,
    status: assignment.status.toLowerCase() as AssignmentStatus,
    notes: assignment.notes,
    createdAt: assignment.createdAt.toISOString(),
    updatedAt: assignment.updatedAt.toISOString(),
    snapshot: assignment.programVersion.snapshot as unknown as ProgramSnapshot,
  }
}

async function ensureTrainerAssignable(trainerId: string): Promise<void> {
  const trainer = await prisma.user.findFirst({
    where: {
      id: trainerId,
      role: PrismaRole.TRAINER,
      status: PrismaUserStatus.ACTIVE,
      deletedAt: null,
    },
    select: { id: true },
  })
  if (!trainer) {
    throw new AppError(400, 'Trainer tidak valid atau tidak aktif.')
  }
}

export async function createAssignment(
  actor: AuthUser,
  input: CreateAssignmentInput,
): Promise<ProgramAssignmentDetail> {
  const member = await prisma.member.findFirst({
    where: { id: input.memberId, deletedAt: null },
    select: { id: true, fullName: true, status: true, assignedTrainerId: true, userId: true },
  })
  if (!member) {
    throw new AppError(404, 'Member tidak ditemukan.')
  }
  if (member.status === 'ARCHIVED') {
    throw new AppError(400, 'Member yang diarsipkan tidak dapat diberi program.')
  }

  let trainerId: string | null = null
  if (actor.role === Role.Trainer) {
    if (member.assignedTrainerId !== actor.id) {
      throw new AppError(403, 'Anda hanya dapat memberi program ke member yang ditugaskan kepada Anda.')
    }
    trainerId = actor.id
  } else if (input.trainerId) {
    await ensureTrainerAssignable(input.trainerId)
    trainerId = input.trainerId
  } else {
    trainerId = member.assignedTrainerId ?? null
  }

  let programVersionId = input.programVersionId
  if (programVersionId) {
    const version = await prisma.workoutProgramVersion.findFirst({
      where: {
        id: programVersionId,
        ...(input.programId ? { programId: input.programId } : {}),
      },
      select: { id: true },
    })
    if (!version) {
      throw new AppError(404, 'Versi program tidak ditemukan.')
    }
  } else if (input.programId) {
    const latest = await prisma.workoutProgramVersion.findFirst({
      where: { programId: input.programId },
      orderBy: { versionNumber: 'desc' },
      select: { id: true },
    })
    if (!latest) {
      throw new AppError(400, 'Program belum memiliki versi. Publikasikan program terlebih dahulu.')
    }
    programVersionId = latest.id
  }

  if (!programVersionId) {
    throw new AppError(400, 'Program atau versi program wajib dipilih.')
  }

  const startDate = input.startDate ?? new Date()

  const created = await prisma.$transaction(async (tx) => {
    const previous = await tx.programAssignment.findMany({
      where: { memberId: member.id, status: PrismaAssignmentStatus.ACTIVE },
      select: { id: true },
    })

    const assignment = await tx.programAssignment.create({
      data: {
        memberId: member.id,
        programVersionId,
        trainerId,
        startDate,
        endDate: input.endDate ?? null,
        status: PrismaAssignmentStatus.ACTIVE,
        notes: input.notes ?? null,
      },
    })

    if (previous.length > 0) {
      await tx.programAssignment.updateMany({
        where: { id: { in: previous.map((row) => row.id) } },
        data: {
          status: PrismaAssignmentStatus.CANCELLED,
          endDate: startDate,
          notes: 'Digantikan oleh assignment program baru.',
        },
      })
    }

    return assignment
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'ProgramAssignment',
    entityId: created.id,
    action: 'CREATE',
    after: {
      memberId: created.memberId,
      programVersionId: created.programVersionId,
      trainerId: created.trainerId,
    },
  })

  const version = await prisma.workoutProgramVersion.findUnique({
    where: { id: created.programVersionId },
    select: { program: { select: { name: true } } },
  })
  await notifyAssignmentCreated({
    userId: member.userId,
    assignmentId: created.id,
    programName: version?.program.name ?? 'Program latihan',
  })

  return getAssignment(actor, created.id)
}

export async function updateAssignment(
  actor: AuthUser,
  id: string,
  input: UpdateAssignmentInput,
): Promise<ProgramAssignmentDetail> {
  const assignment = await prisma.programAssignment.findFirst({
    where: {
      id,
      ...(actor.role === Role.Trainer
        ? { OR: [{ trainerId: actor.id }, { member: { assignedTrainerId: actor.id } }] }
        : {}),
    },
    select: { id: true, status: true, endDate: true, notes: true },
  })
  if (!assignment) {
    throw new AppError(404, 'Assignment program tidak ditemukan.')
  }

  const status = toPrismaAssignmentStatus(input.status)
  const data: Prisma.ProgramAssignmentUpdateInput = {
    status,
    notes: input.notes !== undefined ? input.notes : assignment.notes,
  }
  if (status === PrismaAssignmentStatus.ACTIVE) {
    data.endDate = input.endDate ?? null
  } else {
    data.endDate = input.endDate ?? new Date()
  }

  await prisma.programAssignment.update({ where: { id: assignment.id }, data })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'ProgramAssignment',
    entityId: assignment.id,
    action: 'STATUS_CHANGE',
    before: { status: assignment.status, endDate: assignment.endDate },
    after: { status, endDate: data.endDate },
  })

  return getAssignment(actor, assignment.id)
}
