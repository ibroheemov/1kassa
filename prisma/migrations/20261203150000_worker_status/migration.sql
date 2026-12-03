-- Heartbeat of background workers (the @CardXabarBot card listener).
CREATE TABLE "WorkerStatus" (
    "id" TEXT NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    "lastMessageId" INTEGER,
    "lastMessageAt" TIMESTAMP(3),
    "lastError" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkerStatus_pkey" PRIMARY KEY ("id")
);
