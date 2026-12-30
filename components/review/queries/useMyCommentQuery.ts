import { createQuery, type CreateQueryOptions } from "@tanstack/svelte-query";
import { fetchUserComment } from "@/components/review/api";
import type { MyCommentData } from "@/components/review/types";

type MyCommentQueryOptions = Omit<CreateQueryOptions<MyCommentData | null, Error>, "queryKey" | "queryFn">;

export const useMyCommentQuery = (getProductId: () => string | null, options?: () => MyCommentQueryOptions) =>
  createQuery<MyCommentData | null>(() => {
    const productId = getProductId();
    return {
      queryKey: ["myComment", productId],
      queryFn: () => fetchUserComment(productId!),
      enabled: Boolean(productId),
      retry: false,
      ...options?.(),
    };
  });
