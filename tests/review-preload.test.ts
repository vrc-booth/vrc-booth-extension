import { InfiniteQueryObserver, QueryObserver } from "@tanstack/svelte-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createReviewQueryClient } from "@/components/review/queryClient";
import { productQueryOptionsForUrl } from "@/components/review/queries/useProductQuery";
import { publicReviewOptions } from "@/components/review/queries/useProductCommentsQuery";
import { refreshPublicReviewHead } from "@/components/review/review-cache";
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
  client = createReviewQueryClient({ retry: false, retryDelay: 0, gcTime: Infinity });
  api.find.mockResolvedValue({ id: "123" });
  api.comments.mockResolvedValue({ count: 41, comments: [], page: 1, pageSize: 20 });
});

describe("document-start review preload", () => {
  it("queries before any DOM exists and the mounted cache consumers do not repeat it", async () => {
    expect(typeof document).toBe("undefined");
    await preloadProductReviews(client, url, () => true);
    expect(api.find).toHaveBeenCalledExactlyOnceWith(url, expect.any(AbortSignal));
    expect(api.comments).toHaveBeenCalledExactlyOnceWith("123", 1, 20, expect.any(AbortSignal));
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

  it("does not retry a failed speculative page without observers", async () => {
    api.comments.mockRejectedValue(new Error("offline"));
    await preloadProductReviews(client, url, () => true);
    expect(api.comments).toHaveBeenCalledExactlyOnceWith("123", 1, 20, expect.any(AbortSignal));
  });

  it.each([
    { scenario: "transient failure", current: true, offline: false, attempts: 2, status: "success" },
    { scenario: "three retries exhausted", current: true, offline: true, attempts: 4, status: "error" },
    { scenario: "navigation away", current: false, offline: true, attempts: 1, status: "error" },
  ])("shares in-flight retry with a mounted observer on $scenario", async ({ current, offline, attempts, status }) => {
    let fail!: (error: Error) => void;
    let active = true;
    api.comments.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
    if (offline) api.comments.mockRejectedValue(new Error("offline"));
    const warming = preloadProductReviews(client, url, () => active);
    await vi.waitFor(() => expect(api.comments).toHaveBeenCalledOnce());
    const observer = new InfiniteQueryObserver(client, publicReviewOptions("123"));
    const stop = observer.subscribe(() => {});
    try {
      expect(api.comments).toHaveBeenCalledOnce();
      active = current;
      fail(new Error("first read failed"));
      await warming;
      expect(api.comments).toHaveBeenCalledTimes(attempts);
      expect(observer.getCurrentResult().status).toBe(status);
      if (status === "success") expect(observer.getCurrentResult().data?.pages[0]?.count).toBe(41);
    } finally {
      stop();
      client.clear();
    }
  });

  it("skips a scheduled retry when navigation changes during backoff", async () => {
    client = createReviewQueryClient({ retryDelay: 25, gcTime: Infinity });
    let active = true;
    let fail!: (error: Error) => void;
    api.comments.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
    const warming = preloadProductReviews(client, url, () => active);
    await vi.waitFor(() => expect(api.comments).toHaveBeenCalledOnce());
    const observer = new InfiniteQueryObserver(client, publicReviewOptions("123"));
    const stop = observer.subscribe(() => {});
    vi.useFakeTimers();
    try {
      fail(new Error("first read failed"));
      await vi.advanceTimersByTimeAsync(10);
      expect(observer.getCurrentResult()).toMatchObject({ failureCount: 1, fetchStatus: "fetching" });
      active = false;
      await vi.advanceTimersByTimeAsync(15);
      await warming;
      expect(api.comments).toHaveBeenCalledExactlyOnceWith("123", 1, 20, expect.any(AbortSignal));
      expect(observer.getCurrentResult().error?.name).toBe("AbortError");
    } finally {
      stop();
      client.clear();
      vi.useRealTimers();
    }
  });

  it("aborts the pending public page when refreshing the head", async () => {
    api.comments.mockReturnValueOnce(new Promise(() => {}));
    const warming = preloadProductReviews(client, url, () => true);
    await vi.waitFor(() => expect(api.comments).toHaveBeenCalledExactlyOnceWith("123", 1, 20, expect.any(AbortSignal)));
    const signal = api.comments.mock.calls[0][3];
    expect(signal.aborted).toBe(false);
    await refreshPublicReviewHead(client, "123");
    expect(signal.aborted).toBe(true);
    await warming;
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
