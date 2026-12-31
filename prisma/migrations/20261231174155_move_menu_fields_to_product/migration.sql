/*
  Warnings:

  - You are about to drop the column `allergens` on the `Cafe` table. All the data in the column will be lost.
  - You are about to drop the column `badge` on the `Cafe` table. All the data in the column will be lost.
  - You are about to drop the column `calories` on the `Cafe` table. All the data in the column will be lost.
  - You are about to drop the column `isVeg` on the `Cafe` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Cafe" DROP COLUMN "allergens",
DROP COLUMN "badge",
DROP COLUMN "calories",
DROP COLUMN "isVeg";

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "allergens" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "badge" "MenuBadge",
ADD COLUMN     "calories" INTEGER,
ADD COLUMN     "isVeg" BOOLEAN;
