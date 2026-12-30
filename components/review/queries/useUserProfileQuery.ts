import { onMount } from "svelte";
import { watchAuthSessionCache } from "@/components/review/session-cache";
import { createQuery, useQueryClient, type CreateQueryOptions } from "@tanstack/svelte-query";
import { fetchUserProfile } from "@/components/review/api";
import type { UserProfile } from "@/components/review/types";
import { ApiError } from "@/utils/review-utils";

type UserProfileQueryOptions = Omit<CreateQueryOptions<UserProfile | null, Error>, "queryKey" | "queryFn">;

export const useUserProfileQuery = (options?: UserProfileQueryOptions) => {
  const client = useQueryClient();
  onMount(() => watchAuthSessionCache(client));
  return createQuery<UserProfile | null>(() => ({
    queryKey: ["userProfile"],
    queryFn: async () => {
      const profile = await fetchUserProfile();
      if (profile) {
        // A cached profile can keep the review query enabled throughout an auth
        // outage. Recovery does not toggle enabled, so retry failed reads here.
        void client.invalidateQueries({
          predicate: (query) => query.queryKey[0] === "myComment" && query.state.status === "error",
        }).catch(() => undefined);
      }
      return profile;
    },
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: (failureCount, error) =>
      failureCount < 2 && (!(error instanceof ApiError) || error.status >= 500),
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 5000),
    ...options,
  }));

};
