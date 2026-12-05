CREATE TABLE "AccessRequestLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccessRequestLimit_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "AccessRequestLimit_expiresAt_idx" ON "AccessRequestLimit"("expiresAt");
