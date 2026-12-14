-- CreateTable
CREATE TABLE "token_last_seen" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_id" TEXT NOT NULL,
    "seen_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "token_last_seen_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "token_last_seen_user_id_token_id_key" ON "token_last_seen"("user_id", "token_id");

-- AddForeignKey
ALTER TABLE "token_last_seen" ADD CONSTRAINT "token_last_seen_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_last_seen" ADD CONSTRAINT "token_last_seen_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;
