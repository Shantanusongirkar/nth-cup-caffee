/*
  Warnings:

  - A unique constraint covering the columns `[payuTxnId]` on the table `Order` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'PAYU';

-- AlterTable
ALTER TABLE "Cafe" ADD COLUMN     "taxRate" INTEGER NOT NULL DEFAULT 5;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "payuPaymentId" TEXT,
ADD COLUMN     "payuTxnId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Order_payuTxnId_key" ON "Order"("payuTxnId");
