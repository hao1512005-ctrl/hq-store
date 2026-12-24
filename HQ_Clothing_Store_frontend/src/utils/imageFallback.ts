import type { SyntheticEvent } from "react";

export const PRODUCT_IMAGE_FALLBACK = "/product-placeholder.svg";

const BARE_DOMAIN_URL_REGEX =
  /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+([/:?#][^\s]*)?$/;

function unwrapNestedUrl(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase();
  if (
    host.includes("google.") &&
    (parsed.pathname === "/imgres" || parsed.pathname === "/url")
  ) {
    const candidate =
      parsed.searchParams.get("imgurl") ||
      parsed.searchParams.get("url") ||
      parsed.searchParams.get("q");
    if (candidate && /^https?:\/\//i.test(candidate.trim())) {
      return candidate.trim();
    }
  }
  return null;
}

function extractGoogleDriveFileId(parsed: URL): string | null {
  const pathMatch = parsed.pathname.match(/\/file\/d\/([^/]+)/i);
  if (pathMatch?.[1]) return pathMatch[1];
  const idParam = parsed.searchParams.get("id");
  return idParam?.trim() || null;
}

/**
 * Normalizes common user-pasted image URLs (Google Drive share links,
 * Google Images redirects, Dropbox, GitHub blob, Imgur, protocol-relative,
 * wrapping quotes/whitespace) into direct browser-loadable image URLs.
 */
export const normalizeImageUrl = (url?: string | null): string => {
  if (!url) return "";

  let cleaned = url.trim();
  if (!cleaned) return "";

  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'")) ||
    (cleaned.startsWith("`") && cleaned.endsWith("`"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  if (!cleaned) return "";

  if (cleaned.startsWith("data:image/")) {
    return cleaned;
  }

  if (cleaned.startsWith("//")) {
    cleaned = `https:${cleaned}`;
  } else if (cleaned.startsWith("/")) {
    return cleaned;
  } else if (
    !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned) &&
    BARE_DOMAIN_URL_REGEX.test(cleaned)
  ) {
    cleaned = `https://${cleaned}`;
  } else if (/^https?:\/\//i.test(cleaned)) {
    cleaned = cleaned.replace(/^https?:\/\//i, (scheme) =>
      scheme.toLowerCase()
    );
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return cleaned;
    }

    const nested = unwrapNestedUrl(parsed);
    if (nested && nested !== cleaned) {
      return normalizeImageUrl(nested);
    }

    const host = parsed.hostname.toLowerCase();

    if (host === "drive.google.com" || host === "docs.google.com") {
      const fileId = extractGoogleDriveFileId(parsed);
      if (fileId) {
        return `https://drive.google.com/thumbnail?id=${encodeURIComponent(
          fileId
        )}&sz=w1000`;
      }
    }

    if (host === "dropbox.com" || host === "www.dropbox.com") {
      parsed.searchParams.delete("dl");
      parsed.searchParams.set("raw", "1");
      return parsed.toString();
    }

    if (host === "github.com") {
      const blobMatch = parsed.pathname.match(
        /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/
      );
      if (blobMatch) {
        return `https://raw.githubusercontent.com/${blobMatch[1]}/${blobMatch[2]}/${blobMatch[3]}`;
      }
    }

    if (host === "imgur.com" || host === "www.imgur.com") {
      const imgurIdMatch = parsed.pathname.match(/^\/([a-zA-Z0-9]+)$/);
      if (imgurIdMatch?.[1]) {
        return `https://i.imgur.com/${imgurIdMatch[1]}.jpg`;
      }
    }

    return parsed.toString();
  } catch {
    return cleaned;
  }
};

export const isValidImageUrl = (url?: string | null): boolean => {
  const normalized = normalizeImageUrl(url);
  if (!normalized) return false;
  if (normalized.startsWith("data:image/")) return true;
  if (normalized.startsWith("/") && !normalized.startsWith("//")) return true;

  try {
    const parsed = new URL(normalized);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

export const getSafeProductImage = (url?: string | null): string => {
  const normalized = normalizeImageUrl(url);
  return normalized ? normalized : PRODUCT_IMAGE_FALLBACK;
};

export const handleProductImageError = (
  event: SyntheticEvent<HTMLImageElement>
): void => {
  const img = event.currentTarget;
  const currentSrc = img.getAttribute?.("src") ?? img.src ?? "";

  if (
    currentSrc === PRODUCT_IMAGE_FALLBACK ||
    img.dataset.fallbackForSrc === currentSrc
  ) {
    return;
  }

  img.dataset.fallbackForSrc = currentSrc;
  img.src = PRODUCT_IMAGE_FALLBACK;
};

export const handleProductImageLoad = (
  event: SyntheticEvent<HTMLImageElement>
): void => {
  const img = event.currentTarget;
  const currentSrc = img.getAttribute?.("src") ?? img.src ?? "";
  if (currentSrc && currentSrc !== PRODUCT_IMAGE_FALLBACK) {
    delete img.dataset.fallbackForSrc;
  }
};
