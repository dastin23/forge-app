-- Phase 6 (Body Metrics): member measurements and trend history.

CREATE TABLE "BodyMetric" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "measuredAt" DATE NOT NULL,
    "weightKg" DECIMAL(6,2) NOT NULL,
    "heightCm" DECIMAL(5,2) NOT NULL,
    "waistCm" DECIMAL(5,2),
    "chestCm" DECIMAL(5,2),
    "armsCm" DECIMAL(5,2),
    "thighCm" DECIMAL(5,2),
    "bodyFatPercent" DECIMAL(5,2),
    "notes" TEXT,
    "recordedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BodyMetric_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BodyMetric_memberId_measuredAt_key" ON "BodyMetric"("memberId", "measuredAt");
CREATE INDEX "BodyMetric_measuredAt_idx" ON "BodyMetric"("measuredAt");
CREATE INDEX "BodyMetric_memberId_measuredAt_idx" ON "BodyMetric"("memberId", "measuredAt");
CREATE INDEX "BodyMetric_recordedByUserId_idx" ON "BodyMetric"("recordedByUserId");

ALTER TABLE "BodyMetric"
    ADD CONSTRAINT "BodyMetric_memberId_fkey"
    FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BodyMetric"
    ADD CONSTRAINT "BodyMetric_recordedByUserId_fkey"
    FOREIGN KEY ("recordedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
