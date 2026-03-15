export type TernaryFilter = "all" | "yes" | "no";

export type SortOption =
  | "newest"
  | "oldest"
  | "year_desc"
  | "year_asc"
  | "title_asc";

export interface PaperUploadForm {
  title: string;
  authors: string;
  year: string;
  venue: string;
  abstract: string;
  directions: string[];
  customTags: string[];
  aiSuggestionAccepted: boolean;
}

export interface PaperFilterState {
  keyword: string;
  directions: string[];
  customTags: string[];
  yearStart: string;
  yearEnd: string;
  hasPdf: TernaryFilter;
  aiAccepted: TernaryFilter;
  sort: SortOption;
}

export interface ClassificationSuggestion {
  direction: string;
  confidence: number;
}

export interface PaperRecord {
  id: string;
  title: string;
  authors: string;
  year: number | null;
  venue: string | null;
  abstract: string | null;
  directions: string[];
  customTags: string[];
  pdfPath: string | null;
  aiSuggestedDirections: string[];
  aiSuggestionAccepted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaperListResponse {
  items: PaperRecord[];
  total: number;
  availableTags: string[];
}
