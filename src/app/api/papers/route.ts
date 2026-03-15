import { NextResponse } from "next/server";

import { applyFilters, toPaperRecord } from "@/lib/papers";
import { prisma } from "@/lib/prisma";
import type { SortOption, TernaryFilter } from "@/lib/types";

export const runtime = "nodejs";

function parseYear(raw: string | null): number | undefined {
  if (!raw) {
    return undefined;
  }
  const value = Number(raw);
  if (!Number.isInteger(value)) {
    return undefined;
  }
  return value;
}

function parseSort(raw: string | null): SortOption {
  if (
    raw === "newest" ||
    raw === "oldest" ||
    raw === "year_desc" ||
    raw === "year_asc" ||
    raw === "title_asc"
  ) {
    return raw;
  }
  return "newest";
}

function parseTernary(raw: string | null): TernaryFilter {
  if (raw === "yes" || raw === "no") {
    return raw;
  }
  return "all";
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);

    const keyword = searchParams.get("keyword") ?? "";
    const directions = searchParams.getAll("direction");
    const customTags = searchParams.getAll("tag");
    const yearStart = parseYear(searchParams.get("yearStart"));
    const yearEnd = parseYear(searchParams.get("yearEnd"));
    const hasPdf = parseTernary(searchParams.get("hasPdf"));
    const aiAccepted = parseTernary(searchParams.get("aiAccepted"));
    const sort = parseSort(searchParams.get("sort"));

    const papers = await prisma.paper.findMany();
    const records = papers.map(toPaperRecord);
    const filtered = applyFilters(records, {
      keyword,
      directions,
      customTags,
      yearStart,
      yearEnd,
      hasPdf,
      aiAccepted,
      sort
    });

    const availableTags = Array.from(new Set(records.flatMap((record) => record.customTags))).sort(
      (a, b) => a.localeCompare(b, "zh-Hans")
    );

    return NextResponse.json({
      items: filtered,
      total: filtered.length,
      availableTags
    });
  } catch {
    return NextResponse.json({ message: "论文列表加载失败，请稍后重试。" }, { status: 500 });
  }
}
