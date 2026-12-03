import {
  ExerciseDifficulty as PrismaExerciseDifficulty,
  ExerciseStatus as PrismaExerciseStatus,
  ExerciseType as PrismaExerciseType,
  Prisma,
} from '@prisma/client'
import type {
  AuthUser,
  ExerciseDifficulty,
  ExerciseStatus,
  ExerciseSummary,
  ExerciseType,
  Paginated,
} from '@forge/shared'
import { prisma } from '../../lib/prisma'
import { writeAudit } from '../../lib/audit'
import { AppError } from '../../utils/http-error'
import type {
  CreateExerciseInput,
  DuplicateExerciseInput,
  ListExercisesQuery,
  UpdateExerciseInput,
} from './exercises.schema'

const exerciseInclude = {
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.ExerciseInclude

type ExerciseWithRelations = Prisma.ExerciseGetPayload<{ include: typeof exerciseInclude }>

function toPrismaType(value: ExerciseType): PrismaExerciseType {
  return value.toUpperCase() as PrismaExerciseType
}

function toPrismaDifficulty(value: ExerciseDifficulty): PrismaExerciseDifficulty {
  return value.toUpperCase() as PrismaExerciseDifficulty
}

function toPrismaStatus(value: ExerciseStatus): PrismaExerciseStatus {
  return value.toUpperCase() as PrismaExerciseStatus
}

function toExerciseSummary(exercise: ExerciseWithRelations): ExerciseSummary {
  return {
    id: exercise.id,
    name: exercise.name,
    muscleGroup: exercise.muscleGroup,
    secondaryMuscleGroup: exercise.secondaryMuscleGroup,
    equipment: exercise.equipment,
    exerciseType:
      (exercise.exerciseType?.toLowerCase() as ExerciseType | undefined) ?? null,
    difficulty:
      (exercise.difficulty?.toLowerCase() as ExerciseDifficulty | undefined) ?? null,
    instructions: exercise.instructions,
    imageUrl: exercise.imageUrl,
    videoUrl: exercise.videoUrl,
    status: exercise.status.toLowerCase() as ExerciseStatus,
    weightIncrement: exercise.weightIncrement.toString(),
    progressionMinSessions: exercise.progressionMinSessions,
    createdBy: exercise.createdBy
      ? { id: exercise.createdBy.id, name: exercise.createdBy.name }
      : null,
    createdAt: exercise.createdAt.toISOString(),
    updatedAt: exercise.updatedAt.toISOString(),
  }
}

async function findExerciseOrThrow(id: string): Promise<ExerciseWithRelations> {
  const exercise = await prisma.exercise.findFirst({
    where: { id, deletedAt: null },
    include: exerciseInclude,
  })
  if (!exercise) {
    throw new AppError(404, 'Exercise tidak ditemukan.')
  }
  return exercise
}

export async function listExercises(
  query: ListExercisesQuery,
): Promise<Paginated<ExerciseSummary>> {
  const where: Prisma.ExerciseWhereInput = { deletedAt: null }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { muscleGroup: { contains: query.search, mode: 'insensitive' } },
      { equipment: { contains: query.search, mode: 'insensitive' } },
    ]
  }
  if (query.muscleGroup) where.muscleGroup = query.muscleGroup
  if (query.equipment) where.equipment = query.equipment
  if (query.status) where.status = toPrismaStatus(query.status)

  const [total, exercises] = await prisma.$transaction([
    prisma.exercise.count({ where }),
    prisma.exercise.findMany({
      where,
      orderBy: { name: 'asc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: exerciseInclude,
    }),
  ])

  return {
    items: exercises.map(toExerciseSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
  }
}

export async function getExercise(id: string): Promise<ExerciseSummary> {
  return toExerciseSummary(await findExerciseOrThrow(id))
}

export async function createExercise(
  actor: AuthUser,
  input: CreateExerciseInput,
): Promise<ExerciseSummary> {
  const exercise = await prisma.exercise.create({
    data: {
      name: input.name,
      muscleGroup: input.muscleGroup,
      secondaryMuscleGroup: input.secondaryMuscleGroup ?? null,
      equipment: input.equipment,
      exerciseType: input.exerciseType ? toPrismaType(input.exerciseType) : null,
      difficulty: input.difficulty ? toPrismaDifficulty(input.difficulty) : null,
      instructions: input.instructions ?? null,
      imageUrl: input.imageUrl ?? null,
      videoUrl: input.videoUrl ?? null,
      status: input.status ? toPrismaStatus(input.status) : PrismaExerciseStatus.ACTIVE,
      weightIncrement: input.weightIncrement ?? 2.5,
      progressionMinSessions: input.progressionMinSessions ?? 1,
      createdByUserId: actor.id,
    },
    include: exerciseInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Exercise',
    entityId: exercise.id,
    action: 'CREATE',
    after: { name: exercise.name, muscleGroup: exercise.muscleGroup },
  })

  return toExerciseSummary(exercise)
}

export async function updateExercise(
  actor: AuthUser,
  id: string,
  input: UpdateExerciseInput,
): Promise<ExerciseSummary> {
  const existing = await findExerciseOrThrow(id)

  const data: Prisma.ExerciseUpdateInput = {}
  if (input.name !== undefined) data.name = input.name
  if (input.muscleGroup !== undefined) data.muscleGroup = input.muscleGroup
  if (input.secondaryMuscleGroup !== undefined) {
    data.secondaryMuscleGroup = input.secondaryMuscleGroup
  }
  if (input.equipment !== undefined) data.equipment = input.equipment
  if (input.exerciseType !== undefined) data.exerciseType = toPrismaType(input.exerciseType)
  if (input.difficulty !== undefined) data.difficulty = toPrismaDifficulty(input.difficulty)
  if (input.instructions !== undefined) data.instructions = input.instructions
  if (input.imageUrl !== undefined) data.imageUrl = input.imageUrl
  if (input.videoUrl !== undefined) data.videoUrl = input.videoUrl
  if (input.status !== undefined) data.status = toPrismaStatus(input.status)
  if (input.weightIncrement !== undefined) data.weightIncrement = input.weightIncrement
  if (input.progressionMinSessions !== undefined) {
    data.progressionMinSessions = input.progressionMinSessions
  }

  const updated = await prisma.exercise.update({
    where: { id: existing.id },
    data,
    include: exerciseInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Exercise',
    entityId: updated.id,
    action: 'UPDATE',
    before: { name: existing.name, status: existing.status },
    after: { name: updated.name, status: updated.status },
  })

  return toExerciseSummary(updated)
}

export async function updateExerciseStatus(
  actor: AuthUser,
  id: string,
  status: ExerciseStatus,
): Promise<ExerciseSummary> {
  return updateExercise(actor, id, { status })
}

export async function duplicateExercise(
  actor: AuthUser,
  id: string,
  input: DuplicateExerciseInput,
): Promise<ExerciseSummary> {
  const source = await findExerciseOrThrow(id)

  const copy = await prisma.exercise.create({
    data: {
      name: input.name ?? `${source.name} (Copy)`,
      muscleGroup: source.muscleGroup,
      secondaryMuscleGroup: source.secondaryMuscleGroup,
      equipment: source.equipment,
      exerciseType: source.exerciseType,
      difficulty: source.difficulty,
      instructions: source.instructions,
      imageUrl: source.imageUrl,
      videoUrl: source.videoUrl,
      status: PrismaExerciseStatus.INACTIVE,
      weightIncrement: source.weightIncrement,
      progressionMinSessions: source.progressionMinSessions,
      createdByUserId: actor.id,
    },
    include: exerciseInclude,
  })

  await writeAudit({
    actorUserId: actor.id,
    entity: 'Exercise',
    entityId: copy.id,
    action: 'DUPLICATE',
    after: { sourceId: source.id, name: copy.name },
  })

  return toExerciseSummary(copy)
}
