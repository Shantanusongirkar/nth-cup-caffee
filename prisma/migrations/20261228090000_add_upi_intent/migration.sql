ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'UPI_INTENT';

ALTER TABLE "Order"
  ADD COLUMN "upiIntentTxnId" TEXT,
  ADD COLUMN "upiIntentVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "upiIntentVerifiedByUserId" TEXT,
  ADD COLUMN "idempotencyKey" TEXT,
  ADD COLUMN "requestFingerprint" TEXT;

CREATE UNIQUE INDEX "Order_upiIntentTxnId_key" ON "Order"("upiIntentTxnId");
CREATE UNIQUE INDEX "Order_idempotencyKey_key" ON "Order"("idempotencyKey");
