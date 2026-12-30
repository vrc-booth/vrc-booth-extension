import { createInfiniteQuery, infiniteQueryOptions } from "@tanstack/svelte-query";
import { fetchCommentsForProduct } from "@/components/review/api";
import type { CommentItem } from "@/components/review/types";
import { COMMENTS_PAGE_SIZE } from "../constants";
import { publicReviewKey } from "../review-cache";

export type ProductCommentsResult = {
  count: number;
  comments: CommentItem[];
  page: number;
  pageSize: number;
};

export function publicReviewOptions(productId: string | null, limit = COMMENTS_PAGE_SIZE) {
  return infiniteQueryOptions({
    queryKey: publicReviewKey(productId, limit),
    queryFn: ({ pageParam, signal }): Promise<ProductCommentsResult> =>
      productId
        ? fetchCommentsForProduct(productId, pageParam, limit, signal)
        : Promise.resolve({ count: 0, comments: [], page: pageParam, pageSize: limit }),
    enabled: Boolean(productId),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      if (lastPage.pageSize <= 0) return undefined;
      const totalPages = Math.max(1, Math.ceil(lastPage.count / lastPage.pageSize));
      return lastPage.page < totalPages ? lastPage.page + 1 : undefined;
    },
  });
}

export const useProductCommentsQuery = (getProductId: () => string | null, limit = COMMENTS_PAGE_SIZE) =>
  createInfiniteQuery(() => publicReviewOptions(getProductId(), limit));
