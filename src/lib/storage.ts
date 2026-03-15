import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";

const PDF_STORAGE_DIR = path.join(process.cwd(), "storage", "pdfs");

function sanitizeFileBaseName(name: string): string {
  return name
    .trim()
    .replace(/\.[^.]+$/, "")
    .replace(/[^\w\u4e00-\u9fa5-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

export interface PaperFileStorage {
  savePdf(file: File): Promise<string>;
}

class LocalDiskPaperStorage implements PaperFileStorage {
  async savePdf(file: File): Promise<string> {
    await mkdir(PDF_STORAGE_DIR, { recursive: true });
    const originalBaseName = sanitizeFileBaseName(file.name) || "paper";
    const fileName = `${Date.now()}-${randomUUID().slice(0, 8)}-${originalBaseName}.pdf`;
    const filePath = path.join(PDF_STORAGE_DIR, fileName);
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(filePath, buffer);
    return path.join("storage", "pdfs", fileName);
  }
}

export const paperFileStorage: PaperFileStorage = new LocalDiskPaperStorage();
