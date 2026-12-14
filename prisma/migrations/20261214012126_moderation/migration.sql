/*
  Warnings:

  - You are about to drop the column `report_id` on the `moderation_decisions` table. All the data in the column will be lost.
  - You are about to drop the column `author_id` on the `reports` table. All the data in the column will be lost.
  - You are about to drop the column `browser_fingerprint` on the `reports` table. All the data in the column will be lost.
  - Added the required column `device_id` to the `reports` table without a default value. This is not possible if the table is not empty.
  - Added the required column `locale` to the `reports` table without a default value. This is not possible if the table is not empty.
  - Added the required column `passage_id` to the `reports` table without a default value. This is not possible if the table is not empty.
  - Added the required column `reporter_key` to the `reports` table without a default value. This is not possible if the table is not empty.
  - Added the required column `subject_holder_id` to the `reports` table without a default value. This is not possible if the table is not empty.

*/
-- AlterEnum
ALTER TYPE "moderation_action" ADD VALUE 'RESTORE';

-- DropForeignKey
ALTER TABLE "moderation_decisions" DROP CONSTRAINT "moderation_decisions_report_id_fkey";

-- DropForeignKey
ALTER TABLE "reports" DROP CONSTRAINT "reports_author_id_fkey";

-- AlterTable
ALTER TABLE "holders" ADD COLUMN     "pseudonym_masked" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "moderation_decisions" DROP COLUMN "report_id",
ADD COLUMN     "subject_name" TEXT,
ADD COLUMN     "target_id" TEXT,
ADD COLUMN     "target_type" "report_target_type",
ADD COLUMN     "token_code" TEXT;

-- AlterTable
ALTER TABLE "reports" DROP COLUMN "author_id",
DROP COLUMN "browser_fingerprint",
ADD COLUMN     "decision_id" TEXT,
ADD COLUMN     "device_id" TEXT NOT NULL,
ADD COLUMN     "locale" "locale" NOT NULL,
ADD COLUMN     "passage_id" TEXT NOT NULL,
ADD COLUMN     "reporter_key" TEXT NOT NULL,
ADD COLUMN     "reporter_user_id" TEXT,
ADD COLUMN     "resolved_at" TIMESTAMP(3),
ADD COLUMN     "story_id" TEXT,
ADD COLUMN     "subject_holder_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "pseudonym_masked" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "moderation_decisions_created_at_idx" ON "moderation_decisions"("created_at");

-- CreateIndex
CREATE INDEX "reports_reporter_key_created_at_idx" ON "reports"("reporter_key", "created_at");

-- CreateIndex
CREATE INDEX "reports_device_id_created_at_idx" ON "reports"("device_id", "created_at");

-- CreateIndex
CREATE INDEX "reports_subject_holder_id_idx" ON "reports"("subject_holder_id");

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "stories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_passage_id_fkey" FOREIGN KEY ("passage_id") REFERENCES "passages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_subject_holder_id_fkey" FOREIGN KEY ("subject_holder_id") REFERENCES "holders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_user_id_fkey" FOREIGN KEY ("reporter_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_decision_id_fkey" FOREIGN KEY ("decision_id") REFERENCES "moderation_decisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
