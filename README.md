# 论文上传与方向筛选平台（一期）

面向个人研究者的 `Next.js` 全栈页面，支持：

- 上传论文 PDF
- 手动补充论文元数据
- AI 建议研究方向（可采纳、可修改、可忽略）
- 按固定方向 + 自定义标签 + 年份 + 关键词 + PDF状态 + AI采纳状态进行筛选
- URL 查询参数驱动筛选状态（刷新后可恢复）

## 技术栈

- `Next.js` (App Router, TypeScript)
- `Prisma + SQLite`
- 本地磁盘文件存储（`storage/pdfs`）

## 快速开始

1. 安装 Node.js（建议 `>=20`）。
2. 安装依赖：

```bash
npm install
```

如果安装依赖遇到 `ECONNRESET`，可临时使用镜像源：

```bash
npm install --registry=https://registry.npmmirror.com
```

3. 初始化数据库：

```bash
npm run db:generate
npm run db:migrate
```

如果你的环境下 `db:push` 出现 `Schema engine error`，请使用上面的 `db:migrate`（已内置在脚本中）。

4. 启动开发环境：

```bash
npm run dev
```

5. 打开 [http://localhost:3000](http://localhost:3000)（会自动跳转到 `/papers`）。

## 数据模型

`Paper` 字段：

- `id`
- `title`
- `authors`
- `year`
- `venue`
- `abstractText`
- `directions` (JSON array)
- `customTags` (JSON array)
- `pdfPath`
- `aiSuggestedDirections` (JSON array)
- `aiSuggestionAccepted`
- `createdAt`
- `updatedAt`

## API

- `GET /api/papers`
  - 查询参数：
    - `keyword`
    - `direction` (可重复)
    - `tag` (可重复)
    - `yearStart`
    - `yearEnd`
    - `hasPdf`: `all|yes|no`
    - `aiAccepted`: `all|yes|no`
    - `sort`: `newest|oldest|year_desc|year_asc|title_asc`
- `POST /api/papers/classify`
  - body: `{ "title": "...", "abstract": "..." }`
  - 返回方向建议及置信度（启发式实现，后续可替换为大模型）
- `POST /api/papers/upload`
  - `multipart/form-data`
  - 字段：
    - `pdf` (PDF 文件)
    - `title`, `authors`, `year`, `venue`, `abstract`
    - `directions` (JSON string array)
    - `customTags` (JSON string array)
    - `aiSuggestedDirections` (JSON string array)
    - `aiSuggestionAccepted` (`"true"` / `"false"`)

## 目录结构

- `src/app/papers/page.tsx`: 论文工作台页面（筛选 + 列表 + 上传抽屉）
- `src/app/api/papers/route.ts`: 论文列表查询
- `src/app/api/papers/upload/route.ts`: 上传并入库
- `src/app/api/papers/classify/route.ts`: AI 方向建议
- `src/lib/*`: 类型、分类、存储、数据转换工具
- `prisma/schema.prisma`: 数据模型

## 当前限制

- 单用户场景，无登录系统
- 文件只支持 PDF
- PDF 元数据解析仅做了“文件名规则”基础推断
- AI 分类为启发式版本，用于 v1 验证流程
