UPDATE "Order"
SET "orderType" = 'PARCEL'
WHERE "tableNumber" IS NULL OR btrim("tableNumber") = '';