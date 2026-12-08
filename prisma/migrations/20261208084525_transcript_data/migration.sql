-- AlterTable
ALTER TABLE "Application" ADD COLUMN "transcriptData" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Criterion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "category" TEXT NOT NULL DEFAULT 'ALL',
    "name" TEXT NOT NULL,
    "weight" REAL NOT NULL DEFAULT 1,
    "minScore" INTEGER NOT NULL DEFAULT 0,
    "maxScore" INTEGER NOT NULL DEFAULT 10,
    "order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Criterion_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Criterion" ("eventId", "id", "maxScore", "minScore", "name", "order", "scope", "source", "weight") SELECT "eventId", "id", "maxScore", "minScore", "name", "order", "scope", "source", "weight" FROM "Criterion";
DROP TABLE "Criterion";
ALTER TABLE "new_Criterion" RENAME TO "Criterion";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
