-- Better Auth v1.6 persistent rate-limit storage for serverless Workers.
-- Counters are shared through D1 instead of resetting when an isolate is recycled.
CREATE TABLE IF NOT EXISTS "rateLimit" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "key" TEXT NOT NULL UNIQUE,
  "count" INTEGER NOT NULL,
  "lastRequest" INTEGER NOT NULL
);
