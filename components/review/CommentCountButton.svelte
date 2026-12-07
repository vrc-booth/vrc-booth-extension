<script lang="ts">
  import { i18n } from "#i18n";
  import { IconMessageCircle } from "@tabler/icons-svelte";
  import { COMMENTS_PAGE_SIZE } from "./constants";
  import { useProductCommentsQuery, useProductQuery } from "./queries";
  import { focusReviewForm } from "./reviewBoardFocus";
  const product = useProductQuery();
  const comments = useProductCommentsQuery(
    () => product.data?.id ?? null,
    COMMENTS_PAGE_SIZE,
  );
  const count = $derived(comments.data?.pages[0]?.count);
</script>

{#if product.isSuccess && product.data && comments.isSuccess && count != null}
  <button
    type="button"
    aria-label={i18n.t("reviewBoard.commentsCount", [count])}
    title={i18n.t("reviewBoard.commentsCount", [count])}
    onclick={() => focusReviewForm()}
    class="inline-flex h-12 min-w-16 cursor-pointer items-center justify-center gap-1 rounded-lg border-2 border-booth-edge-strong bg-booth-paper px-3 text-sm font-normal text-booth-subtle transition-colors hover:border-booth-subtle hover:bg-booth-wash focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-booth-subtle"
    ><IconMessageCircle
      size={24}
      stroke={1.5}
      aria-hidden="true"
    ></IconMessageCircle><span class="tabular-nums">{count}</span></button
  >
{/if}
