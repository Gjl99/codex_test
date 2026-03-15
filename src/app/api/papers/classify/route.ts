import { NextResponse } from "next/server";
import { z } from "zod";

import { classifyByHeuristic } from "@/lib/classifier";

export const runtime = "nodejs";

const requestSchema = z.object({
  title: z.string().optional().default(""),
  abstract: z.string().optional().default("")
});

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const payload = requestSchema.parse(json);
    const title = payload.title.trim();
    const abstractText = payload.abstract.trim();

    if (!title && !abstractText) {
      return NextResponse.json(
        { message: "请至少提供标题或摘要用于方向分类。" },
        { status: 400 }
      );
    }

    const suggestions = classifyByHeuristic(title, abstractText);
    return NextResponse.json({
      suggestions,
      source: "heuristic-v1"
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ message: "分类请求参数格式不正确。" }, { status: 400 });
    }

    return NextResponse.json({ message: "方向分类暂时不可用，请稍后重试。" }, { status: 500 });
  }
}
