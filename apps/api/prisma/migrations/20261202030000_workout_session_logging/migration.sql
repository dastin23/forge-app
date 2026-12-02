-- Phase 4: workout session snapshot fields and set logging targets.

ALTER TABLE "WorkoutSession"
    ADD COLUMN "dayOrder" INTEGER,
    ADD COLUMN "dayName" TEXT;

ALTER TABLE "WorkoutExerciseLog"
    ADD COLUMN "exerciseName" TEXT,
    ADD COLUMN "targetSets" INTEGER,
    ADD COLUMN "targetRepsMin" INTEGER,
    ADD COLUMN "targetRepsMax" INTEGER,
    ADD COLUMN "targetWeight" DECIMAL(10,2),
    ADD COLUMN "targetRpe" DECIMAL(3,1),
    ADD COLUMN "restSeconds" INTEGER,
    ADD COLUMN "substitutedFromExerciseId" TEXT,
    ADD COLUMN "substitutedFromName" TEXT;
