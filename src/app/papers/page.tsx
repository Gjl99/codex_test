"use client";

import {
  type ChangeEvent,
  type FormEvent,
  startTransition,
  useDeferredValue,
  useEffect,
  useState
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { DEFAULT_DIRECTIONS, FILE_SIZE_LIMIT_BYTES, FILE_SIZE_LIMIT_MB } from "@/lib/constants";
import type {
  ClassificationSuggestion,
  PaperFilterState,
  PaperListResponse,
  PaperRecord,
  PaperUploadForm,
  SortOption,
  TernaryFilter
} from "@/lib/types";

import styles from "./page.module.css";

const DEFAULT_FILTERS: PaperFilterState = {
  keyword: "",
  directions: [],
  customTags: [],
  yearStart: "",
  yearEnd: "",
  hasPdf: "all",
  aiAccepted: "all",
  sort: "newest"
};

const SORT_OPTIONS: { label: string; value: SortOption }[] = [
  { label: "按上传时间（新到旧）", value: "newest" },
  { label: "按上传时间（旧到新）", value: "oldest" },
  { label: "按年份（高到低）", value: "year_desc" },
  { label: "按年份（低到高）", value: "year_asc" },
  { label: "按标题 A-Z", value: "title_asc" }
];

const TERNARY_OPTIONS: { label: string; value: TernaryFilter }[] = [
  { label: "全部", value: "all" },
  { label: "是", value: "yes" },
  { label: "否", value: "no" }
];

const EMPTY_UPLOAD_FORM: PaperUploadForm = {
  title: "",
  authors: "",
  year: "",
  venue: "",
  abstract: "",
  directions: [],
  customTags: [],
  aiSuggestionAccepted: false
};

function dedupeStrings(values: string[]): string[] {
  return Array.from(new Set(values.map((item) => item.trim()).filter(Boolean)));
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

function readFiltersFromUrl(searchParams: Pick<URLSearchParams, "get" | "getAll">): PaperFilterState {
  return {
    keyword: searchParams.get("keyword") ?? "",
    directions: dedupeStrings(searchParams.getAll("direction")),
    customTags: dedupeStrings(searchParams.getAll("tag")),
    yearStart: searchParams.get("yearStart") ?? "",
    yearEnd: searchParams.get("yearEnd") ?? "",
    hasPdf: parseTernary(searchParams.get("hasPdf")),
    aiAccepted: parseTernary(searchParams.get("aiAccepted")),
    sort: parseSort(searchParams.get("sort"))
  };
}

function buildSearchParams(filters: PaperFilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.keyword.trim()) {
    params.set("keyword", filters.keyword.trim());
  }
  for (const direction of filters.directions) {
    params.append("direction", direction);
  }
  for (const tag of filters.customTags) {
    params.append("tag", tag);
  }
  if (filters.yearStart.trim()) {
    params.set("yearStart", filters.yearStart.trim());
  }
  if (filters.yearEnd.trim()) {
    params.set("yearEnd", filters.yearEnd.trim());
  }
  if (filters.hasPdf !== "all") {
    params.set("hasPdf", filters.hasPdf);
  }
  if (filters.aiAccepted !== "all") {
    params.set("aiAccepted", filters.aiAccepted);
  }
  if (filters.sort !== "newest") {
    params.set("sort", filters.sort);
  }
  return params;
}

function filtersEqual(a: PaperFilterState, b: PaperFilterState): boolean {
  return (
    a.keyword === b.keyword &&
    a.yearStart === b.yearStart &&
    a.yearEnd === b.yearEnd &&
    a.hasPdf === b.hasPdf &&
    a.aiAccepted === b.aiAccepted &&
    a.sort === b.sort &&
    a.directions.length === b.directions.length &&
    a.customTags.length === b.customTags.length &&
    a.directions.every((item, index) => item === b.directions[index]) &&
    a.customTags.every((item, index) => item === b.customTags[index])
  );
}

function inferMetaFromFileName(name: string): { title: string; year: string; source: string } {
  const title = name
    .replace(/\.pdf$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const matchedYear = title.match(/\b(19|20)\d{2}\b/);
  return {
    title,
    year: matchedYear?.[0] ?? "",
    source: "文件名规则（可手动修改）"
  };
}

function createPreview(text: string | null, maxLength = 88): string {
  if (!text) {
    return "暂无摘要";
  }
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}...`;
}

function formatDate(input: string): string {
  return new Date(input).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
}

export default function PapersPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState<PaperFilterState>(() => readFiltersFromUrl(searchParams));
  const deferredKeyword = useDeferredValue(filters.keyword);
  const [papers, setPapers] = useState<PaperRecord[]>([]);
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [uploadOpen, setUploadOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const effectiveFilters: PaperFilterState = {
    ...filters,
    keyword: deferredKeyword
  };
  const fetchSignature = JSON.stringify(effectiveFilters);

  useEffect(() => {
    const fromUrl = readFiltersFromUrl(searchParams);
    setFilters((previous) => (filtersEqual(previous, fromUrl) ? previous : fromUrl));
  }, [searchParams]);

  useEffect(() => {
    const parsedFilters = JSON.parse(fetchSignature) as PaperFilterState;
    const params = buildSearchParams(parsedFilters);
    const queryString = params.toString();
    const nextUrl = queryString ? `${pathname}?${queryString}` : pathname;

    startTransition(() => {
      router.replace(nextUrl, { scroll: false });
    });

    const controller = new AbortController();
    setLoading(true);
    setErrorMessage("");

    fetch(`/api/papers?${queryString}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          const failed = await response.json().catch(() => ({}));
          throw new Error(failed.message ?? "论文列表加载失败。");
        }
        return response.json() as Promise<PaperListResponse>;
      })
      .then((data) => {
        setPapers(data.items);
        setAvailableTags(data.availableTags);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setErrorMessage(error instanceof Error ? error.message : "请求失败，请稍后重试。");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [fetchSignature, pathname, refreshTick, router]);

  function updateFilter<K extends keyof PaperFilterState>(key: K, value: PaperFilterState[K]) {
    setFilters((previous) => ({ ...previous, [key]: value }));
  }

  function toggleFilterItem(key: "directions" | "customTags", value: string) {
    setFilters((previous) => {
      const exists = previous[key].includes(value);
      const nextValues = exists
        ? previous[key].filter((item) => item !== value)
        : [...previous[key], value];
      return { ...previous, [key]: nextValues };
    });
  }

  function resetFilters() {
    setFilters(DEFAULT_FILTERS);
  }

  function toggleExpand(id: string) {
    setExpanded((previous) => ({ ...previous, [id]: !previous[id] }));
  }

  function onUploaded() {
    setRefreshTick((value) => value + 1);
    setUploadOpen(false);
  }

  return (
    <main className={styles.pageShell}>
      <section className={styles.heroBar}>
        <div>
          <p className={styles.badge}>Research OS · v1</p>
          <h1 className={styles.heroTitle}>我的论文工作台</h1>
          <p className={styles.heroSubtitle}>
            上传 PDF，AI 推荐方向，基于固定方向与自定义标签快速筛选。
          </p>
        </div>
        <div className={styles.heroActions}>
          <input
            className={styles.searchInput}
            placeholder="搜索标题 / 作者 / 摘要 / 标签"
            value={filters.keyword}
            onChange={(event) => updateFilter("keyword", event.target.value)}
          />
          <select
            className={styles.select}
            value={filters.sort}
            onChange={(event) => updateFilter("sort", event.target.value as SortOption)}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button className={styles.primaryButton} onClick={() => setUploadOpen(true)} type="button">
            上传论文
          </button>
        </div>
      </section>

      <section className={styles.contentGrid}>
        <aside className={styles.sidebar}>
          <div className={styles.panelHeader}>
            <h2>筛选条件</h2>
            <button className={styles.linkButton} onClick={resetFilters} type="button">
              重置
            </button>
          </div>

          <div className={styles.filterGroup}>
            <p className={styles.filterLabel}>固定研究方向</p>
            <div className={styles.checkList}>
              {DEFAULT_DIRECTIONS.map((direction) => {
                const checked = filters.directions.includes(direction);
                return (
                  <label className={styles.checkItem} key={direction}>
                    <input
                      checked={checked}
                      type="checkbox"
                      onChange={() => toggleFilterItem("directions", direction)}
                    />
                    <span>{direction}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className={styles.filterGroup}>
            <p className={styles.filterLabel}>自定义标签（命中任一）</p>
            {availableTags.length === 0 ? (
              <p className={styles.helper}>上传后会自动沉淀可筛选标签</p>
            ) : (
              <div className={styles.tagCloud}>
                {availableTags.map((tag) => {
                  const active = filters.customTags.includes(tag);
                  return (
                    <button
                      className={active ? styles.tagChipActive : styles.tagChip}
                      key={tag}
                      onClick={() => toggleFilterItem("customTags", tag)}
                      type="button"
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className={styles.filterGroup}>
            <p className={styles.filterLabel}>年份区间</p>
            <div className={styles.rowTwo}>
              <input
                className={styles.input}
                placeholder="起始年"
                type="number"
                value={filters.yearStart}
                onChange={(event) => updateFilter("yearStart", event.target.value)}
              />
              <input
                className={styles.input}
                placeholder="结束年"
                type="number"
                value={filters.yearEnd}
                onChange={(event) => updateFilter("yearEnd", event.target.value)}
              />
            </div>
          </div>

          <div className={styles.filterGroup}>
            <p className={styles.filterLabel}>是否有 PDF</p>
            <select
              className={styles.select}
              value={filters.hasPdf}
              onChange={(event) => updateFilter("hasPdf", event.target.value as TernaryFilter)}
            >
              {TERNARY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.filterGroup}>
            <p className={styles.filterLabel}>是否采纳 AI 建议</p>
            <select
              className={styles.select}
              value={filters.aiAccepted}
              onChange={(event) => updateFilter("aiAccepted", event.target.value as TernaryFilter)}
            >
              {TERNARY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </aside>

        <section className={styles.mainPanel}>
          <div className={styles.panelHeader}>
            <h2>论文列表</h2>
            <p className={styles.helper}>{loading ? "加载中..." : `共 ${papers.length} 篇`}</p>
          </div>

          {errorMessage ? <p className={styles.errorText}>{errorMessage}</p> : null}

          {!loading && papers.length === 0 ? (
            <div className={styles.emptyState}>
              <h3>还没有匹配的论文</h3>
              <p>你可以先上传第一篇论文，或者调整左侧筛选条件。</p>
              <button className={styles.primaryButton} onClick={() => setUploadOpen(true)} type="button">
                上传第一篇论文
              </button>
            </div>
          ) : null}

          {papers.length > 0 ? (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>标题 / 摘要</th>
                    <th>作者</th>
                    <th>年份</th>
                    <th>方向</th>
                    <th>标签</th>
                    <th>AI采纳</th>
                    <th>上传时间</th>
                  </tr>
                </thead>
                <tbody>
                  {papers.map((paper) => {
                    const isExpanded = expanded[paper.id] ?? false;
                    return (
                      <tr key={paper.id}>
                        <td>
                          <strong>{paper.title}</strong>
                          <p className={styles.preview}>{createPreview(paper.abstract)}</p>
                          <button
                            className={styles.linkButton}
                            onClick={() => toggleExpand(paper.id)}
                            type="button"
                          >
                            {isExpanded ? "收起详情" : "展开详情"}
                          </button>
                          {isExpanded ? (
                            <div className={styles.expandBlock}>
                              <p>
                                <strong>会议/期刊：</strong>
                                {paper.venue || "未填写"}
                              </p>
                              <p>
                                <strong>PDF：</strong>
                                {paper.pdfPath ? `已保存 (${paper.pdfPath})` : "无"}
                              </p>
                              <p>
                                <strong>完整摘要：</strong>
                                {paper.abstract || "暂无摘要"}
                              </p>
                            </div>
                          ) : null}
                        </td>
                        <td>{paper.authors || "未填写"}</td>
                        <td>{paper.year ?? "-"}</td>
                        <td>
                          <div className={styles.inlineTags}>
                            {paper.directions.length > 0 ? (
                              paper.directions.map((direction) => (
                                <span className={styles.softTag} key={`${paper.id}-${direction}`}>
                                  {direction}
                                </span>
                              ))
                            ) : (
                              <span className={styles.placeholder}>未标注</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className={styles.inlineTags}>
                            {paper.customTags.length > 0 ? (
                              paper.customTags.map((tag) => (
                                <span className={styles.softTag} key={`${paper.id}-${tag}`}>
                                  {tag}
                                </span>
                              ))
                            ) : (
                              <span className={styles.placeholder}>无</span>
                            )}
                          </div>
                        </td>
                        <td>{paper.aiSuggestionAccepted ? "是" : "否"}</td>
                        <td>{formatDate(paper.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      </section>

      <UploadDrawer isOpen={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={onUploaded} />
    </main>
  );
}

function UploadDrawer({
  isOpen,
  onClose,
  onUploaded
}: {
  isOpen: boolean;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [file, setFile] = useState<File | null>(null);
  const [metaSource, setMetaSource] = useState("等待文件解析");
  const [form, setForm] = useState<PaperUploadForm>(EMPTY_UPLOAD_FORM);
  const [tagDraft, setTagDraft] = useState("");
  const [suggestions, setSuggestions] = useState<ClassificationSuggestion[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [classifying, setClassifying] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setStep(1);
      setFile(null);
      setMetaSource("等待文件解析");
      setForm(EMPTY_UPLOAD_FORM);
      setTagDraft("");
      setSuggestions([]);
      setErrorMessage("");
      setSuccessMessage("");
      setLoading(false);
      setClassifying(false);
    }
  }, [isOpen]);

  function updateForm<K extends keyof PaperUploadForm>(key: K, value: PaperUploadForm[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function toggleDirection(direction: string) {
    setForm((previous) => {
      const exists = previous.directions.includes(direction);
      const nextDirections = exists
        ? previous.directions.filter((item) => item !== direction)
        : [...previous.directions, direction];
      return { ...previous, directions: nextDirections };
    });
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0] ?? null;
    setErrorMessage("");
    setSuccessMessage("");

    if (nextFile && !(nextFile.type === "application/pdf" || nextFile.name.toLowerCase().endsWith(".pdf"))) {
      setFile(null);
      setErrorMessage("仅支持 PDF 文件。");
      return;
    }

    if (nextFile && nextFile.size > FILE_SIZE_LIMIT_BYTES) {
      setFile(null);
      setErrorMessage(`文件过大，请上传小于 ${FILE_SIZE_LIMIT_MB}MB 的 PDF。`);
      return;
    }

    setFile(nextFile);

    if (nextFile) {
      const inferred = inferMetaFromFileName(nextFile.name);
      setMetaSource(inferred.source);
      setForm((previous) => ({
        ...previous,
        title: previous.title || inferred.title,
        year: previous.year || inferred.year
      }));
    } else {
      setMetaSource("等待文件解析");
    }
  }

  function gotoNextStep() {
    if (!file) {
      setErrorMessage("请先选择一个 PDF 文件。");
      return;
    }
    setErrorMessage("");
    setStep(2);
  }

  function addTagFromDraft() {
    const chunks = tagDraft
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (chunks.length === 0) {
      return;
    }
    setForm((previous) => ({
      ...previous,
      customTags: dedupeStrings([...previous.customTags, ...chunks])
    }));
    setTagDraft("");
  }

  function removeTag(tag: string) {
    setForm((previous) => ({
      ...previous,
      customTags: previous.customTags.filter((item) => item !== tag)
    }));
  }

  async function runClassification() {
    if (!form.title.trim() && !form.abstract.trim()) {
      setErrorMessage("请先填写标题或摘要后再请求 AI 建议。");
      return;
    }

    setClassifying(true);
    setErrorMessage("");

    try {
      const response = await fetch("/api/papers/classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title.trim(),
          abstract: form.abstract.trim()
        })
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.message ?? "AI 分类请求失败。");
      }

      const nextSuggestions = Array.isArray(payload.suggestions)
        ? (payload.suggestions as ClassificationSuggestion[])
        : [];
      setSuggestions(nextSuggestions);
      if (nextSuggestions.length > 0) {
        setForm((previous) => ({
          ...previous,
          aiSuggestionAccepted: previous.aiSuggestionAccepted || false
        }));
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "AI 分类请求失败。");
    } finally {
      setClassifying(false);
    }
  }

  function toggleSuggestionDirection(direction: string) {
    setForm((previous) => {
      const exists = previous.directions.includes(direction);
      const nextDirections = exists
        ? previous.directions.filter((item) => item !== direction)
        : [...previous.directions, direction];
      const usedSuggestion = suggestions.some((suggestion) =>
        nextDirections.includes(suggestion.direction)
      );
      return {
        ...previous,
        directions: nextDirections,
        aiSuggestionAccepted: usedSuggestion
      };
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!file) {
      setErrorMessage("未检测到 PDF 文件，请返回第一步重新选择。");
      return;
    }

    if (!form.title.trim()) {
      setErrorMessage("标题不能为空。");
      return;
    }

    setLoading(true);

    try {
      const body = new FormData();
      body.append("pdf", file);
      body.append("title", form.title.trim());
      body.append("authors", form.authors.trim());
      body.append("year", form.year.trim());
      body.append("venue", form.venue.trim());
      body.append("abstract", form.abstract.trim());
      body.append("directions", JSON.stringify(form.directions));
      body.append("customTags", JSON.stringify(form.customTags));
      body.append(
        "aiSuggestedDirections",
        JSON.stringify(suggestions.map((suggestion) => suggestion.direction))
      );
      body.append("aiSuggestionAccepted", String(form.aiSuggestionAccepted));

      const response = await fetch("/api/papers/upload", {
        method: "POST",
        body
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.message ?? "上传失败。");
      }

      const weakDup = payload.duplicateWarning as string | null | undefined;
      const finalMessage = weakDup ? `上传成功；${weakDup}` : "上传成功，论文已进入列表。";
      setSuccessMessage(finalMessage);
      onUploaded();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "上传失败，请稍后重试。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={isOpen ? styles.drawerBackdropOpen : styles.drawerBackdrop} onClick={onClose}>
      <aside
        className={isOpen ? styles.drawerOpen : styles.drawer}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.drawerHeader}>
          <h3>上传论文</h3>
          <button className={styles.linkButton} onClick={onClose} type="button">
            关闭
          </button>
        </div>

        <div className={styles.steps}>
          <span className={step === 1 ? styles.stepActive : styles.step}>1. 上传 PDF</span>
          <span className={step === 2 ? styles.stepActive : styles.step}>2. 信息确认</span>
        </div>

        {step === 1 ? (
          <section className={styles.stepPanel}>
            <label className={styles.filterLabel}>选择 PDF 文件</label>
            <input accept=".pdf,application/pdf" className={styles.input} type="file" onChange={onFileChange} />
            <p className={styles.helper}>仅支持 PDF，单文件大小建议不超过 30MB。</p>
            <p className={styles.helper}>
              元数据来源：<strong>{metaSource}</strong>
            </p>
            {file ? (
              <p className={styles.helper}>
                已选文件：{file.name}（{Math.round(file.size / 1024)} KB）
              </p>
            ) : null}

            {errorMessage ? <p className={styles.errorText}>{errorMessage}</p> : null}

            <div className={styles.rowEnd}>
              <button className={styles.primaryButton} onClick={gotoNextStep} type="button">
                下一步
              </button>
            </div>
          </section>
        ) : (
          <form className={styles.stepPanel} onSubmit={onSubmit}>
            <div className={styles.formGrid}>
              <label>
                标题 *
                <input
                  className={styles.input}
                  value={form.title}
                  onChange={(event) => updateForm("title", event.target.value)}
                />
              </label>
              <label>
                作者
                <input
                  className={styles.input}
                  placeholder="多个作者可用逗号分隔"
                  value={form.authors}
                  onChange={(event) => updateForm("authors", event.target.value)}
                />
              </label>
              <label>
                年份
                <input
                  className={styles.input}
                  placeholder="例如 2025"
                  type="number"
                  value={form.year}
                  onChange={(event) => updateForm("year", event.target.value)}
                />
              </label>
              <label>
                会议 / 期刊
                <input
                  className={styles.input}
                  value={form.venue}
                  onChange={(event) => updateForm("venue", event.target.value)}
                />
              </label>
            </div>

            <label>
              摘要
              <textarea
                className={styles.textarea}
                rows={5}
                value={form.abstract}
                onChange={(event) => updateForm("abstract", event.target.value)}
              />
            </label>

            <div className={styles.rowBetween}>
              <p className={styles.filterLabel}>固定研究方向</p>
              <button
                className={styles.linkButton}
                disabled={classifying}
                onClick={runClassification}
                type="button"
              >
                {classifying ? "分类中..." : "AI 建议方向"}
              </button>
            </div>

            <div className={styles.directionGrid}>
              {DEFAULT_DIRECTIONS.map((direction) => {
                const checked = form.directions.includes(direction);
                return (
                  <label className={styles.checkItem} key={direction}>
                    <input checked={checked} type="checkbox" onChange={() => toggleDirection(direction)} />
                    <span>{direction}</span>
                  </label>
                );
              })}
            </div>

            {suggestions.length > 0 ? (
              <div className={styles.suggestionPanel}>
                <p className={styles.helper}>AI 建议（可点击加入或移出方向）</p>
                <div className={styles.tagCloud}>
                  {suggestions.map((suggestion) => {
                    const active = form.directions.includes(suggestion.direction);
                    return (
                      <button
                        className={active ? styles.tagChipActive : styles.tagChip}
                        key={suggestion.direction}
                        onClick={() => toggleSuggestionDirection(suggestion.direction)}
                        type="button"
                      >
                        {suggestion.direction} · {Math.round(suggestion.confidence * 100)}%
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <label className={styles.checkItem}>
              <input
                checked={form.aiSuggestionAccepted}
                type="checkbox"
                onChange={(event) => updateForm("aiSuggestionAccepted", event.target.checked)}
              />
              <span>本次上传采纳了 AI 方向建议</span>
            </label>

            <div>
              <p className={styles.filterLabel}>自定义标签</p>
              <div className={styles.rowTwo}>
                <input
                  className={styles.input}
                  placeholder="输入标签，支持逗号分隔"
                  value={tagDraft}
                  onChange={(event) => setTagDraft(event.target.value)}
                />
                <button className={styles.secondaryButton} onClick={addTagFromDraft} type="button">
                  添加
                </button>
              </div>
              <div className={styles.tagCloud}>
                {form.customTags.map((tag) => (
                  <button
                    className={styles.tagChipActive}
                    key={tag}
                    onClick={() => removeTag(tag)}
                    type="button"
                  >
                    {tag} ×
                  </button>
                ))}
              </div>
            </div>

            {errorMessage ? <p className={styles.errorText}>{errorMessage}</p> : null}
            {successMessage ? <p className={styles.successText}>{successMessage}</p> : null}

            <div className={styles.rowBetween}>
              <button className={styles.secondaryButton} onClick={() => setStep(1)} type="button">
                返回上一步
              </button>
              <button className={styles.primaryButton} disabled={loading} type="submit">
                {loading ? "提交中..." : "保存论文"}
              </button>
            </div>
          </form>
        )}
      </aside>
    </div>
  );
}
