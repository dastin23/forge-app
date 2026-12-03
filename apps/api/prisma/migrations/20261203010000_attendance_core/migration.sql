-- Phase 6 (Attendance core): manual gym check-in records.

CREATE TYPE "AttendanceMethod" AS ENUM ('MANUAL', 'QR', 'SELF');

CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "attendanceDate" DATE NOT NULL,
    "checkInAt" TIMESTAMP(3) NOT NULL,
    "checkOutAt" TIMESTAMP(3),
    "method" "AttendanceMethod" NOT NULL DEFAULT 'MANUAL',
    "recordedByUserId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Attendance_memberId_attendanceDate_key" ON "Attendance"("memberId", "attendanceDate");
CREATE INDEX "Attendance_attendanceDate_idx" ON "Attendance"("attendanceDate");
CREATE INDEX "Attendance_checkInAt_idx" ON "Attendance"("checkInAt");
CREATE INDEX "Attendance_memberId_checkInAt_idx" ON "Attendance"("memberId", "checkInAt");
CREATE INDEX "Attendance_recordedByUserId_idx" ON "Attendance"("recordedByUserId");

ALTER TABLE "Attendance"
    ADD CONSTRAINT "Attendance_memberId_fkey"
    FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Attendance"
    ADD CONSTRAINT "Attendance_recordedByUserId_fkey"
    FOREIGN KEY ("recordedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
