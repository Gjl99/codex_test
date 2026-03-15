import path from "path";
import { NextResponse } from "next/server";

import { FILE_SIZE_LIMIT_BYTES, FILE_SIZE_LIMIT_MB } from "@/lib/constants";
import {
  normalizeDirections,
  normalizeTags,
  parseJsonArrayField,
  toPaperRecord
} from "@/lib/papers";
import { prisma } from "@/lib/prisma";
import { paperFileStorage } from "@/lib/storage";

export const runtime = "nodejs";

function parseStringField(field: FormDataEntryValue | null): string {
  return typeof field === "string" ? field.trim() : "";
}

function inferTitleFromFileName(filename: string): string {
  return path
    .basename(filename, path.extname(filename))
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseOptionalYear(raw: string): number | null {
  if (!raw) {
    return null;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1900 || parsed > 2100) {
    return null;
  }
  return parsed;
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const maybeFile = formData.get("pdf");

    if (!(maybeFile instanceof File)) {
      return NextResponse.json({ message: "请先上传 PDF 文件。" }, { status: 400 });
    }

    const isPdf = maybeFile.type === "application/pdf" || maybeFile.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      return NextResponse.json({ message: "仅支持 PDF 文件上传。" }, { status: 400 });
    }

    if (maybeFile.size > FILE_SIZE_LIMIT_BYTES) {
      return NextResponse.json(
        { message: `文件过大，请上传小于 ${FILE_SIZE_LIMIT_MB}MB 的 PDF。` },
        { status: 400 }
      );
    }

    const providedTitle = parseStringField(formData.get("title"));
    const title = providedTitle || inferTitleFromFileName(maybeFile.name) || "Untitled Paper";
    const authors = parseStringField(formData.get("authors"));
    const year = parseOptionalYear(parseStringField(formData.get("year")));
    const venue = parseStringField(formData.get("venue"));
    const abstractText = parseStringField(formData.get("abstract"));
    const directions = normalizeDirections(parseJsonArrayField(formData.get("directions")));
    const customTags = normalizeTags(parseJsonArrayField(formData.get("customTags")));
    const aiSuggestedDirections = normalizeDirections(
      parseJsonArrayField(formData.get("aiSuggestedDirections"))
    );
    const aiSuggestionAccepted = parseStringField(formData.get("aiSuggestionAccepted")) === "true";

    const pdfPath = await paperFileStorage.savePdf(maybeFile);

    let duplicateWarning: string | null = null;
    if (year !== null) {
      const candidates = await prisma.paper.findMany({
        where: { year },
        select: { title: true },
        take: 40
      });
      const hasDuplicate = candidates.some(
        (item) => item.title.trim().toLocaleLowerCase() === title.trim().toLocaleLowerCase()
      );
      if (hasDuplicate) {
        duplicateWarning = "检测到可能重复论文（标题 + 年份相同）。";
      }
    }

    const created = await prisma.paper.create({
      data: {
        title,
        authors: authors || null,
        year,
        venue: venue || null,
        abstractText: abstractText || null,
        directions,
        customTags,
        pdfPath,
        aiSuggestedDirections,
        aiSuggestionAccepted
      }
    });

    return NextResponse.json({
      item: toPaperRecord(created),
      duplicateWarning
    });
  } catch {
    return NextResponse.json({ message: "上传失败，请检查表单后重试。" }, { status: 500 });
  }
}
