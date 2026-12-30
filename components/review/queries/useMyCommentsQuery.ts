import { createQuery, type CreateQueryOptions } from "@tanstack/svelte-query";
import { fetchMyComments } from "@/components/review/api";
import type { CommentItem } from "@/components/review/types";

export type MyCommentsResult = {
  count: number;
  comments: CommentItem[];
};

type MyCommentsQueryOptions = Omit<CreateQueryOptions<MyCommentsResult, Error>, "queryKey" | "queryFn">;

export const useMyCommentsQuery = (getPage: () => number, limit: number, options?: () => MyCommentsQueryOptions) => createQuery<MyCommentsResult>(() => {
  const page = getPage();
  const { enabled, ...restOptions } = options?.() ?? {};
  const resolvedEnabled = typeof enabled === "undefined" ? page > 0 && limit > 0 : enabled;

  return {
    queryKey: ["myComments", page, limit],
    queryFn: () => fetchMyComments(page, limit),
    enabled: resolvedEnabled,
    ...restOptions,
  };
});
