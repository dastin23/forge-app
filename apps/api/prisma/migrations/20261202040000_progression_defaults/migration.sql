-- Phase 5: per-exercise progression configuration.

ALTER TABLE "Exercise"
    ADD COLUMN "weightIncrement" DECIMAL(10,2) NOT NULL DEFAULT 2.5,
    ADD COLUMN "progressionMinSessions" INTEGER NOT NULL DEFAULT 1;
