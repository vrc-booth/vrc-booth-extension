<script lang="ts">
  import type { CommentItem } from "@/components/review/types";
  import { TEXT_BUTTON_CLASS } from "@/components/ui/buttons";
  import { i18n } from "#i18n";
  import ReviewCard from "./ReviewCard.svelte";
  import { Pagination, Block } from "@vrc-booth/ui";

  type Props = {
    comments: CommentItem[];
    count: number | undefined;
    page: number;
    pageSize: number;
    isLoading: boolean;
    isFetching: boolean;
    isError: boolean;
    onPageChange: (page: number) => void;
    onRefresh: () => void;
  };

  let {
    comments,
    count,
    page,
    pageSize,
    isLoading,
    isFetching,
    isError,
    onPageChange,
    onRefresh,
  }: Props = $props();
  const totalPages = $derived(Math.max(1, Math.ceil((count ?? 0) / pageSize)));
  const hasNoComments = $derived(!isLoading && !isError && count !== undefined && comments.length === 0);
</script>

<Block variant="outline" padding="md" class="space-y-4 bg-booth-paper"
  ><div class="flex items-center justify-between">
    <h2 class="text-sm font-semibold text-booth-ink">
      {i18n.t("userComments.title")}
    </h2>
    <div class="flex items-center gap-2 text-[11px] text-booth-muted">
      {#if count !== undefined}<span>{i18n.t("userComments.total", [count])}</span>{/if}
      <button
        type="button"
        class={TEXT_BUTTON_CLASS}
        onclick={onRefresh}
        disabled={isFetching}>{i18n.t(isError ? "reviewBoard.retry" : "userComments.refresh")}</button
      >
    </div>
  </div>
  {#if isLoading}<p class="text-xs text-booth-muted">
      {i18n.t("userComments.loading")}
    </p>{/if}{#if hasNoComments}<p class="text-xs text-booth-muted">
      {i18n.t("userComments.empty")}
    </p>{/if}
  {#if isError}
    <p role="alert" class="text-xs text-red-700">{i18n.t("messages.fetchReviewFailed")}</p>
  {/if}
  <div class="space-y-3">
    {#each comments as comment (comment.id)}<ReviewCard
        {comment}
        showAuthor={false}
      ></ReviewCard>{/each}
  </div>
  {#if totalPages > 1}
    <Pagination
      {page}
      maxPage={totalPages}
      variant="compact"
      labels={{
        navigation: i18n.t("userComments.title"),
        first: i18n.t("userComments.previous"),
        previous: i18n.t("userComments.previous"),
        next: i18n.t("userComments.next"),
        last: i18n.t("userComments.next"),
      }}
      onNavigate={onPageChange}
      disabled={isFetching}
    />
  {/if}</Block
>
