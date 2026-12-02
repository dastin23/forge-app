import { PrismaClient, Role, UserStatus, PlanStatus, DurationUnit, ExerciseStatus, ExerciseType, ExerciseDifficulty } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Dev-only default owner. Password hash is a placeholder until Auth (Stage 2) implements bcrypt.
  // Do NOT use this account for real authentication yet.
  const ownerEmail = 'owner@forge.local'
  const passwordHash = 'PENDING_AUTH_STAGE_2'

  await prisma.user.upsert({
    where: { email: ownerEmail },
    update: {
      name: 'FORGE Owner',
      role: Role.OWNER,
      status: UserStatus.ACTIVE,
    },
    create: {
      email: ownerEmail,
      passwordHash,
      name: 'FORGE Owner',
      role: Role.OWNER,
      status: UserStatus.ACTIVE,
    },
  })

  const plans = [
    {
      name: 'Monthly',
      duration: 1,
      durationUnit: DurationUnit.MONTHS,
      price: '300000.00',
      description: 'Akses gym 1 bulan',
      status: PlanStatus.ACTIVE,
    },
    {
      name: 'Quarterly',
      duration: 3,
      durationUnit: DurationUnit.MONTHS,
      price: '800000.00',
      description: 'Akses gym 3 bulan',
      status: PlanStatus.ACTIVE,
    },
  ]

  for (const plan of plans) {
    const existing = await prisma.membershipPlan.findFirst({ where: { name: plan.name } })
    if (existing) {
      await prisma.membershipPlan.update({
        where: { id: existing.id },
        data: plan,
      })
    } else {
      await prisma.membershipPlan.create({ data: plan })
    }
  }

  const exercises = [
    {
      name: 'Barbell Bench Press',
      muscleGroup: 'Chest',
      secondaryMuscleGroup: 'Triceps',
      equipment: 'Barbell',
      exerciseType: ExerciseType.COMPOUND,
      difficulty: ExerciseDifficulty.INTERMEDIATE,
      status: ExerciseStatus.ACTIVE,
    },
    {
      name: 'Lat Pulldown',
      muscleGroup: 'Back',
      secondaryMuscleGroup: 'Biceps',
      equipment: 'Cable',
      exerciseType: ExerciseType.COMPOUND,
      difficulty: ExerciseDifficulty.BEGINNER,
      status: ExerciseStatus.ACTIVE,
    },
    {
      name: 'Leg Press',
      muscleGroup: 'Quadriceps',
      secondaryMuscleGroup: 'Glutes',
      equipment: 'Machine',
      exerciseType: ExerciseType.COMPOUND,
      difficulty: ExerciseDifficulty.BEGINNER,
      status: ExerciseStatus.ACTIVE,
    },
  ]

  for (const exercise of exercises) {
    const existing = await prisma.exercise.findFirst({
      where: { name: exercise.name, deletedAt: null },
    })
    if (existing) {
      await prisma.exercise.update({ where: { id: existing.id }, data: exercise })
    } else {
      await prisma.exercise.create({ data: exercise })
    }
  }

  console.log('Seed completed: owner, membership plans, exercises')
}

main()
  .catch((e) => {
    console.error('Seed failed', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
