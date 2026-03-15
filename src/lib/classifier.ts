import { DEFAULT_DIRECTIONS } from "@/lib/constants";
import type { ClassificationSuggestion } from "@/lib/types";

const KEYWORDS: Record<string, string[]> = {
  NLP: ["language", "llm", "nlp", "token", "prompt", "translation", "dialog", "文本"],
  "Computer Vision": ["vision", "image", "detection", "segmentation", "video", "视觉", "图像"],
  Multimodal: ["multimodal", "cross-modal", "audio-visual", "图文", "多模态", "speech-image"],
  Recommendation: ["recommend", "ctr", "ranking", "recsys", "推荐"],
  "Data Mining": ["graph mining", "mining", "pattern", "knowledge graph", "数据挖掘"],
  "Machine Learning": ["learning", "training", "optimization", "model", "regression", "classification"],
  Systems: ["distributed", "latency", "throughput", "cache", "scheduler", "系统"],
  Database: ["database", "sql", "query", "index", "transaction", "数据库"],
  Security: ["security", "attack", "defense", "encryption", "privacy", "安全", "隐私"],
  Robotics: ["robot", "manipulation", "control", "navigation", "机器人"],
  HCI: ["interaction", "interface", "usability", "human", "hci", "交互"],
  Theory: ["theorem", "proof", "complexity", "bound", "theoretical", "理论"],
  Other: []
};

export function classifyByHeuristic(title: string, abstractText: string): ClassificationSuggestion[] {
  const text = `${title} ${abstractText}`.toLowerCase();
  const scored = DEFAULT_DIRECTIONS.map((direction) => {
    if (direction === "Other") {
      return { direction, score: 0 };
    }

    const score = (KEYWORDS[direction] ?? []).reduce((sum, keyword) => {
      return sum + (text.includes(keyword.toLowerCase()) ? 1 : 0);
    }, 0);

    return { direction, score };
  });

  const sorted = scored.sort((a, b) => b.score - a.score);
  const bestScore = sorted[0]?.score ?? 0;

  if (bestScore <= 0) {
    return [
      { direction: "Machine Learning", confidence: 0.52 },
      { direction: "Other", confidence: 0.48 }
    ];
  }

  return sorted
    .filter((entry) => entry.score > 0)
    .slice(0, 3)
    .map((entry, idx) => {
      const relative = entry.score / bestScore;
      const confidence = Math.max(0.35, Math.min(0.92 - idx * 0.08, 0.45 + relative * 0.5));
      return {
        direction: entry.direction,
        confidence: Number(confidence.toFixed(2))
      };
    });
}
