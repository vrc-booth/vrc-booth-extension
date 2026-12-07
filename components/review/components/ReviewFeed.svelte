<script lang="ts">
  import { i18n } from "#i18n";
  import { Alert } from "@vrc-booth/ui";
  import { SECONDARY_BUTTON_CLASS } from "@/components/ui/buttons";
  import type { CommentItem } from "../types";
  import ReviewCard from "./ReviewCard.svelte";

  type Props = {
    productAvailable: boolean;
    userId?: string;
    comments: CommentItem[];
    loading: boolean;
    empty: boolean;
    error: boolean;
    hasNext: boolean;
    fetching: boolean;
    loadingMore: boolean;
    nextPageFailed: boolean;
    onRetry: () => void;
    onLoadMore: () => void;
  };

  let {
    productAvailable, userId, comments, loading, empty, error, hasNext,
    fetching, loadingMore, nextPageFailed, onRetry, onLoadMore,
  }: Props = $props();
  let viewport: HTMLDivElement | undefined = $state();
  let sentinel: HTMLDivElement | undefined = $state();
  const canRequestNext = $derived(hasNext && !fetching);

  $effect(() => {
    const root = viewport;
    const target = sentinel;
    // Track fetching synchronously in the effect, not just inside its async
    // observer callback. Re-observation handles a sentinel that stays visible.
    if (!root || !target || !canRequestNext || nextPageFailed ||
      typeof IntersectionObserver === "undefined") return;
    const network = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (network.connection?.saveData) return;

    let requested = false;
    let disposed = false;
    const observer = new IntersectionObserver((entries) => {
      if (disposed || requested || !canRequestNext || !entries.some((entry) => entry.isIntersecting)) return;
      requested = true;
      onLoadMore();
    }, { root, rootMargin: "0px 0px 120px 0px" });
    observer.observe(target);
    return () => {
      disposed = true;
      observer.disconnect();
    };
  });
</script>

<div bind:this={viewport} class="mt-4 max-h-[360px] space-y-3 overflow-x-hidden overflow-y-auto pr-2">
  {#if loading}
    <div class="space-y-3" aria-hidden="true">
      {#each [1, 2, 3] as row (row)}
        <div class="flex animate-pulse gap-3 rounded-2xl border border-booth-edge bg-booth-wash px-4 py-3">
          <div class="flex-1 space-y-2">
            <span class="block h-3 w-1/3 rounded-full bg-booth-edge"></span>
            <span class="block h-4 rounded-full bg-booth-edge"></span>
            <span class="block h-3 w-2/3 rounded-full bg-booth-edge"></span>
          </div>
        </div>
      {/each}
    </div>
  {/if}
  {#if error && !nextPageFailed}
    <Alert tone="error" role="alert" class="text-xs">
      <p>{i18n.t("messages.fetchReviewFailed")}</p>
      <button type="button" class="mt-2 underline" onclick={onRetry}>{i18n.t("reviewBoard.retry")}</button>
    </Alert>
  {/if}
  {#if !productAvailable && !error}
    <p class="text-xs text-booth-muted">{i18n.t("reviewBoard.productUnavailable")}</p>
  {/if}
  {#if empty}<p class="text-xs text-booth-muted">{i18n.t("reviewBoard.noComments")}</p>{/if}
  {#if !loading}
    {#each comments as comment (comment.id)}
      <ReviewCard {comment} highlighted={userId === comment.user.id} />
    {/each}
  {/if}
  {#if hasNext}
    <div bind:this={sentinel} class="h-px"></div>
    {#if nextPageFailed}
      <p role="alert" class="text-center text-xs text-booth-muted">{i18n.t("messages.fetchReviewFailed")}</p>
    {/if}
    <div class="flex justify-center">
      <button type="button" class={SECONDARY_BUTTON_CLASS} onclick={onLoadMore} disabled={!canRequestNext}>
        {i18n.t(nextPageFailed ? "reviewBoard.retry" :
          loadingMore ? "reviewBoard.loader.loadingMore" : "reviewBoard.loader.loadMore")}
      </button>
    </div>
  {/if}
</div>
