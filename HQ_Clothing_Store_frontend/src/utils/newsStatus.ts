export type NewsArticleStatus = "published" | "hidden" | "scheduled";

export interface NewsStatusInput {
  isPublished?: boolean;
  publishDate?: string;
}

export interface NewsStatusMeta {
  status: NewsArticleStatus;
  label: string;
  badgeClass: string;
}

/**
 * Resolves the display and filter status of a news article.
 * Explicit hide (`isPublished === false`) takes precedence over publish date.
 */
export function resolveNewsStatus(
  item: NewsStatusInput,
  now: Date = new Date()
): NewsArticleStatus {
  if (item.isPublished === false) {
    return "hidden";
  }

  if (item.publishDate) {
    const parsed = new Date(item.publishDate);
    if (!Number.isNaN(parsed.getTime())) {
      const endOfToday = new Date(now);
      endOfToday.setHours(23, 59, 59, 999);
      if (parsed > endOfToday) {
        return "scheduled";
      }
    }
  }

  return "published";
}

/**
 * Returns localized label and badge styling for a news status.
 */
export function getNewsStatusMeta(status: NewsArticleStatus): NewsStatusMeta {
  if (status === "hidden") {
    return {
      status,
      label: "Tạm ẩn",
      badgeClass: "border border-neutral-200 bg-neutral-100 text-neutral-600",
    };
  }
  if (status === "scheduled") {
    return {
      status,
      label: "Lên lịch",
      badgeClass: "border border-amber-200/80 bg-amber-50 text-amber-700",
    };
  }
  return {
    status,
    label: "Đã xuất bản",
    badgeClass: "border border-emerald-200/80 bg-emerald-50 text-emerald-700",
  };
}
