-- CreateIndex
CREATE INDEX "passages_receiver_id_idx" ON "passages"("receiver_id");

-- CreateIndex
CREATE INDEX "passages_giver_id_idx" ON "passages"("giver_id");

-- CreateIndex
CREATE INDEX "stories_author_id_idx" ON "stories"("author_id");
