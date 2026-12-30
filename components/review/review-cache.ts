import type { InfiniteData, QueryClient } from "@tanstack/svelte-query";
import { COMMENTS_PAGE_SIZE } from "./constants";
import type { ProductCommentsResult } from "./queries/useProductCommentsQuery";

export const publicReviewKey = (productId: string | null, limit = COMMENTS_PAGE_SIZE) =>
  ["comments", productId ?? "unknown", limit] as const;

/**
 * A write can shift the server's offset pagination. Keep the old first page
 * visible during the refresh, but discard old offsets rather than mixing them
 * with new ones or replaying every previously loaded page.
 */
export async function refreshPublicReviewHead(client: QueryClient, productId: string) {
  const queryKey = publicReviewKey(productId);
  await client.cancelQueries({ queryKey, exact: true });
  client.setQueryData<InfiniteData<ProductCommentsResult>>(queryKey, (data) =>
    data && data.pages.length > 1
      ? { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) }
      : data,
  );
  await client.invalidateQueries({ queryKey, exact: true });
}

export async function refreshReviewData(client: QueryClient, productId: string) {
  void refreshPublicReviewHead(client, productId);
  void client.invalidateQueries({ queryKey: ["myComments"] });
  void client.invalidateQueries({ queryKey: ["product"] });
  // Keep the POST/PUT choice locked until the private review is authoritative.
  // Public-list latency must not hold the editor.
  await client.invalidateQueries({ queryKey: ["myComment", productId], exact: true });
}
