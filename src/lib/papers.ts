import type { Paper } from "@prisma/client";

import type { PaperRecord, SortOption, TernaryFilter } from "@/lib/types";

interface PaperQueryFilter {
  keyword: string;
  directions: string[];
  customTags: string[];
  yearStart?: number;
  yearEnd?: number;
  hasPdf: TernaryFilter;
  aiAccepted: TernaryFilter;
  sort: SortOption;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

export function toPaperRecord(paper: Paper): PaperRecord {
  return {
    id: paper.id,
    title: paper.title,
    authors: paper.authors ?? "",
    year: paper.year ?? null,
    venue: paper.venue ?? null,
    abstract: paper.abstractText ?? null,
    directions: asStringArray(paper.directions),
    customTags: asStringArray(paper.customTags),
    pdfPath: paper.pdfPath ?? null,
    aiSuggestedDirections: asStringArray(paper.aiSuggestedDirections),
    aiSuggestionAccepted: paper.aiSuggestionAccepted,
    createdAt: paper.createdAt.toISOString(),
    updatedAt: paper.updatedAt.toISOString()
  };
}

function matchesFilter(record: PaperRecord, filter: PaperQueryFilter): boolean {
  const keyword = filter.keyword.trim().toLowerCase();
  if (keyword) {
    const searchable = [
      record.title,
      record.authors,
      record.abstract ?? "",
      record.customTags.join(" ")
    ]
      .join(" ")
      .toLowerCase();
    if (!searchable.includes(keyword)) {
      return false;
    }
  }

  if (
    filter.directions.length > 0 &&
    !record.directions.some((direction) => filter.directions.includes(direction))
  ) {
    return false;
  }

  if (
    filter.customTags.length > 0 &&
    !record.customTags.some((tag) => filter.customTags.includes(tag))
  ) {
    return false;
  }

  if (typeof filter.yearStart === "number") {
    if (record.year === null || record.year < filter.yearStart) {
      return false;
    }
  }

  if (typeof filter.yearEnd === "number") {
    if (record.year === null || record.year > filter.yearEnd) {
      return false;
    }
  }

  if (filter.hasPdf === "yes" && !record.pdfPath) {
    return false;
  }

  if (filter.hasPdf === "no" && record.pdfPath) {
    return false;
  }

  if (filter.aiAccepted === "yes" && !record.aiSuggestionAccepted) {
    return false;
  }

  if (filter.aiAccepted === "no" && record.aiSuggestionAccepted) {
    return false;
  }

  return true;
}

function compareNullableNumber(a: number | null, b: number | null, desc: boolean): number {
  if (a === null && b === null) {
    return 0;
  }
  if (a === null) {
    return 1;
  }
  if (b === null) {
    return -1;
  }
  return desc ? b - a : a - b;
}

export function applyFilters(records: PaperRecord[], filter: PaperQueryFilter): PaperRecord[] {
  const filtered = records.filter((record) => matchesFilter(record, filter));

  filtered.sort((a, b) => {
    switch (filter.sort) {
      case "oldest":
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      case "year_desc":
        return compareNullableNumber(a.year, b.year, true);
      case "year_asc":
        return compareNullableNumber(a.year, b.year, false);
      case "title_asc":
        return a.title.localeCompare(b.title, "zh-Hans");
      case "newest":
      default:
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
  });

  return filtered;
}

export function normalizeTags(tags: string[]): string[] {
  const set = new Set<string>();
  for (const tag of tags) {
    const next = tag.trim();
    if (!next) {
      continue;
    }
    set.add(next);
  }
  return Array.from(set);
}

export function normalizeDirections(directions: string[]): string[] {
  const set = new Set<string>();
  for (const direction of directions) {
    const next = direction.trim();
    if (!next) {
      continue;
    }
    set.add(next);
  }
  return Array.from(set);
}

export function parseJsonArrayField(field: FormDataEntryValue | null): string[] {
  if (typeof field !== "string" || !field.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(field);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
  } catch {
    return [];
  }
}
