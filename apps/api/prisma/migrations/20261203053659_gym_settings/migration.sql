-- CreateTable
CREATE TABLE "GymSetting" (
    "id" TEXT NOT NULL,
    "gymName" TEXT NOT NULL DEFAULT 'FORGE',
    "gymTagline" TEXT,
    "gymAddress" TEXT,
    "gymPhone" TEXT,
    "gymEmail" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Jakarta',
    "membershipReminderDays" TEXT NOT NULL DEFAULT '7,3,1,0',
    "attendanceQrTtlSeconds" INTEGER NOT NULL DEFAULT 300,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GymSetting_pkey" PRIMARY KEY ("id")
);
