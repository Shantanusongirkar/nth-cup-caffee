-- CreateEnum
CREATE TYPE "MenuBadge" AS ENUM ('BESTSELLER', 'MUST_TRY', 'NEW');

-- AlterTable
ALTER TABLE "Cafe" ADD COLUMN     "allergens" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "badge" "MenuBadge",
ADD COLUMN     "calories" INTEGER,
ADD COLUMN     "isVeg" BOOLEAN;
