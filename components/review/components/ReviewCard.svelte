<script lang="ts">
  import { i18n } from "#i18n";
  import { ScoreStars } from "@vrc-booth/ui";
  import type { CommentItem } from "@/components/review/types";
  import { formatDateTime } from "@/utils/review-utils";
  import ReviewImages from "./ReviewImages.svelte";

  type Props = {
    comment: CommentItem;
    /** Off where every entry belongs to the viewer, such as the account page. */
    showAuthor?: boolean;
    /** Tints the viewer's own review inside a public list. */
    highlighted?: boolean;
  };

  const reviewAuthorName = (user: CommentItem["user"]) =>
    user.anonymous
      ? i18n.t("reviewBoard.anonymous")
      : user.deactivated
        ? i18n.t("reviewBoard.deactivated")
        : user.username;

  let { comment, showAuthor = true, highlighted = false }: Props = $props();
</script>

<article
  class={`rounded-2xl border px-4 py-3 shadow-sm transition ${
    highlighted
      ? "border-booth-action/40 bg-booth-action/10"
      : "border-booth-edge bg-booth-paper"
  }`}
>
  <div class="flex items-center justify-between gap-3">
    <div class="min-w-0">
      {#if showAuthor}<p class="truncate text-sm font-semibold text-booth-ink">
          {reviewAuthorName(comment.user)}
        </p>{/if}
      <p class="text-[11px] text-booth-muted">
        {formatDateTime(comment.updatedAt)}
      </p>
    </div>
    <ScoreStars
      score={comment.score}
      label={i18n.t("aria.scorePoint", [comment.score])}
      size="sm"
    />
  </div>
  <p
    class="mt-2 text-sm leading-relaxed break-words whitespace-pre-line text-booth-ink"
  >
    {comment.blinded ? i18n.t("reviewBoard.blinded") : comment.content}
  </p>
  <ReviewImages
    images={comment.images}
    blinded={comment.blinded}
  ></ReviewImages>
</article>
