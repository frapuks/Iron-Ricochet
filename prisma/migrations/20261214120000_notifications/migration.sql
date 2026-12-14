-- Dev-only rows (no production data yet): the new NOT NULL column has no backfill.
DELETE FROM "token_subscriptions";

-- AlterTable
ALTER TABLE "token_subscriptions" ADD COLUMN     "unsubscribe_key" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_created_at_idx" ON "notifications"("created_at");

-- CreateIndex
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "token_subscriptions_unsubscribe_key_key" ON "token_subscriptions"("unsubscribe_key");

