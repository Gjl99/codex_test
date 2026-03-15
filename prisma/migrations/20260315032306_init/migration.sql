-- CreateTable
CREATE TABLE "Paper" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "authors" TEXT,
    "year" INTEGER,
    "venue" TEXT,
    "abstractText" TEXT,
    "directions" JSONB NOT NULL,
    "customTags" JSONB NOT NULL,
    "pdfPath" TEXT,
    "aiSuggestedDirections" JSONB NOT NULL,
    "aiSuggestionAccepted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "Paper_title_year_idx" ON "Paper"("title", "year");

-- CreateIndex
CREATE INDEX "Paper_createdAt_idx" ON "Paper"("createdAt");
