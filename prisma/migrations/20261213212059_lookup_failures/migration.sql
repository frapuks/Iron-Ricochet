-- CreateTable
CREATE TABLE "token_lookup_failures" (
    "id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_lookup_failures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "token_lookup_failures_device_id_created_at_idx" ON "token_lookup_failures"("device_id", "created_at");
