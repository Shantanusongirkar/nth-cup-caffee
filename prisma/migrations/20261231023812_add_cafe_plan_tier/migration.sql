-- CreateEnum
CREATE TYPE "PlanTier" AS ENUM ('BASIC', 'PREMIUM');

-- AlterTable
ALTER TABLE "Cafe" ADD COLUMN     "planTier" "PlanTier" NOT NULL DEFAULT 'BASIC';
