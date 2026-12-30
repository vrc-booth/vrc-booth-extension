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
    const options = publicReviewOptions(product.id);
    const queryFn = options.queryFn;
    if (typeof queryFn !== "function") return;
    await client.prefetchInfiniteQuery({
      ...options,
      queryFn: (context) => {
        // Navigation can change after retry approval, during backoff.
        if (!isCurrent()) throw new DOMException("Preload cancelled", "AbortError");
        return queryFn(context);
      },
      // A mounted feed can join this request before the first failure.
      retry: (failureCount) =>
        isCurrent() && failureCount < 3 &&
        (client.getQueryCache().find({ queryKey: options.queryKey, exact: true })?.getObserversCount() ?? 0) > 0,
      pages: 1,
    });
  } catch {
    // Preloading must not fail mounting or trigger an unhandled rejection.
  }
}
