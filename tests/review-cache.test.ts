import { InfiniteQueryObserver, QueryObserver } from "@tanstack/svelte-query";
import { expect, it, vi } from "vitest";
import { createReviewQueryClient } from "@/components/review/queryClient";
import { publicReviewKey, refreshReviewData } from "@/components/review/review-cache";
import type { ProductCommentsResult } from "@/components/review/queries/useProductCommentsQuery";

it("revalidates only the first accumulated public page without holding up private review reconciliation", async () => {
  const client = createReviewQueryClient({ gcTime: Infinity, retry: false });
  const productId = "product";
  const key = publicReviewKey(productId);
  const page = (n: number): ProductCommentsResult => ({ count: 200, page: n, pageSize: 20, comments: [] });
  client.setQueryData(key, { pages: Array.from({length: 10}, (_, i) => page(i+1)), pageParams: Array.from({length:10}, (_,i)=>i+1) });
  const myKey = ["myComment", productId];
  client.setQueryData(myKey, { id: "old" });
  let finishPublic!: (page: ProductCommentsResult) => void;
  const publicFetch = vi.fn((_pageParam: number) => new Promise<ProductCommentsResult>(resolve => { finishPublic = resolve; }));
  const privateFetch = vi.fn(async () => ({id:"current"}));
  const feed = new InfiniteQueryObserver(client, {
    queryKey:key,
    initialPageParam:1,
    queryFn:({pageParam}) => publicFetch(pageParam),
    getNextPageParam:(p:ProductCommentsResult) => p.page+1,
  });
  const own = new QueryObserver(client, {queryKey:myKey, queryFn:privateFetch});
  const stops = [feed.subscribe(() => {}), own.subscribe(() => {})];
  try {
    await refreshReviewData(client, productId);
    expect(privateFetch).toHaveBeenCalledOnce();
    expect(client.getQueryData(myKey)).toEqual({id:"current"});
    await vi.waitFor(() => expect(publicFetch).toHaveBeenCalledExactlyOnceWith(1));
    expect(feed.getCurrentResult().isFetching).toBe(true);
    finishPublic({...page(1),count:201});
    await vi.waitFor(() => expect(feed.getCurrentResult().data).toEqual({pages:[{...page(1),count:201}],pageParams:[1]}));
    expect(publicFetch).toHaveBeenCalledOnce();
  } finally {
    stops.forEach(stop => stop());
    client.clear();
  }
});
