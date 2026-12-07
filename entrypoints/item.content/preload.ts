import type { QueryClient } from "@tanstack/svelte-query";
import { productQueryOptionsForUrl } from "@/components/review/queries/useProductQuery";
import { publicReviewOptions } from "@/components/review/queries/useProductCommentsQuery";
import { productLocationIdentity } from "./lifecycle";

/** Start the two dependent reads without waiting for BOOTH's DOM anchors. */
export async function preloadProductReviews(
  client: QueryClient,
  pageUrl: string,
  isCurrent: () => boolean,
) {
  const url = new URL(pageUrl);
  if (!productLocationIdentity(url) || !isCurrent()) return;
  try {
    const product = await client.fetchQuery(productQueryOptionsForUrl(pageUrl));
    if (!product?.id || !isCurrent()) return;
    await client.prefetchInfiniteQuery({
      ...publicReviewOptions(product.id),
      // Speculation is one attempt. The visible UI still owns retry.
      retry: false,
      pages: 1,
    });
  } catch {
    // Preloading must not fail mounting or trigger an unhandled rejection.
  }
}
