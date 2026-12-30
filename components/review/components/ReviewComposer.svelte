<script lang="ts">
  import { i18n } from "#i18n";
  import { ScoreInput } from "@vrc-booth/ui";
  import { PRIMARY_BUTTON_CLASS, DANGER_BUTTON_CLASS } from "@/components/ui/buttons";
  import { MAX_COMMENT_LENGTH } from "../constants";
  import { REVIEW_FORM_FIELD_ID } from "../reviewBoardFocus";
  import type { DraftReviewImage } from "../image-draft.svelte";
  import type { ReviewOperation } from "../review-write";
  import ReviewImageInput from "./ReviewImageInput.svelte";

  let {
    hidden, disabled, showUsernameHint, content = $bindable(), score = $bindable(),
    images, hasReview, operation, onsubmit, onOpenAccountSettings, onAdd, onRemove, onDelete,
  }: {
    hidden: boolean;
    disabled: boolean;
    showUsernameHint: boolean;
    content: string;
    score: number;
    images: DraftReviewImage[];
    hasReview: boolean;
    operation?: ReviewOperation["kind"];
    onsubmit: (event: SubmitEvent) => void;
    onOpenAccountSettings: () => void;
    onAdd: (files: File[]) => void;
    onRemove: (key: string) => void;
    onDelete: () => void;
  } = $props();
  const isOverLimit = $derived(content.length > MAX_COMMENT_LENGTH);
</script>

<form
  {hidden}
  class="mt-4 space-y-4 border-t border-booth-edge pt-4"
  {onsubmit}
>
  {#if showUsernameHint}<div
      role="status"
      class="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900"
    >
      <p>{i18n.t("messages.usernameSetupHint")}</p>
      <button
        type="button"
        class="mt-2 font-semibold underline underline-offset-2"
        onclick={onOpenAccountSettings}
        >{i18n.t("reviewBoard.button.accountSettings")}</button
      >
    </div>{/if}
  <div>
    <label
      class="text-xs font-semibold text-booth-muted"
      for={REVIEW_FORM_FIELD_ID}>{i18n.t("reviewBoard.contentLabel")}</label
    ><textarea
      id={REVIEW_FORM_FIELD_ID}
      rows={4}
      maxlength={MAX_COMMENT_LENGTH}
      aria-describedby="review-content-count"
      aria-invalid={isOverLimit}
      class="mt-1 w-full rounded-2xl border border-booth-edge bg-booth-wash px-4 py-3 text-sm text-booth-ink shadow-inner transition focus:border-booth-action/80 focus:outline-none"
      bind:value={content}
      placeholder={i18n.t("reviewBoard.placeholder")}
      {disabled}
    >
    </textarea>
    <p
      id="review-content-count"
      class={`mt-1 text-right text-[11px] ${isOverLimit ? "text-red-600" : "text-booth-subtle"}`}
    >
      {i18n.t("reviewBoard.characterCount", [
        content.length,
        MAX_COMMENT_LENGTH,
      ])}
    </p>
  </div>
  <ReviewImageInput
    {images}
    {disabled}
    {onAdd}
    {onRemove}
  ></ReviewImageInput>
  <div class="flex flex-col gap-2 text-xs font-semibold text-booth-muted">
    <span class="text-[11px]">{i18n.t("reviewBoard.rating")}</span>
    <div class="flex gap-1">
      <ScoreInput
        bind:score
        label={i18n.t("reviewBoard.rating")}
        {disabled}
        size="compact"
      />
    </div>
  </div>
  <div class="flex flex-wrap items-center gap-3">
    <button
      type="submit"
      class={`flex-1 ${PRIMARY_BUTTON_CLASS}`}
      {disabled}
      >{operation === "save"
        ? i18n.t("reviewBoard.submit.saving")
        : hasReview
          ? i18n.t("reviewBoard.submit.edit")
          : i18n.t("reviewBoard.submit.new")}</button
    >{#if hasReview}<button
        type="button"
        class={DANGER_BUTTON_CLASS}
        onclick={onDelete}
        {disabled}
        >{operation === "delete"
          ? i18n.t("reviewBoard.submit.deleting")
          : i18n.t("reviewBoard.submit.delete")}</button
      >{/if}
  </div>
</form>
