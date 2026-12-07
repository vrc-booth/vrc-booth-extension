import { InfiniteQueryObserver, QueryObserver } from "@tanstack/svelte-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createReviewQueryClient } from "@/components/review/queryClient";
import { productQueryOptionsForUrl } from "@/components/review/queries/useProductQuery";
import { publicReviewOptions } from "@/components/review/queries/useProductCommentsQuery";
import { preloadProductReviews } from "@/entrypoints/item.content/preload";

const api = vi.hoisted(() => ({ find: vi.fn(), comments: vi.fn() }));
vi.mock("@/components/review/api", () => ({
  findProductForCurrentPage: api.find,
  fetchCommentsForProduct: api.comments,
}));

const url = "https://booth.pm/ko/items/123";
let client: ReturnType<typeof createReviewQueryClient>;
beforeEach(() => {
  vi.resetAllMocks();
  client = createReviewQueryClient({ retry: false, gcTime: Infinity });
  api.find.mockResolvedValue({ id: "123" });
  api.comments.mockResolvedValue({ count: 41, comments: [], page: 1, pageSize: 20 });
});

describe("document-start review preload", () => {
  it("queries before any DOM exists and the mounted cache consumers do not repeat it", async () => {
    expect(typeof document).toBe("undefined");
    await preloadProductReviews(client, url, () => true);
    expect(api.find).toHaveBeenCalledExactlyOnceWith(url, expect.any(AbortSignal));
    expect(api.comments).toHaveBeenCalledExactlyOnceWith("123", 1, 20);
    const product = new QueryObserver(client, productQueryOptionsForUrl(url));
    const comments = new InfiniteQueryObserver(client, publicReviewOptions("123"));
    const stopProduct = product.subscribe(() => {});
    const stopComments = comments.subscribe(() => {});
    expect(product.getCurrentResult().data?.id).toBe("123");
    expect(comments.getCurrentResult().data?.pages[0]?.count).toBe(41);
    expect(api.find).toHaveBeenCalledTimes(1);
    expect(api.comments).toHaveBeenCalledTimes(1);
    stopProduct();
    stopComments();
    client.clear();
  });

  it("deduplicates reads when an anchor mounts during warmup", async () => {
    const warming = preloadProductReviews(client, url, () => true);
    const concurrentProduct = client.fetchQuery(productQueryOptionsForUrl(url));
    const concurrentComments = client.prefetchInfiniteQuery(publicReviewOptions("123"));
    await Promise.all([warming, concurrentProduct, concurrentComments]);
    expect(api.find).toHaveBeenCalledTimes(1);
    expect(api.comments).toHaveBeenCalledTimes(1);
  });

  it("does not warm comments if navigation changes before product resolves", async () => {
    let current = true;
    const warming = preloadProductReviews(client, url, () => current);
    current = false;
    await warming;
    expect(api.comments).not.toHaveBeenCalled();
  });

  it("does not guess a review ID when product resolution fails", async () => {
    api.find.mockRejectedValue(new Error("offline"));
    await preloadProductReviews(client, url, () => true);
    await preloadProductReviews(client, "https://booth.pm/ko", () => true);
    expect(api.find).toHaveBeenCalledTimes(1);
    expect(api.comments).not.toHaveBeenCalled();
  });
});
