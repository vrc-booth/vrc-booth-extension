import { createQuery, queryOptions } from "@tanstack/svelte-query";
import { findProductForCurrentPage } from "@/components/review/api";
import { normalizeUrl } from "@/utils/review-utils";

/** Shared by the two mounted surfaces and the document-start warmup. */
export const productQueryOptionsForUrl = (pageUrl: string) => {
  const snapshot = normalizeUrl(pageUrl);
  return queryOptions({
    queryKey: ["product", snapshot] as const,
    queryFn: ({ signal }) => findProductForCurrentPage(snapshot, signal),
    retry: false,
  });
};

export const useProductQuery = () =>
  createQuery(() => productQueryOptionsForUrl(typeof window === "undefined" ? "unknown" : window.location.href));
